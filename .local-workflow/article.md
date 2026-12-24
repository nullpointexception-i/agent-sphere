# Agent-Sphere 代码拆解：一个 Java 21 多智能体平台，如何把观测性、上下文治理和多租户做进骨架里

> 说明：本文结论来自对 `agent-sphere` 仓库源码的直接阅读（README 已经落后于代码），所有类名、表名、配置项均可在代码中检索到。

## 一、先看全景：这是个什么项目

Agent-Sphere 是一个「多数字员工（Agent）+ 多人协作（IM 群聊）+ 应用场景」的一体化 Agent 平台。仓库里除了后端，还包含：

- `agent-sphere-ui` / `agent-sphere-ui-next`：React 19 + UmiJS Max + Ant Design 6 的管理端与对话端；
- `agent-sphere-chrome-extension`：Manifest V3 扩展，`chrome.debugger` 仅开放给 `cdp-client.js`；
- `agent-sphere-copilot-widget`：Vite library 模式打成 IIFE，以 Shadow DOM 嵌入第三方站点，用 `X-Client-Surface` 头走 `INTERNAL` 路由；
- `agent-sphere-desktop`：Electron 45 桌面端；
- `k8s/`：namespace、backend、frontend、middleware、ingress、logging 等清单。

后端是一个 19 个顶层模块的 Maven 多模块工程：`common / util / instance / model / capability / runtime / infrastructure / admin / sso / completions / tasks / channel-spi / im / superagent / device / application / project / resource-template / bootstrap`。每个业务域再固定拆成 7 个子模块：

```
- domain → -exception → -dtvo → -spi → -repository → -service → -controller
```

依赖方向写死在模块边界上：controller 只依赖 service + dtvo + spi；service 依赖 repository/domain/dtvo 以及其他域的 spi；repository 只碰 domain 和 MyBatis-Plus；跨域调用一律走 `*-spi`（`TenantScopeSpi`、`PermissionSpi`、`UserSpi`、`UserTokenSpi`、`SystemConfigSpi`）。

技术栈：Java 21 + Spring Boot 3.4.3（开启虚拟线程 `spring.threads.virtual.enabled`）、PostgreSQL 16 + MyBatis-Plus 3.5.9、Flyway（`V1__init.sql` 建 109 张表，再叠加 V2~V4）、Redis 7 + Redisson 3.40.2（项目明确禁用 Spring Data Redis，统一走 Redisson + CacheService）、Resilience4j、Caffeine、MCP、victools、SSE。

部署形态是 `k8s/05-backend.yaml`：`replicas: 2`，无亲和性、无本地卷，全部运行时状态落在 PostgreSQL 和 Redis（`state:`、`lock:`、`owner:` 键）——这决定了后面几乎所有「分布式」设计。

## 二、技术上先看骨架：4A 架构在代码里怎么落地

这里的「4A」可以理解为一个 Agent 平台的四层骨架：**Application（应用/接入）→ Agent（数字员工实例）→ Architecture（能力与运行时）→ Advanced（治理：租户、权限、观测）**。在 agent-sphere 里它对应四件事：

1. **模块化的分层依赖**：每个域 `domain → exception → dtvo → spi → repository → service → controller`，跨域只能走 `*-spi`。
2. **进程内事件解耦**：Spring 本地事件有 21 个 `@EventListener`、8 个 `@TransactionalEventListener`、44 处 `publishEvent`，事件类集中在 `common/event`（`SessionCreatedEvent`、`RunParkedEvent`、`UserRegisteredEvent`、`UserTenantChangedEvent`、`UserTokenRevokedEvent`…）。
3. **跨副本的分布式事件**：Redis pub/sub 通道常量在 `common/eventbus/DistributedRuntimeConstants`（`runtime.events`、`runtime.agui`、`runtime.background-job.*`、`runtime:instance:alive:*`），互斥靠 Redisson `RLock`（全仓 22 处 `tryLock`）。
4. **无状态副本 + 单一真相源**：`SessionRunCoordinator` 把会话状态机（`IDLE / RUNNING / RUNNING_WITH_PENDING`）和 owner 租约放在 Redis，执行中的 run 绑定到某个 owner 副本并每 60s 续约；SSE 断线重连靠 `agent_timeline.afterSeq` 补洞，所以两个副本之间不需要会话亲和（session affinity）。

换句话说：**Application 层是接入与应用场景，Agent 层是 ROUTER / WORKER / ORCHESTRATOR 等实例，Architecture 层是 runtime 内核（上下文、压缩、工具、路由、会话），Advanced 层是租户、权限、审计、指标。**

## 三、观测性：不是「打日志」，而是四个层级的证据链

agent-sphere 的观测性设计可以分成四层：

**1）请求链路层**
`TraceIdFilter`（`@Order(0)`，继承 `OncePerRequestFilter`）+ `ControllerLogAspect`（`@Around("execution(* com.buukle.agent..*Controller.*(..))")`）。切面配置项 `buukle.agent.controller-log.max-result-length: 300`、`full-prefixes`、`slow-ms: 2000`——只对慢请求和指定前缀打印完整结果，避免日志爆炸。

**2）执行轨迹层**
`agent_timeline` 表是会话的「事件流水」，它同时承担两件事：审计证据，以及 SSE 断线重连的补洞游标（客户端带 `afterSeq`，服务端从 `agent_timeline` 把缺口重放）。与之配套的还有 `agent_run`、`agent_sub_agent_run`、`agent_tool_call_record`，一次 run 里每一次工具调用都有独立记录。

**3）模型交互层**
`agent_llm_interaction_record` 保存每次调用的真实请求体（messages/tools 原样）、`prompt_tokens`、`duration_ms`。这里有一个很工程化的判断：**`prompt_tokens IS NULL AND duration_ms < 1000` 基本等于模型供应商瞬间报错**，可以据此把「模型没答」和「模型答得慢」区分开。前面的 `ContextCompositionServiceImpl` 也正是靠这张表的请求体反推上下文构成。

**4）审计与指标层**
`sys_audit_log` 记录敏感操作，`PermissionAspect` 统一拦截权限注解；指标侧是 `AgentMetrics`（Micrometer 门面，无 registry 时全部 no-op，且强制低基数 tag），覆盖 superagent 的关键信号：

```
superagent.event.ingested
superagent.group_router.batch / deferred_events
superagent.agent_router.decision / delivery / group_lock_skipped
superagent.agent_router.start_failed / wake_skipped / stream_publish_failed
superagent.agent_router.final_reply / fork_created / fork_merged / fork_failed
```

这套命名本身就是文档：看指标名就知道系统的瓶颈可能出在「抢不到 group 锁」「唤醒被跳过」「fork 合并失败」这些具体环节。

## 四、上下文治理：把上下文窗口当成一份有预算的工程资源

上下文在这个项目里是一条流水线，而不是一次字符串拼接：

1. **`ContextPreparer.prepare(run, validated, message)`**：按实例能力绑定（MCP / CLI / builtin）解析工具，内置工具按 run 模式裁剪。代码注释写得很直白：`ask_clarification` 在自主任务里会被去掉（模型不许反问用户）；`wait` 是全局的，不豁免；`read_tool_result` 用来回读被上下文预算挤掉的历史工具结果；`progress` 用来显式上报阶段进展而不是伪装成自然语言；`finish` 是 agentic run 唯一合法的结束方式（STRICT_FINISH 契约必带）；READ_ONLY 只保留读类工具。
2. **`KernelContextAssembler`**：把系统提示、技能、工具 schema、历史消息、压缩摘要等拼装成内核上下文。
3. **`LlmContextValidator`**：启动时 `@PostConstruct` 依据 `AgentRuntimeProperties` 校验上下文配置，防止线上把预算配爆。
4. **`ContextCompositionServiceImpl.compose(sessionId)`**：把「上下文窗口里到底装了什么」做成可视化——从最近一次主 Agent LLM 请求体里解析出 8 个类别：

```
system | tools | contextRules | messages | toolResults | summary | thinking | images
```

先用与 `CompactionService` 相同的一套「字符 / 图片」启发式做原始估算，再按最近一次真实的 `prompt_tokens` 等比例缩放（最大余数法保证各项之和精确等于真实上下文大小）。这就是 UI 上那条上下文占比进度条的来源，是**可观测的上下文预算**。

## 五、压缩：一个 1715 行的 `CompactionService`

很多人写 Agent 的压缩就是「超过阈值就总结一下」，agent-sphere 把它做成了一件很细的活：

- **估算不是拍脑袋**：给中文/JSON 的字符密度留了 10% 安全系数，避免「估算没超、实际超了」；纯 JSON / 工具 schema 用 `JSON_TOKEN_ESTIMATE_DIVISOR = 3.5` 而不是中文散文的 1.8（比如：长推理文本实测 ~3.0 chars/token，48,276 字符 ≈ 16,000 tokens，用 1.8 会高估 1.7 倍导致误判「输出耗尽」）；单张图片按 `IMAGE_PART_TOKENS = 1000` 保守计费（不解析 base64）。
- **真实 token 校准**：`CompactionService` 会拿真实的 `prompt_tokens` 回头校准估算（safety margin）。
- **输出预算保护**：输入预算里给输出留最小余量（最低保留比例 + floor + 最小尾部 token），即使输出配额配置异常也不会把预算挤到没法工作。
- **两段式压缩**：一次总结如果还超出目标预算，`CompactionPromptConstant.buildReducePrompt(existingSummary, maxSummaryTokens)` 会把上一版总结再喂回去做二次压缩（map-reduce 里的 reduce）。
- **压缩记录落库**：`agent_compact_record` 表 + `AgentCompactRecordServiceImpl`，每次压缩都能回溯；压缩掉的区间用哨兵 `COMPACTED_SENTINEL = "__COMPACTED__"` 标记。
- **被挤掉的不是丢掉**：历史工具结果被预算挤出窗口后，模型还能用 `read_tool_result` 回读——「压缩 + 按需回读」比「一刀切丢弃」可靠得多。

## 六、渐进式加载 Skill：把技能当文档读，而不是当天书塞进 Prompt

这是我觉得最值得借鉴的一块。

**技能本身不注册成工具。** 技能是通过内置工具 `BuiltinToolEnum.SKILL_LIBRARY`（id=8，类 `CapabilityBuiltinToolSkillLibrary`，工具名前缀 `builtin.`）暴露出来的，写操作走 id=9 的 `SKILL_MANAGE`。

**它只暴露 5 个动作**：`list`、`count`、`search`、`search_by_title`、`get`。前四个只返回 `SkillSummaryVO`（**不含正文**），只有 `get` 才解析正文。

**`get` 有四级渐进粒度**（优先级从上到下）：

```
structure=true            → 只返回标题大纲（行号、级别、标题）+ totalLines
sectionHeading=stepId     → 只截取某一个 step 的正文（到下一个同级/更高级标题为止）
startLine / endLine       → 按行号读一段
definition（默认）         → 完整正文
```

这套东西能成立的前提，是技能正文格式被强制约束。`SkillTemplateValidator.validateStructure` 规定：

- 必须恰好有一个 H1，且必须是第一个标题；
- 至少一个 `## stepN`（正则 `^\s*step\d+`）；
- `###` 必须是 `stepN.M`，且 N 必须等于最近的上一个 `## stepN` 的编号；
- 禁止标题层级跳跃；
- 归一化（忽略大小写、去空白）后作为稳定的 `stepId`。

校验点只有两处：`CapabilitySkillServiceImpl.validateDefinition` 与 `CapabilityBuiltinToolSkillManage.validateDefinition`，同一套 Validator。`SkillPromptRenderer` 渲染时支持 `{{path}}` / `{{input}}` 占位符，缺参数填 `[missing argument: path]` 而不中断。

**和 todo 的联动**：`CapabilityBuiltinToolTodowrite` 的每个 todo 项自带 `skillId` + `stepId`（`TodoItemDTO`），工具描述和 `RunnerConstants.PROMPT_TOOLS_FOOTER` 约定：读完大纲后把 step 写进 todo，执行某一项之前用 `skill_library(action=get, skillId, sectionHeading=stepId)` 精确加载那一段。`SessionRunner.logSkillCompliance` 还会打 `[SKILL_COMPLIANCE] skillReads / chromeWrites / writesBeforeSkillRead` 日志，用来观察模型是不是「没读技能就上手改」。

**技能市场与同步**：`capability_skill_hub` 每次 publish 递增 `version`；`install(hubId, autoUpdate)` 在本地生成副本（`hub_skill_id`、`origin_version`、`auto_update`）；`SkillSyncRunner` 默认每 5 分钟扫一次 `auto_update=true` 的技能，只有 `hub.version > origin_version` 才用 `origin_version` 做条件更新（乐观锁），返回 `UPDATED / VERSION_NOT_AHEAD / SOURCE_GONE / CONCURRENT_UPDATE / NOT_PUBLIC`，每轮写入 `capability_skill_sync_run`。可见性上 PLATFORM 只认平台租户、ENTERPRISE 只认企业根租户。

效果就是：**上下文里只放技能目录，正文按需分段读**，既省 token，又不至于让模型面对一份几千行的长技能迷失。

## 七、多用户租户：上下文传递 + 落库填充 + SQL 行级改写，三层兜底

**1. 上下文怎么传**
`AuthInterceptor.preHandle` 从 Bearer token 出发，经 `CacheService`（`TokenCacheKeys` 缓存）→ `UserTokenSpi.validate` → `UserMapper`，然后同时写入四个上下文：

- `AuthContext`（`InheritableThreadLocal`：userId/username/displayName/superAdmin/permissions）
- `TenantContext`（`ThreadLocal<Long>`，用于新行 `tenant_id`）
- `TenantScopeHolder`（`InheritableThreadLocal<TenantScope>`，可见租户集合 + 是否 selfOnly）
- `OrgScopeHolder`；以及遗留的 `TenantUtil`（`@WithTenant` 才生效）

`TenantScopeServiceImpl.resolve` 读 `sys_user_tenant` + `sys_tenant`（is_current、visibility=SELF_ONLY / TENANT_SUBTREE、path/depth/rootEnterpriseId），**不做缓存，异常时 fail-closed 返回 `TenantScope.empty`**；超管/租户管理员由 `AuthInterceptor` 放宽 `withSelfOnly(false)`。内部需要切系统身份时用 `AgentContextSnapshot.capture/restore`。

**2. 落库怎么写**
`AuditMetaObjectHandler.insertFill` 统一填 `createdBy/updatedBy/createdAt/updatedAt/tenantId`（`tenantId` 取不到时填 0），只有 `SysRole / SysUserRole / SysUserTenant / IdentityProvider` 豁免；业务 service 仍显式 `setTenantId` 兜底。

**3. 查询怎么拦**
`MyBatisPlusConfig` 注册 `MybatisPlusInterceptor`：`DataPermissionInterceptor` + `PaginationInnerInterceptor(POSTGRE_SQL)`。改写规则很讲究：

- 只处理白名单表；`scope=null`（系统任务）放行；可⻅集合为空直接改写为 `1=0`；WHERE 已含 `tenant_id` 就跳过；只处理 `PlainSelect`；
- 追加 `tenant_id IN (visibleTenantIds)`；
- `selfOnly` 时，`TENANT_OWNER_TABLES`（31 张：`agent_session`、`agent_run`、`agent_instance`、`agent_model_provider`、`agent_api_key`、`agent_task`、`capability_skill`…）再加 `AND created_by = username`；
- `TENANT_ONLY_TABLES`（16 张：`im_conversation`、`im_message`、`agent_event`、`sys_audit_log`、`agent_super_agent`…）只按租户过滤；
- `beforePrepare` 对 UPDATE/DELETE 也追加同条件，解析失败仅 warn 放行。

**4. 异步线程怎么不丢上下文**
`AsyncConfig` 的 `@Primary runtimeAsyncExecutor` 会把 `TenantUtil / TenantContext / TenantScope / AuthContext / TaskLoopLimit` 抓到虚拟线程上重放，`finally` 全部 clear；所有调度/后台任务（`ApplicationPeriodicScheduler`、`ApplicationRunReconciler`、`AgentRouterScheduler`、`WorkerScheduler`、`PendingWaitWakeScheduler`、`StaleRunningRunReconciler`、`TenantResourceProvisioner`）都显式 `TenantScopeHolder.start(TenantScope.tenantOnly(...))` 并在 finally 清理。技能同步这种要跨租户扫的任务会主动清掉上下文。

**5. RBAC 与 SSO**
表：`sys_user_tenant / sys_tenant / sys_role / sys_permission / sys_role_permission / sys_user_role`；注解 `@RequirePermission(value, mode=AND|OR)` + `PermissionAspect`（`@Before @within || @annotation`）校验 `AuthContext.getPermissions()`，失败抛 FORBIDDEN。SSO 走 OIDC + PKCE(S256) + nonce（存 Redisson），`SsoOidcClient` 用 Nimbus `DefaultJWTProcessor` + `RemoteJWKSet` 验 ID Token，表 `identity_provider`、`sso_identity`，首次登录由 `SsoProvisioningService` 建用户并 `ensureDefaultAssignment`。

## 八、数字分身：Router + Worker 双实例的「主思行分离」

「数字分身」不是一个大 prompt 的 Agent，而是**两个 `agent_instance` 加一个绑定关系**：

- 表 `agent_super_agent`：`owner_user_id`、`agent_type`（CLOUD / LOCAL）、`router_instance_id`、`worker_instance_id`、`device_connection_id`、`public_visible`、`status`。
- `SuperAgentServiceImpl.create`：CLOUD 时用 `InstanceSpi` 建两个实例——
  - **ROUTER**：`instanceRole=ROUTER`，`IMPLICIT_TEXT`，负责「听、判断、说话、派活」；
  - **WORKER**：`instanceRole=WORKER`，`STRICT_FINISH`，负责「真的干活」；
  - 都是 `ownerScope=USER`、`businessType=SUPER_AGENT`，提示词由 `SuperAgentPrompt` 生成（角色 + 职责范围 + 全局路由指令 / STRICT 边界，指令取自系统配置）。
- LOCAL 类型不建实例，只绑 `device_connection`，由 `LocalAgentDispatcher` 转成设备任务。
- 渠道接入：`agent_channel_binding`（inbound_token_hash），`ChannelWebhookController POST /v1/channels/{bindingId}/inbound` 校验 sha256 签名后交给 `EventIngestService`。

**Router 的一轮是怎么跑的**

`AgentRouterScheduler` 的类注释说明了一切：每个 IM 线程有自己独立的 Router 会话，旧的 JSON 决策模式和 per-agent 守护会话已经退役。

1. **事件入库**：`EventIngestService` 从 `agent_thread` 取 seq 写 `agent_event`（`dedupe_key` 幂等）。私聊 → DIRECT；命中的 `agent_thread_subscription` → RELEVANT（"thread subscription"）；@Agent → DIRECT（"mentioned"），这两类直接标记 `group_processed`。其余群消息交给 Group Router 判断相关性。
2. **投递**：`agent_event_delivery` PENDING → `claim` CAS 成 CLAIMED；锁 `superagent:agent-router:{agentId}:{threadId}`。
3. **会话**：`ensureRouterSession` 为每个 (thread, agent) 建一个 `SessionType.ROUTER` 会话（owner 是 agent 的 owner）。
4. **提示词**：`[IDENTITY]`（owner、群成员、说话人是不是 owner）+ `[DELIVERIES]` 摘要 + 指令（读完整事件 recall_event、整批只回一次或派一个 Worker）。
5. **工具**：`AgentRouterToolService` 给 Router 的工具只有 `send_message`（写 `agent_outbound_message`，支持 CARD）、`dispatch`（直接插一条 `agent_work_item` 为 QUEUED）、`recall_event`、`subscribe_thread`、`close_thread`。`WorkerCapabilityTool` 用 `ContextPreparer.previewTools` 快照（缓存 60s）做「能不能干」的可行性判断。
6. **流式输出**：`AgentRouterStreamBridge` 只处理 ROUTER 会话且排除 subAgentRunId，flusher 线程合并增量推给前端（不落库）；run 结束后的纯文本由 `AgentRouterReplyService` 幂等落成 outbound（键 `router-final-…`，若本轮已 send_message 则跳过）。

**软 fork（AgentRouterFork）**：当父 Router 会话正忙，`fork.enabled` 且该 agent 活跃 fork < `max-per-agent`（默认 2）时，`startFork` 起一个子 ROUTER 会话并写 `agent_router_fork`（seqFrom/seqTo，RUNNING）。子会话**绝不直接发言**，回复先存在 fork 表里；`RouterForkMergeScheduler` 每 2 秒刷新状态，等父会话空闲后按事件序号严格顺序合并：seqFrom 还没到 → WAITING_SEQ，已经过期 → 直接 MERGED，正好连续 → 发回复、追加父会话 summary、关闭子会话。这就是「并发响应但不乱序」的做法。

## 九、Worker 机制：CAS 抢占 + 报告回写 + 看门狗

Worker 是一个清晰的状态机（`WorkItemStatus`）：

```
QUEUED → DISPATCHING → RUNNING → WAITING / BLOCKED / COMPLETED|DONE / FAILED / CANCELLED / SPECULATING
```

- **`WorkerScheduler`**：定时扫描 + `WorkerWorkItemQueuedEvent` 实时唤醒；支持配额 `max-concurrent`（GLOBAL 时拿锁 `scheduler:worker-dispatch`）、`queue-capacity`、`max-active-per-agent`；按 `priority, id` 取 QUEUED；`claim` 用 **CAS（QUEUED→DISPATCHING）**；调 `WorkerDispatchPort.dispatch(WorkerDispatchCommand)`，成功后 CAS 成 RUNNING 并写 `worker_session_id`；还会 `recoverStuckDispatching` 回收卡死的 DISPATCHING。
- **`WorkerDispatchService`**：以 owner 身份建 `SessionType.WORKER` 会话，`WorkerBindingPort.bind` 只写 `worker_session_id`，`sessionSpi.bindWorkItem`，然后 `chat(goal, runMode, noClarification)`——**Worker 默认不允许反问用户**，这跟 Router 的 `ask_clarification` 裁剪是同一套设计语言。
- **回写**：`WorkerTerminalListener`（`@HighestPrecedence`）把 RunStatus 映射回 work item；`WorkerReportServiceImpl.onWorkerTerminal` 更新 `agent_work_item` 状态/summary、触发 `WorkItemLifecycleSpi.onTerminal`、`WorkItemCardProjector` 投影卡片，并**追加一条 `agent_event`（kind=WORKER_REPORT）和 PENDING delivery，反过来唤醒 Router 去汇报结果**——Router 和 Worker 之间就这么闭环了。
- **看门狗**：`SuperAgentWatchdogTask` 每分钟 + Redisson 锁跑一次，写 `agent_watchdog_run`（RUNNING/SUCCESS/FAILED + 三类 stuck 计数），修复三类超时：DISPATCHING 超时的 work_item → FAILED、CLAIMED 超时的 delivery → PENDING、SENDING 超时的 outbound → RETRY。

## 十、群聊 Group Router：先判断「谁该听」，再决定「谁来干」

群聊里如果每条消息都让每个数字员工开一轮，成本会爆炸。agent-sphere 的办法是在 Router 之前再加一层 **Group Router**：

`GroupChatBootstrapServiceImpl` 建 `agent_thread` 并为 GROUP 建一个 `SessionType.GROUP_ROUTER` 会话（绑租户当前的 GROUP_ROUTER 实例）。

**两条触发路径**：
- 实时：`GroupRouterWakeEvent` → `GroupRouterRealtimeTrigger`（AFTER_COMMIT）→ `GroupRouterWakeDebouncer`（按 threadId 去抖，默认 500ms 合并突发消息）→ 拿 thread 锁 → `processThreadNow`；
- 补偿：`GroupRouterScheduler` 每 3 秒扫一次。

**处理一批消息**（`GroupRouterScheduler`，锁 `super-agent:group-router:{threadId}`）：

- 批大小配置：`batch.max-events: 20`、`batch.max-chars: 12000`、`batch.max-wait-ms: 3000`；
- 取 `group_processed_at` 为空的事件，按 `max-chars` 裁剪；**装不下的事件留给下一批——router 绝不能对它没看到的消息做决策**（代码里专门写了这一句）；
- 缺会话 / 缺租户 GROUP_ROUTER 实例 / 路由不到 → 记为 OBSERVE；
- 候选 = `rawMeta.agentIds` 中 ACTIVE 的实例；
- 提示词分四段：`[GROUP]` / `[SUMMARY]`（`summary.max-chars: 2000`）/ `[AGENTS]` / `[MESSAGES]`；
- 要求模型输出 JSON：`GroupRouterDecision{ deliver[{agentId, reason}], ignore, summary }`；
- `GroupRouterRunService` 以 **READ_ONLY** 模式同步等终态（默认 60s）；解析失败走 fallback——**只取被 @ 的 agent**；
- 落地：deliver 必须命中候选；`insertDelivery`（RELEVANT→PENDING，IGNORE→PROCESSED，唯一键 event+agent），写回 `group_decision`、`group_reason`、`group_processed_at`，更新 `thread.summary`，再发 `AgentDeliveryReadyEvent` 唤醒对应 Agent Router。

失败按指数退避重试（`retry.max-attempts: 5`、`base-backoff-ms: 3000`），达上限降级为 OBSERVE。决策类型枚举 `GroupRouterDecisionType`：`DIRECT / RELEVANT / IGNORE / OBSERVE / PASS_THROUGH`。

一句话总结这一层的分工：**Group Router 只做「相关性路由」，绝不执行任务；Agent Router 才决定「说话还是派活」；Worker 才真正执行。** 三层各自只关心一件事。

## 十一、应用 Agent 场景：把「一个 Agent」包装成「一个有场景的应用」

`ApplicationController`（`@RequestMapping(ApiPrefix.V1 + "/application/apps")`）背后是四张表：

| 表 | 关键字段 | 作用 |
|---|---|---|
| `biz_application` | app_key、app_type(SYSTEM/CUSTOM/EXTERNAL)、entry_mode、owner_scope(PLATFORM/ENTERPRISE/ORGANIZATION/USER)、owner_user_id、config | 应用主体 |
| `biz_application_scene` | scene_key、scene_type(**CHAT / QA / PAGE / PERIODIC / ACTION**)、config | 应用下的场景 |
| `biz_application_member` | member_role(OWNER/ADMIN/MEMBER) | 成员 |
| `biz_application_instance` | scene→instance_id、system_prompt、capability_specs、template_instance_id | 场景绑定的实例 |
| `biz_application_run` | trigger_type(MANUAL/CRON/EVENT/PAGE)、idempotency_key、work_item_id、status(QUEUED/RUNNING/WAITING_APPROVAL/SUCCEEDED/FAILED/CANCELLED) | 运行记录 |

关键设计：

- **权限 fail-closed**：`ApplicationAccessPolicy` 按 `owner_scope` 判定（个人应用 = owner + ADMIN 成员；企业/组织应用 = 对应管理员），判不准就拒绝。
- **场景配置按类型校验**：`SceneConfigValidator`——CHAT 校验 agent 绑定，PERIODIC 校验 cron/timezone/runAsUserId，PAGE 校验 schema。
- **场景 ⇄ 实例的幂等绑定**：`ApplicationInstanceServiceImpl.applyTemplate` 把 systemPrompt、能力、MCP（来自 `biz_application.config`）幂等写入 `agent_instance`，提供 `ensureAll / repairAll / archive`——模板升级或租户升级后可以自动补齐。`agent_entity_binding` 记录 `APPLICATION / APPLICATION_SCENE / APPLICATION_RUN` 这类实体的绑定，`EntityAgentDirectoryServiceImpl` 只返回 ACTIVE 且同租户的。
- **运行链路复用 Worker 队列**：`ApplicationRunServiceImpl.trigger` 取 agent（场景绑定优先，其次应用绑定）→ 幂等键 `app:{app}:scene:{scene}:user:{user}:req:{id}` → 插 run → `WorkItemDispatchSpi.dispatch` 生成一条 `agent_work_item`（`requestSource=APPLICATION_RUN`、`entityType=APPLICATION_SCENE`、带 sceneId）→ 进入前面那套 Worker 队列。也就是说**应用场景不是另一条执行路径，而是 Worker 机制的一种入口**。
- **定时与对账**：`ApplicationPeriodicScheduler` 按 PERIODIC 场景的 cron 调 `triggerCron`；`ApplicationRunReconciler` 处理超时重试/失败；`ApplicationRunLifecycleListener` 通过 `WorkItemLifecycleSpi` 把 work item 状态回写到 run。
- **CHAT 与训练**：`ApplicationChatServiceImpl` 用场景实例建会话，训练走 `ApplicationSceneTrainingService`。

## 十二、小结：这套代码里最值得抄的 6 个设计

1. **上下文预算可观测**：8 类上下文占比用真实 `prompt_tokens` 校准后可视化，压缩不再是黑盒。
2. **压缩 + 回读**：`COMPACTED_SENTINEL` 标记压缩区，被挤掉的历史工具结果用 `read_tool_result` 回读，`agent_compact_record` 留痕。
3. **技能渐进加载**：`list/search → get(structure) → get(sectionHeading) → get(startLine,endLine)`，配合强制的 `# H1 / ## stepN / ### stepN.M` 格式和 todo 锚点，token 省了、模型也不迷路。
4. **Router / Worker 分工**：Router 负责「听与说、派活」，Worker 负责「STRICT_FINISH 地干活」，Worker 结束再以事件唤醒 Router——异步闭环，soft-fork 保序合并。
5. **三层路由**：Group Router 相关性 → Agent Router 决策 → Worker 执行，各层只做一件事，且都有状态回写与补偿扫描。
6. **租户三层兜底**：线程上下文继承（异步重放 + finally clear）+ MetaObjectHandler 落库填充 + MyBatis-Plus 行级 SQL 改写（31 张 owner 表加 `created_by`，16 张仅租户），异常 fail-closed。

再说一句部署：两个后端副本、无会话亲和、状态全在 PostgreSQL + Redis、SSE 靠 `agent_timeline.afterSeq` 补洞——这不是「顺手写的」，而是从第一天就按多副本设计的。

> 项目地址：`agent-sphere`（后端 19 模块 + React 19 前端 + Chrome 扩展 + Copilot Widget + Electron 桌面端），联系方式：18001268330@163.com / zhangleielvin@gmail.com。
