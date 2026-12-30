# AgentSphere

[English](README.md) | **中文**

<p>
  <img alt="Java 21" src="agent-sphere-readme/icons/java.svg" height="24" />
  <img alt="Spring Boot 3.4" src="agent-sphere-readme/icons/spring-boot.svg" height="24" />
  <img alt="PostgreSQL 16" src="agent-sphere-readme/icons/postgresql.svg" height="24" />
  <img alt="Redis 7" src="agent-sphere-readme/icons/redis.svg" height="24" />
</p>

<p>
  <img alt="React 19" src="agent-sphere-readme/icons/react.svg" height="24" />
  <img alt="TypeScript" src="agent-sphere-readme/icons/typescript.svg" height="24" />
  <img alt="Ant Design 6" src="agent-sphere-readme/icons/ant-design.svg" height="24" />
  <img alt="Vite 6" src="agent-sphere-readme/icons/vite.svg" height="24" />
  <img alt="Kubernetes k3s" src="agent-sphere-readme/icons/kubernetes.svg" height="24" />
  <img alt="Chrome MV3" src="agent-sphere-readme/icons/chrome.svg" height="24" />
</p>

> 4A = **业务架构（Business Architecture）/ 应用架构（Application Architecture）/ 技术架构（Technology Architecture）/ 数据架构（Data Architecture）**

## 目录

- [0. 一句话定位](#0-一句话定位)
- [产品概览](#产品概览)
- [1. 业务架构](#1-业务架构)
- [2. 应用架构](#2-应用架构)
- [3. 技术架构](#3-技术架构)
- [4. 数据架构](#4-数据架构)
- [5. 4A 对照矩阵](#5-4a-对照矩阵)
- [6. 快速开始](#6-快速开始)
- [7. 仓库地图](#7-仓库地图)
- [8. 开发与验证](#8-开发与验证)

---

## 0. 一句话定位

> 把 **LLM + 工具 + 浏览器 + 记忆 + 模型路由** 封装成一个**可配置的 Agent 实例**，并通过对话、业务应用与场景、协作、任务/补全 API、嵌入 Widget、浏览器扩展和本地设备工具对外交付。

AgentSphere 不是单个 Agent，而是**多租户的 Agent 托管、应用封装与协作平台**。实例是配置单元，能力是供给单元，模型是路由单元；应用围绕场景自管实例封装业务入口；Super Agent 通过数字分身、IM 和外部渠道完成路由与执行。它们共享同一套运行时、租户/角色权限模型和持久化层。

---

## 产品概览

以下为部署环境的实际界面截图。相同页面的中英文成对展示；本文件使用 `-zh` 截图，[README.md](README.md) 使用对应的 `-en` 截图。

登录页 `/user/login` 支持账号密码登录、已配置的 OIDC 单点登录、注册入口及中英文切换。

![登录页](agent-sphere-readme/snapshot/07-login-zh.png)

### 智能体

智能体工作区是核心配置与对话入口。`/chat` 与 `/chat-lite` 提供多会话对话、流式回复、时间线与循环观测、工具调用展示、图片/文档预览、L2 工具审批、上下文用量、反馈与分享链接。`/instances` 管理 Agent 实例的提示词与开场白、模型路由、运行策略、循环上限、记忆、能力绑定与入口开关；同一工作区还提供任务中心、文档中心、模型/能力/Hub 设置和本地设备管理。

| 智能体对话 | 智能体管理 |
|---|---|
| ![智能体对话](agent-sphere-readme/snapshot/01-chat-zh.png) | ![智能体管理](agent-sphere-readme/snapshot/02-instances-zh.png) |

设置中心从右上角头像菜单进入，包含四个子菜单：**模型与路由**（个人模型供应商、API Key 与模型路由，以及企业共享只读视图）、**我的能力**（按类型维护 MCP、Skill、CLI、Builtin 能力定义）、**能力 Hub**（浏览、关注与安装已发布的 MCP/Skill/CLI 条目）、**账户与安全**（个人资料/头像、偏好设置、租户切换、修改密码与会话安全）。

| 模型与路由 | 我的能力 |
|---|---|
| ![模型与路由设置](agent-sphere-readme/snapshot/08-settings-models-zh.png) | ![我的能力设置](agent-sphere-readme/snapshot/09-settings-capabilities-zh.png) |
| **能力 Hub** | **账户与安全** |
| ![能力 Hub 设置](agent-sphere-readme/snapshot/10-settings-hub-zh.png) | ![账户与安全设置](agent-sphere-readme/snapshot/11-settings-account-zh.png) |

| 应用 | 协作 | 平台管理 | 租户管理员 |
|---|---|---|---|
| `/apps` 将 Agent 封装为内置、外部或自定义应用，管理场景、场景自管实例、成员、授权、运行记录和项目空间。 | `/collab` 提供会话、数字分身、联系人、训练/活动页面、IM 消息和项目协作入口。 | `/platform-admin` 治理企业、用户、角色、权限、OIDC 提供商、平台 Hub、系统应用、全局设置、数据字典与审计。 | `/tenant-admin` 管理当前企业的组织、成员、角色/权限、共享资源、身份供应商、应用和审计。 |
| ![应用中心](agent-sphere-readme/snapshot/03-apps-zh.png) | ![协作](agent-sphere-readme/snapshot/04-collab-zh.png) | ![平台管理](agent-sphere-readme/snapshot/05-platform-admin-zh.png) | ![租户管理员](agent-sphere-readme/snapshot/06-tenant-admin-zh.png) |

---

## 1. 业务架构

### 1.1 定位

| 维度 | 内容 |
|---|---|
| 服务对象 | 平台管理员 / 租户管理员 / 运营开发者 / 应用所有者与成员 / 终端用户 / 协作使用者 / 外部业务系统 / IM 与渠道用户 / 桌面端用户 |
| 核心价值 | 团队只配置一次 Agent，就能通过对话、应用场景、协作、任务与补全交付，无需编写编排代码：它可调用 MCP/Skill/CLI/内置/本地工具、操作真实浏览器并返回结构化结果 |
| 交付形态 | 对话式（控制台 / Widget）· 应用场景（对话 / 问答 / 页面 / 定时 / 动作；工作台 / 微应用 / iframe / 新标签页入口）· 任务式（提交 + 回调，以及周期任务自动化）· 能力式（单次补全）· 数字员工与协作（`/collab`、Super Agent、IM）· 桌面端（本地工具与浏览器） |
| 差异化 | 实例级配置、场景自管应用实例、真实浏览器操作、MCP/Skill/CLI Hub、多供应商故障切换、Super Agent 路由、租户/组织治理、文档/任务中心和本地设备工具 |

#### 产品形态

| 入口 | 产品形态 | 主要能力 |
|---|---|---|
| `/chat`、`/chat-lite`、`/instances` | 智能体工作区 | 配置 Agent 实例；多会话对话；时间线、循环与上下文观测；L2 审批；文档与任务 |
| `/apps`、`/workspace` | 应用中心 | 浏览与管理内置/外部/自定义应用、场景、成员、场景对话/训练与运行记录；项目空间 |
| `/collab` | 协作 | 会话、数字分身、联系人、训练/活动视图、IM 消息与项目助手入口 |
| `/tasks`、`/documents` | 任务与文档中心 | 单次任务与产物、周期任务自动化、文档目录/编辑/评论与分享链接 |
| `/tenant-admin` | 租户管理 | 组织、成员、角色与权限、共享资源、身份供应商、应用与审计 |
| `/platform-admin` | 平台管理 | 企业、用户、角色、权限、身份提供商、平台 Hub、系统应用、全局设置/资源模板、数据字典与审计 |
| `/account/devices` + AgentSphere Desktop | 设备与本地工具 | 设备配对/令牌、心跳与任务流、本地工具授权、浏览器数据与截图 |
| 嵌入 Widget / Chrome 扩展 / 外部 API | 其他客户端 | Shadow DOM 对话组件、MV3 浏览器控制、单次补全与分阶段任务 |

- 所有控制台路由均需认证；前端菜单按权限展示，服务端通过 `@RequirePermission`、租户/组织范围和会话入口策略做强校验。
- `/workspace` 保留为应用中心的兼容别名。
- 公开分享路由（`/s/:shareToken`、共享文档预览）与 `/api/v1/api/*` 外部能力 API 属于显式白名单。

### 1.2 角色与职责

| 角色 | 主要入口 | 关注点 |
|---|---|---|
| 平台管理员 | `/platform-admin` | 企业、平台用户、角色、权限、身份提供商、平台 Hub、系统应用、全局设置、数据字典、审计 |
| 租户 / 企业管理员 | `/tenant-admin` | 组织树、成员、角色与权限、共享资源、身份供应商、应用、审计 |
| 运营 / 开发者 | 智能体工作区与设置 | 配置实例、绑定能力、管理 MCP/Skill/CLI 资源、调优供应商/路由、任务与文档 |
| 应用所有者 / 管理员 / 成员 | `/apps` | 维护应用、场景、场景实例、成员、授权与运行；访问校验默认拒绝 |
| 终端用户 | `/chat`、`/chat-lite`、Widget、场景对话 | 提问、回答澄清、审批敏感工具、观察执行、分享会话/文档 |
| 协作使用者 | `/collab`、项目空间 | 群聊/Agent 会话、数字分身训练/活动、联系人、需求与项目助手 |
| 外部业务系统 | `/api/v1/api/tasks`、`/api/v1/api/completions` | 通过 `code + subject + businessType` 提交分阶段任务、获取产物、执行单次补全 |
| IM / 渠道用户 | IM、webhook、嵌入渠道 | 向 Super Agent 发消息并通过 outbox 接收路由后的回复 |
| 桌面端用户 | AgentSphere Desktop | 运行本地工具与桌面浏览器、审批或信任设备、使用本地运行时驱动 |
| 浏览器操作者 | Chrome 扩展 | 让 Agent 通过 CDP 操作真实页面；处理截图、回调和任务流 |
| 受信内部服务 | `/api/v1/auth/introspect` | 使用服务令牌 + 时间戳 + HMAC 校验 opaque token，供跨系统认证使用 |

### 1.3 业务能力地图

![业务能力地图](agent-sphere-readme/diagrams/zh/01-business-capability-map.png)

### 1.4 核心业务流程

#### 对话式路径（人在环路中）

![对话式路径](agent-sphere-readme/diagrams/zh/02-conversational-path.png)

请求线程只创建 run 并返回 `{runId}`，实际执行在虚拟线程中完成。`wait` 和澄清会挂起 run 而不是占用线程，L2 审批走独立的审批/授权流程。每轮交互都持久化到 `agent_timeline`，SSE 客户端通过 `afterSeq` 断线补齐。

#### 任务式路径（系统到系统，三阶段）

![任务式路径时序](agent-sphere-readme/diagrams/zh/03-task-path-sequence.png)

外部调用方通过 `/api/v1/api/tasks` 提交任务，并携带 `code + subject + businessType`。任务依次执行 execute、结构化 extract，校验失败时进入 refine，最后通过 `callbackUrl` 或轮询返回结果。任务中心展示单次任务/产物，并提供带 cron、时区、漏触发与阻塞策略的周期任务自动化。

#### 能力式路径（供给 → 消费）

![能力式路径](agent-sphere-readme/diagrams/zh/04-capability-path.png)

能力来源包括 MCP Server、Skill、CLI 命令、内置工具（Java SPI）与桌面本地工具。MCP/Skill/CLI 可以发布到 `PLATFORM` / `ENTERPRISE` 两级 Hub 供浏览、关注与安装；安装后在本地保留来源/版本快照。`ContextPreparer` 聚合工具 Schema，`ToolExecutor` 负责分发，L2 与设备授权负责敏感执行拦截。

#### Super Agent 路径（数字员工）

![Super Agent 路径时序](agent-sphere-readme/diagrams/zh/05-super-agent-path.png)

Super Agent 是由 **Router 实例 + Worker 实例 + 渠道绑定** 组成的数字员工，还可以绑定项目/实体。入站事件形成线程与工作项；Group Router 判断相关性，Agent Router 创建工作项，Worker run 产出报告，外发消息最终回到来源渠道。Watchdog 与保留任务保证链路可控。

#### IM 协作路径

![IM 协作路径](agent-sphere-readme/diagrams/zh/06-im-collaboration-path.png)

IM 同时支持人与人、人与 Agent 协作。会话、参与者、消息、附件、通知和读游标独立于 Agent 时间线；一条消息可以触发 Agent run，回复再写回 IM 消息。会话输入、澄清与 SSE 更新把 IM 交互接入运行时，但不共用时间线表。

### 1.5 业务规则

| 规则 | 原因 |
|---|---|
| 会话按入口控制：`allow_console_session` / `allow_widget_session`（Widget 默认 false）；`INTERNAL` 始终放行 | 控制台与 Widget 共用 API，只能靠 `X-Client-Surface` 与 `SessionSurfacePolicy` 区分；强制 Widget 请求携带请求头，避免默认套用控制台放行 |
| 技能正文必须是 `# H1 + ## stepN + ### stepN.M` | 步骤号是待办回查技能正文的锚点；格式破坏后无法按步检索 |
| MCP/Skill/CLI Hub 分为 `PLATFORM` / `ENTERPRISE` 两级；发布、关注、安装与下架均校验范围（MCP/Skill 支持下架，CLI Hub 仅浏览/关注/安装） | 平台条目对租户可见，企业条目只留在本企业；安装副本保留来源/版本，技能同步每次扫描都留痕 |
| 任务超时 = `max(调用方值, 服务端下限)`；服务端下限为 3 小时，轮询兜底默认 1 小时 | 生产任务需要长执行窗口，调用方不能把安全下限调低 |
| `finish` 是 Agent 运行唯一合法收口，纯聊天实例不暴露 | 否则模型几句话假装交付并静默失败；保留真实 `finish_reason`，无工具调用的 length/content_filter 按失败处理 |
| 循环预算持久化在 run 上（`loop_count` / `loop_limit`），`PINNED` 优先；“不要再调工具”提示只在接近最后一轮时注入 | 重入、审批和重试不能重置预算；过早禁用工具会把未完成工作截成半成品 |
| 一个 Super Agent 固定拥有一个 Router 实例、一个 Worker 实例和渠道绑定 | Router 判断相关性与归属，Worker 执行；角色分离避免一个 Prompt 同时做两件事 |
| 入站渠道事件先落库再路由；delivery 与外发消息必须幂等；工作项通过 CAS 领取，终态只由 Worker 报告写入 | Webhook 重试与调度重试不能重复派发或覆盖已完成结果 |
| 外发回复采用 persist-then-send + 重试 + 幂等键 | 渠道投递可能失败，outbox 才是事实来源 |
| 应用场景绑定会把实例标记为 `usage_kind=SCENE` 并写入 `managed_application_id` / `managed_scene_id`；普通助手保持 `ASSISTANT` | 场景实例由应用生命周期托管，不能和个人 Agent 混用 |
| 场景配置按场景类型校验；场景运行携带幂等键，并通过工作项管线（`requestSource=APPLICATION_RUN`）派发 | 应用复用 Agent 运行时而不是维护第二套执行器，同时保证重试安全 |
| 应用访问默认拒绝：个人应用可由所有者/成员读取、由所有者/ADMIN 管理；企业/组织/平台应用要求对应范围管理员；未知范围直接拒绝 | `owner_scope` + 成员角色 + 租户/组织上下文是唯一授权依据 |
| 租户范围从 `sys_user_tenant` 解析，可见性为 `SELF_ONLY` / `TENANT` / `TENANT_SUBTREE`；空范围或解析失败 fail-closed | `DataPermissionInterceptor` 按租户过滤，owner 表再叠加 `created_by`；范围管理员绕过 `SELF_ONLY` 限制 |
| 本地工具有两层审批：服务端 L2 与桌面端执行器；设备 `ALLOW_ALL` 对该设备同时放行这两层 | 受信任设备不应重复确认，但信任必须可限定、可审计 |
| 设备授权不会绕过工具开关、命令/应用白名单、workspace、超时、限流与并发限制 | 设备信任只减少弹窗，不放宽执行护栏 |

### 1.6 范围边界（非目标）

- **不是通用工作流编排器**：编排发生在单个 Agent 的 ReAct 循环内；应用提供的是带类型的场景和定时/动作触发，不是可视化 DAG 设计器。
- **不做模型训练 / 微调**：只做推理侧路由与适配。
- **不做 SaaS 计费 / 配额**：已有租户、组织和可见范围模型，但没有计费或配额模块。
- **没有服务端浏览器农场**：浏览器自动化由用户机器上的 Chrome 扩展或 AgentSphere Desktop 执行。

---

## 2. 应用架构

### 2.1 应用全景

![应用全景](agent-sphere-readme/diagrams/zh/07-application-landscape.png)

### 2.2 后端模块与依赖

后端是包含 19 个顶层模块的 Maven 反应堆；`agent-sphere-bootstrap` 是唯一可运行模块，负责 Flyway 迁移与 `application.yml`。

| 分组 | 模块 |
|---|---|
| 平台基础 | `common`（上下文、事件、错误、运行时配置）、`util`（JSON/Schema 工具）、`infrastructure`（MyBatis-Plus、Redis、Web 配置、拦截器、缓存、文件配置）、`bootstrap` |
| 运行时 | `runtime-kernel`（run 协调器、SessionRunner、压缩、LLM 调用）、`runtime-orchestration`（Chat 运行时、SSE 中继/缓存、后台任务、项目助手钩子） |
| 能力供给 | `capability` 下的 `mcp`、`skill`、`cli`、`builtin`（各自按层拆分；内置工具是独立 SPI 模块）及其 Hub 服务 |
| 业务域 | `instance`、`model`、`admin`、`sso`、`completions`、`tasks`、`channel-spi`、`im`、`superagent`、`device`、`application`、`project`、`resource-template` |
| 共享契约 | `channel-spi`（渠道适配器契约）与各域内的 `*-spi`；`resource-template` 目前是空占位模块，企业默认资源模板的实际供给逻辑位于 `admin` 的 `TenantResourceProvisioner` |

业务域统一按层拆分：

```text
-domain → -exception → -dtvo → -spi → -repository → -service → -controller
```

![后端模块依赖](agent-sphere-readme/diagrams/zh/08-backend-modules.png)

依赖纪律：

- `controller → service → repository → spi → domain`；Controller 只依赖 `*-spi`，不依赖实现。
- `runtime-kernel` 不依赖 `runtime-orchestration` 或 `infrastructure`；`runtime-orchestration` 依赖 kernel、infrastructure 与各域 SPI。跨层/跨副本副作用使用 Spring 本地事件和 `RedisEventBus`。
- `infrastructure` 依赖 `instance`、`model` 的 SPI/repository/service 以及 `admin-spi`；instance 与 runtime-kernel 不得反向依赖 infrastructure。
- 跨域协作通过 `*-spi` 完成；能力提供方实现 `CapabilityMcpSpi`、`CapabilitySkillSpi`、`CapabilityCliSpi` 与 builtin SPI 契约。

### 2.3 调用图

#### 静态组件关系

![静态组件关系](agent-sphere-readme/diagrams/zh/09-static-component-relationships.png)

#### 一次 `chat` 调用时序

![chat 调用时序](agent-sphere-readme/diagrams/zh/10-chat-call-sequence.png)

请求线程持久化 run 后返回 `202 {runId}`，虚拟线程执行 ReAct 循环。工具审批、本地设备工具、压缩和 SSE 事件都在循环内处理，并写入时间线/工具调用记录。

#### Super Agent 数字员工时序

![Super Agent 数字员工时序](agent-sphere-readme/diagrams/zh/11-super-agent-sequence.png)

#### IM 消息时序

![IM 消息时序](agent-sphere-readme/diagrams/zh/12-im-message-sequence.png)

### 2.4 集成矩阵

| 方向 | 对端 | 协议 / 凭证 |
|---|---|---|
| 入站 | Web 控制台（UI Next）、工作区与协作 | REST + SSE（`/stream`），Bearer Token |
| 入站 | 嵌入 Widget | REST + SSE，Token 存 `sessionStorage`；每个请求携带 `X-Client-Surface: widget` |
| 入站 | Chrome 扩展 | `/api/v1/runtime/user/task/stream` 任务 SSE + `/api/v1/chrome/callback`；页面截图 POST 到 `/api/v1/browser/screenshot` |
| 入站 | AgentSphere Desktop | `/api/v1/device-api/*` + `/api/v1/devices/me/*`，设备令牌、心跳与 SSE 任务流 |
| 入站 | 外部业务系统 | `/api/v1/api/tasks` 与 `/api/v1/api/completions`，`code + subject + businessType`，无 Bearer |
| 入站 | 受信内部服务 | `/api/v1/auth/introspect`，Bearer Token + `X-AS-Service-Token` + 时间戳 + HMAC 签名 |
| 入站 | IM / webhook 渠道 | 通过 `EventIngestPort` 归一化事件；渠道绑定 |
| 出站 | 渠道适配器 | IM / webhook 回复，来自 outbound outbox |
| 出站 | LLM 供应商 | OpenAI 兼容流式接口 + 按 `company` 选择供应商策略 |
| 出站 | MCP Server | Model Context Protocol（Streamable HTTP） |
| 出站 | OIDC 身份 Provider | Authorization Code + PKCE + nonce + JWKS |
| 出站 | 业务回调 | `callbackUrl` POST |
| 产品内 | 外部应用 | 通过应用 `entryUrl` 以 qiankun 微应用（`MICRO`）、`IFRAME` 或 `NEW_TAB` 打开；控制台壳只负责嵌入，应用自行维护 API/CORS 配置 |

### 2.5 工具与 Skill 渐进式加载

#### Tool 渐进式加载

暴露给模型的能力统一归一化为工具：MCP 工具、CLI 命令、内置工具与桌面本地工具共用一套 `RuntimeTool` / `ToolDescriptor` 模型。来源差异仅保留在内部执行适配层；`group` 只是可选展示命名空间，不参与权限与加载策略。

每次 Run 开始时，`ContextPreparer.prepare()` 解析实例能力绑定、补充系统工具、执行只读/角色过滤，并构建 `RuntimeToolCatalog`：

```text
Instance 能力绑定
  -> 解析 MCP / MCP Hub / CLI / builtin / local 工具 + 系统工具
  -> 只读过滤 -> 角色策略
  -> RuntimeToolCatalog（toolId、name、description、group、tags、schema tokens）
  -> 全量加载或延迟加载
```

加载策略完全由阈值自动判定，不提供 `enabled` 总开关或 `mode` 模式开关：

| 配置 | 默认值 | 含义 |
|---|---|---|
| `buukle.agent.tool-loading.eager-tool-limit` | `10` | 全量加载的最大工具数量 |
| `buukle.agent.tool-loading.eager-schema-token-budget` | `8000` | 全量加载的最大 schema Token 估算总量 |
| `max-loaded-tools` | `20` | 单会话动态加载工具数量上限 |
| `max-loaded-schema-token-budget` | `12000` | 动态加载工具的 schema Token 预算 |
| `search-page-size` / `search-max-page-size` | `10` / `20` | 工具检索分页 |
| `load-batch-max` | `10` | 单次 `load` 最多加载工具数 |
| `state-ttl-hours` | `24` | 已加载状态持久化 TTL |

- **全量加载（Eager）**：目录工具数 ≤ `eager-tool-limit` 且 schema Token 总量 ≤ `eager-schema-token-budget` 时，所有工具 schema 直接进入模型上下文，不注入 `tool_lib`。
- **延迟加载（Deferred）**：超过任一阈值时，`ContextPreparer` 注入 `tool_lib`（`builtin_28`），只激活 `systemRequired` 工具（`finish`、`ask_clarification`、`wait`、`todowrite`、`progress`、`read_tool_result`、`skill_library`、`skill_manage`、`delegate`、`tool_lib`）、配置的 `hotTools`（支持全局或实例级按 id/name/tag 配置）以及会话已持久化的有效加载项；其余工具只能通过 `tool_lib` 发现和加载。
- 调大阈值即可恢复全量加载，无需额外功能开关。

`tool_lib` 协议：

| Action | 行为 |
|---|---|
| `groups` | 列出分组及工具数/已加载数 |
| `list` | 分页浏览工具目录 |
| `search` | 按名称、展示名、描述、分组、标签检索，只返回紧凑摘要 |
| `load` | 按 `toolIds` 激活工具，完整 schema 从下一轮开始可用 |
| `loaded` | 查看当前已动态加载的工具 |
| `unload` | 卸载不再需要的工具，节省上下文 |

加载只把工具 schema 放入上下文，不绕过权限、角色、只读限制和 L2 审批：目录本身在权限、角色、只读过滤之后构建，被过滤掉的工具无法通过 `tool_lib` 加载。提示词会引导模型只在需要时查询、只加载当前任务相关的工具，并在工具不再需要时及时调用 `unload`。

已加载状态按会话持久化到 `agent_session_tool_load`（Flyway `V6`），带租户隔离与 TTL。`load`/`unload` 后，`ToolLibraryRuntime` 通过 `SessionToolStateSpi` 落库，并在运行时通过 `RunContextStore` 将更新后的 `KernelContext` 写回 Redis，使下一轮迭代立即看到新的工具定义；新一轮 Run、审批/重试恢复和重启恢复时再次从持久化状态恢复，并由 `ContextPreparer` 按当前目录、权限、只读和预算重新校验。过期记录由定时任务清理，会话删除时由 `SessionCleanupTask` 级联删除。

#### Skill 渐进式加载

Skill 不会整篇注入上下文。`skill_library`（`builtin_8`）提供渐进式读取协议：

| Action | 行为 |
|---|---|
| `list` / `count` | 返回已绑定 Skill 的摘要列表与总数；`list` 支持关键词过滤与分页 |
| `search` / `search_by_title` | 按标题/名称关键词查找 Skill |
| `get`（不传 section） | 只返回大纲：`# skill name`、`## stepN ...`、`### stepN.M ...` |
| `get(sectionHeading=stepN)` | 只返回指定步骤段落 |
| `get(startLine/endLine)` | 只返回指定行区间 |

推荐工作流：先用 `skill_library` 发现 Skill -> 读取大纲 -> 在任务清单中记录 `skillId` 与 `stepId` -> 执行每个步骤前再调用 `skill_library(action=get, skillId=..., sectionHeading=stepId)`，只读取该步骤正文。Skill 的创建/追加/更新使用 `skill_manage`（`builtin_9`），读写职责分离。这样长 Skill 的正文只在真正执行对应步骤时才进入上下文。

---

## 3. 技术架构

### 3.1 技术栈

| 层 | 选择 |
|---|---|
| 语言 / 运行时 | Java 21、Spring Boot 3.4.3、开启虚拟线程、Jackson 时区 `Asia/Shanghai` |
| 持久化 | PostgreSQL（k3s 使用 `16-alpine`；本地 compose 文件为 `14.23-trixie`）、MyBatis-Plus 3.5.9、Flyway 10.22.0；当前基线为 `V1__init.sql` 的 109 张表 + V2–V4 |
| 协调 | Redis 7 + Redisson 3.40.2；Redis pub/sub 事件总线、锁、SSE 缓存与缓存服务；统一走 Redisson/CacheService，不使用 Spring Data Redis |
| 韧性 / 缓存 | Resilience4j 2.3.0、Caffeine 3.2.0 |
| 工具 / Schema | MCP Streamable HTTP 客户端、victools 4.38.0、swagger-core 2.2.28、Hutool 5.8.34 |
| 认证 | Bearer opaque token、RBAC 权限、OIDC SSO、Nimbus JOSE+JWT |
| 运行时形态 | 虚拟线程 run、持久化挂起、Redisson owner 租约、Redis SSE 回放 + `agent_timeline.afterSeq`、后台任务 |
| Super Agent / 渠道 | Channel SPI 适配器、Group/Agent Router、Worker、Outbound 与 Watchdog 调度器、保留任务 |
| 前端 | `agent-sphere-ui-next`：React 19.2.5、UmiJS Max 4.6.51、Ant Design 6.4.3、TanStack Query 5、TypeScript、Biome、Jest；仓库内保留旧版 `agent-sphere-ui` |
| Widget | Vite 6 library mode、IIFE（`agent-sphere-widget.js` + `agent-sphere-auth.js`）、Shadow DOM |
| 扩展 | Manifest V3、原生 ESM、offscreen 任务流、`chrome.debugger` 仅限 `cdp-client.js` |
| 桌面端 | Electron 45.3.0、Node 22+、打包 UI Next 桌面构建、本地运行时驱动（opencode / Codex）、设备令牌用 Electron `safeStorage` 加密 |
| 部署 | k3s、Traefik Ingress、cert-manager、阿里云 ACR、Fleet GitOps、Alloy → Loki → Grafana 日志链路 |

### 3.2 部署拓扑

![部署拓扑](agent-sphere-readme/diagrams/zh/13-deployment-topology.png)

关键点：

- 两个后端副本、无会话亲和：会话/run 归属与租约放 Redis，状态与时间线落 PostgreSQL。
- SSE 断线优先从 Redis 回放最近事件（`SseEventCache`，每会话最多 300 条、滑动 TTL），更早历史通过 `agent_timeline.afterSeq` 回源。
- 一个前端副本提供 UI Next 静态资源；一个 Widget 副本通过独立 Ingress 域名提供嵌入脚本。两者都经 `/api` 调用后端。
- PostgreSQL 是单副本 StatefulSet + 20Gi `local-path` PVC；Redis 是单副本 Deployment。二者均无高可用，`local-path` 存储与节点绑定。
- 部署镜像来自 ACR，使用部署工作流写入的不可变 `sha-*` tag。
- `logging` 命名空间以 DaemonSet 运行 Alloy，采集 `agent-sphere` Pod 日志写入 PVC 支撑的 Loki，再由 Grafana 查询展示。

### 3.3 关键机制

| 机制 | 实现 | 解决的问题 |
|---|---|---|
| 异步 run | 请求线程创建 run 并返回 `{runId}`；在虚拟线程中执行 | 长任务不占 Tomcat 线程 |
| 单写者 | 一个 run 只由持有 owner 租约的副本执行；租约 60 秒续期并存 Redis | 正常执行不需要分布式状态机 |
| 挂起 / 恢复 | 澄清/等待记录 + 内存定时唤醒 + cron/补偿扫描 + CAS claim；审批/重试独立恢复路径；区分 `WAITING` 与 `AWAITING_USER` | 不占线程、可跨重启、只恢复一次 |
| 多副本协调 | Redisson 锁覆盖清理、技能/CLI 同步、pending wait、路由与保留任务；Redis pub/sub 使用 `runtime.*` 主题 | 任务不重复执行，副本间可互相唤醒 |
| 租户 / 组织上下文 | `TenantScopeHolder`（`SELF_ONLY` / `TENANT` / `TENANT_SUBTREE`）；`AuthInterceptor`；`DataPermissionInterceptor` 改写 SELECT；空范围写成 `1=0` | 全链路 fail-closed 的数据隔离，含后台入口 |
| 事件解耦 | Spring 本地事件 + `RedisEventBus` 分发运行时事件、AGUI 更新与后台任务通知 | 打破 kernel → orchestration 循环并支持跨副本投递 |
| 模型容错 | 按 `company` 选择 ProviderStrategy + 路由回退 + 分级重试/退避 | 供应商抖动不拖垮整批任务 |
| 流式一致性 | SSE 增量 + 持久化时间线 + `afterSeq` + Redis 事件缓存 + 前端按 `seq` 去重 | 断线与多端一致 |
| 上下文水位 | HistoryLoader + 分层压缩 + 工具结果压缩 + 真实 `prompt_tokens` 校准 + 上下文组成视图 | 防止上下文爆炸，并让用量可观测 |
| 工具 / Skill 渐进式上下文 | 统一工具目录 + 阈值全量/延迟加载 + `tool_lib`（builtin_28）加载/卸载 + 会话级持久化 + `skill_library` 大纲/步骤/行区间读取 | 大工具目录与长 Skill 不再膨胀模型上下文，且加载不绕过权限与审批 |
| 输入队列与后台任务 | `agent_input_message` 队列注入运行中引导；`agent_background_job` 心跳、转后台/取消/结算与通知 | 追问输入与后台工具任务不阻塞循环 |
| 渠道事件管线 | 先落 thread/event/delivery；Group Router + Agent Router + Worker 调度；Watchdog | Webhook 重试幂等；路由与执行可分别扩展 |
| 外发 outbox | persist-then-send + 退避重试 + 幂等键 | 渠道失败不丢回复 |
| IM 流 | 独立 IM SSE、通知、附件、会话输入与按会话读游标 | 消息投递独立于 Agent 时间线 |
| 应用场景 | 场景类型校验；通过 `biz_application_instance` 绑定 `usage_kind=SCENE` 实例；场景对话/训练；run → work item → Worker（带幂等键）；周期调度与补偿扫描 | 应用复用 Agent 运行时，不维护第二套执行器 |
| 任务自动化 | cron/时区校验、`next_fire_at` CAS 推进、漏触发/阻塞策略、日志表与 run 监听 | 无需外部调度器即可可靠运行周期任务 |
| 设备工具下发 | 设备令牌 + 设备/连接心跳 + SSE 任务流 + 租约/CAS 结算 | 本地工具跑在用户机器上，服务端不主动拨号设备 |
| 设备授权 | `agent_device` 上的 `PROMPT` / `ALLOW_ALL`，经 SSE 下发同时作用于运行时安全级别与桌面端执行器 | 受信设备免逐次确认，同时保留审计与护栏 |

### 3.4 关键技术决策

| 问题 | 决策 | 代价 |
|---|---|---|
| 工具必须快速返回，但等待可能几分钟 | `wait` 挂起而不是 sleep | 两条唤醒路径 + 状态机 |
| “没调工具”语义二义 | 三分支判据 + `finish` + `finish_reason` | 模型必须学会调 `finish` |
| 轮次预算在多次重入间漂移 | 持久化 `loop_count` 与 `loop_limit`，`PINNED` 优先 | 额外字段与幂等写 |
| 上下文爆炸 | 分层压缩 + 历史重建 + token 校准 | 压缩本身消耗 Token |
| 逻辑删除 vs 硬删除 | 会话清理是唯一受控硬删除，按 FK 顺序执行；其他保留任务按各自策略逻辑删除 | 删除顺序硬编码，硬删除后需 `VACUUM FULL` 回收磁盘 |
| 两副本、无亲和 | 状态持久化到 PostgreSQL；用 Redis 锁/租约/pub-sub 协调；SSE 补齐 | Redis 成为运行时依赖；实时性略降 |
| 供应商参数差异 | 按 `company` 选策略，不按模型名猜测 | 每个厂商一个实现 |
| 数字员工需要路由 + 执行 | 每个 Super Agent 一个 Router 实例 + 一个 Worker 实例 | 两套 Prompt 与运行时 |
| 渠道事件可能重试 | 先落库 + delivery 幂等 + 工作项 CAS | 更多调度表与状态 |
| IM 与 Agent 历史不同 | IM 表与 Agent 时间线分离，通过 id 关联 | 两套保留策略 |
| 本地工具必须跑在用户机器上 | 桌面端通过带设备令牌的流拉取任务，服务端不主动开端口 | 设备必须在线；需要租约/重试记录 |
| 设备全局信任 vs 逐次确认 | 设备策略同时影响运行时安全级别与桌面端执行器 | 影响面更大；变更写审计，执行护栏仍生效 |
| 应用需要自定义 Prompt/能力但不能复制执行器 | 场景自管实例 + 场景配置校验 + run 走工作项派发 | 需要所有权加固/修复路径与 V2/V3 迁移 |
| 租户隔离绝不能串数据 | 每次请求解析租户/组织范围；SQL 拦截器 fail-closed；空范围查不到任何行 | 查询需感知 scope，管理员需显式放行 |
| 能力需要共享但不能全局耦合 | `PLATFORM` / `ENTERPRISE` 两级 Hub + 本地安装副本 | 每次发布/安装/读取需解析范围并维护版本同步 |
| 文件需要与业务记录保持事务一致 | `agent_file_store` 用 PostgreSQL `bytea` 存文件字节，按 `biz_key` + `file_key` 管理 | 数据库体积增长，依赖清理/保留与 vacuum |

### 3.5 可观测性

| 层 | 载体 | 用途 |
|---|---|---|
| 请求 | `TraceIdFilter` + `ControllerLogAspect` | 串起一次 HTTP 调用并突出慢请求 |
| 用户 | `agent_timeline` | 用户可见执行轨迹；SSE 补齐来源 |
| 模型 | `agent_llm_interaction_record` | 原始请求/响应/推理与 token 用量；`prompt_tokens IS NULL AND duration_ms < 1000` 可识别供应商秒回错误 |
| 审计 | `sys_audit_log` + `*_run` 表 | 管理动作与后台任务轨迹 |
| 指标 | Micrometer `MeterRegistry`（经 `AgentMetrics`） | Super Agent / IM 计数器；没有 registry 时自动 no-op |
| Super Agent | `agent_work_item`, `agent_outbound_message`, `agent_watchdog_run`, `agent_router_fork` | 路由、派发、fork/merge 与投递可见性 |
| IM | `im_message`, `im_read_cursor`, `im_notification` | 会话投递、已读状态与通知 |
| 设备 | `agent_device`, `agent_device_connection`, `agent_device_task`, `agent_device_tool_run` | 在线状态、任务下发与本地工具执行 |
| 基础设施 | `k8s/09-logging.yaml`（Alloy + Loki + Grafana） | Pod 日志采集、存储与查询面板 |

日志级别：`com.buukle` 为 DEBUG；各 repository 包（`instance`、`model`、`tasks`、`completions`、`sso`、`admin`、`project`、`application`、`superagent`、`im`、`infrastructure.persistence`）、`com.buukle.agent.capability` 以及部分调度器 Mapper 为 WARN/INFO。

### 3.6 交付流水线

![交付流水线](agent-sphere-readme/diagrams/zh/14-delivery-pipeline.png)

- **CI**（`.github/workflows/ci.yml`）：在 push `main` 与 PR 时运行后端 `mvn -B test`；不运行 UI Next、Widget、扩展或桌面端检查。
- **部署**（`.github/workflows/deploy.yml`）：由 `v*` tag 或手动触发。先校验提交可从 `main` 到达，再运行后端测试，构建并推送后端、UI Next 前端与 Widget 镜像到 ACR，改写 `k8s/` 中三个镜像 tag 并提交到 `main` 触发 Fleet，最后按数字版本号打包 Chrome 扩展并创建/更新 GitHub Release。
- **桌面端**（`.github/workflows/desktop.yml`）：由 `v*` tag 或手动触发。构建 UI Next 桌面渲染器与 Electron 主进程、执行类型检查、打包 Windows x64 与 macOS x64/arm64 安装包，并附加到 Release。
- **本地等价**：`.local-workflow/deploy.sh`（`--dry-run` / `--skip-existing` / `--only` / `--tag`）与 `mirror-middleware-images.sh`，依赖 Docker，主要用于 macOS/Linux；Windows 优先使用 GitHub Actions。

### 3.7 技术债与风险

| 项 | 影响 |
|---|---|
| CI 只覆盖后端测试 | UI Next Jest、Widget Vitest、扩展语法/冒烟与桌面端类型检查依赖本地或独立工作流 |
| PostgreSQL 单实例、20Gi `local-path` PVC；Redis 单实例 | 无高可用；Redis 承载运行时协调、锁与 SSE 缓存，故障会削弱跨副本协调与回放；`local-path` 与节点绑定 |
| SSE 事件缓存每会话最多 300 条 | 只回放最近事件，更早缺口依赖 `agent_timeline.afterSeq` 回源数据库 |
| `agent_llm_interaction_record` 与 `agent_timeline` 是大表 | 会话清理执行硬删除；磁盘空间需 `VACUUM FULL` 才真正回收 |
| Flyway 历史已合并为 `V1__init.sql` | 旧库需对齐 V1 基线；V1–V238 历史迁移归档在仓库外；新迁移从 V2 开始 |
| 扩展/Widget 未与后端版本锁定 | 发布顺序靠人工保证；旧客户端可能调用新接口 |
| Super Agent 依赖多条调度链 | Group/Agent Router、Worker、Outbound、Watchdog 都健康才能端到端投递 |
| 渠道投递是 at-least-once | 消费方必须容忍重复回复；幂等键只能降低概率 |
| 文件字节存在 PostgreSQL（`agent_file_store.content`） | 文件增长直接推高数据库体积；清理覆盖 `browser-screenshot`、`chat-attachment`、`timeline-image`、`im-attachment` 等桶，仍需保留策略 |
| 桌面端驱动依赖外部安装 | opencode 服务与 Codex Desktop/CLI 的可用性和协议版本取决于本机环境 |

---

## 4. 数据架构

### 4.1 存储拆分

| 存储 | 内容 | 原因 |
|---|---|---|
| PostgreSQL | 109 张基线表、时间线、原始 LLM 交互、IM 消息、任务、文档与文件字节（`agent_file_store.content bytea`） | 强一致、`jsonb`、SQL 行级权限 |
| Redis（Redisson） | 缓存、分布式锁、运行时事件总线、SSE 事件缓存、会话/run owner 与状态、后台任务通知 | 多副本共享；必须走 Redisson/CacheService |
| 浏览器 `sessionStorage` | Widget Token | 跨站嵌入不共享 Cookie |
| 桌面端本地文件 | 桌面设置（`settings.json`）与加密设备令牌（`secrets.bin`，Electron `safeStorage`） | 设备凭据不进入后端与渲染进程 |
| k8s `local-path` 卷 | PostgreSQL 数据（20Gi）、Redis、Loki 日志 | 轻量单节点存储，无高可用 |

### 4.2 数据域

| 域 | 核心表 |
|---|---|
| Agent 配置 | `agent_instance`, `agent_instance_capability`, `agent_entity_binding` |
| 会话运行时 | `agent_session`, `agent_session_context`, `agent_session_input`, `agent_input_message`, `agent_run`, `agent_run_suspension`, `agent_pending_clarification`, `agent_pending_wait`, `agent_timeline`, `agent_tool_call_record`, `agent_tool_approval`, `agent_tool_approval_grant`, `agent_session_todo`, `agent_user_in_loop_record`, `agent_message_feedback`, `agent_background_job`, `agent_sub_agent_run`, `agent_sub_agent_report`, `agent_sub_agent_run_message` |
| 模型与记忆 | `agent_model_provider`, `agent_model_route`, `agent_api_key`, `agent_llm_interaction_record`, `agent_compact_record`, `agent_memory` |
| 能力供给 | `capability_mcp`, `capability_skill`, `capability_cli`, `capability_*_hub`, `capability_*_follow`, `capability_skill_sync_run` |
| 任务与补全 | `agent_task`, `agent_task_artifact`, `agent_task_automation`, `agent_task_automation_log`, `agent_completions`, `agent_completions_prompt`, `agent_completions_call` |
| Super Agent / 渠道 | `agent_super_agent`, `agent_channel_binding`, `agent_thread`, `agent_thread_subscription`, `agent_event`, `agent_event_delivery`, `agent_work_item`, `agent_outbound_message`, `agent_router_fork`, `agent_watchdog_run` |
| 应用与场景 | `biz_application`, `biz_application_scene`, `biz_application_instance`, `biz_application_run`, `biz_application_member`, `biz_application_grant` |
| 项目 | `pm_project`, `pm_project_member`, `pm_requirement`, `pm_requirement_activity`, `pm_requirement_comment`, `pm_requirement_comment_mention`, `pm_project_context_event`, `pm_project_assistant_config`, `pm_project_assistant_session`, `pm_project_analysis_batch` |
| IM / 协作 | `im_conversation`, `im_conversation_setting`, `im_message`, `im_participant`, `im_read_cursor`, `im_notification` |
| 桌面设备 | `agent_device`, `agent_device_connection`, `agent_device_session`, `agent_device_tool`, `agent_device_tool_run`, `agent_device_task`, `agent_device_task_delivery`, `agent_device_browser_bookmark`, `agent_device_browser_history` |
| 平台与租户治理 | `agent_user`, `agent_user_token`, `agent_user_preference`, `sys_user_locale`, `sys_i18n_text`, `agent_sso_identity`, `agent_identity_provider`, `sys_tenant`, `sys_user_tenant`, `sys_role`, `sys_permission`, `sys_role_permission`, `sys_user_role`, `sys_audit_log`, `agent_system_config`, `system_dic`, `agent_session_cleanup_run` |
| 内容与文件 | `agent_file_store`, `agent_document`, `agent_document_folder`, `agent_document_comment`, `agent_chat_share` |

### 4.3 ER 模型

> 物理外键只覆盖结构性边：`agent_run.session_id → agent_session`、`agent_task_artifact.task_id → agent_task`、`agent_instance_capability.instance_id → agent_instance`、`agent_api_key` / `agent_model_route → agent_model_provider`、`agent_completions_prompt.completions_id → agent_completions`、`sys_permission.parent_id → sys_permission`，以及 RBAC 关联表。其余关系——应用/场景、项目、设备、审批、渠道、IM 与文档——都是应用层维护的逻辑 `*_id` 关联。

![ER 模型](agent-sphere-readme/diagrams/zh/15-er-model.png)

`capability_mcp`、`capability_skill`、`capability_cli` 通过 `agent_instance_capability(capability_type, capability_id)` 多态绑定，没有外键。场景绑定通过 `biz_application_instance`，并镜像到 `agent_instance.usage_kind = SCENE`。

![设备与业务数据模型](agent-sphere-readme/diagrams/zh/17-device-business-model.png)

设备、补全、业务应用与项目相关表拆到第二张图，避免核心 ER 图过宽。

### 4.4 数据流

![数据流](agent-sphere-readme/diagrams/zh/16-data-flow.png)

关键特征：

1. 一个 run 写多张表：run 状态、时间线展示、工具详情、原始 LLM 交互以及后台任务/通知记录。
2. 时间线合并 SSE 增量与分页查询；前端按 `seq` 去重（子 Agent 行 `seq < 0`）。断线先从 Redis 回放最近事件，再用 `agent_timeline.afterSeq` 补齐更早历史。
3. 压缩链路：历史超阈值 → 压缩记录 → 会话摘要 → 后续 run 重建上下文。运行中的用户引导先进入 `agent_input_message` 队列，在下一个安全边界消费。
4. 清理任务每轮都记录，包括 dry run。会话清理按 FK 顺序硬删会话子树并清理过期文件桶；其他保留任务按域逻辑删除。
5. 渠道事件走 event/delivery → work item → run → outbound；IM 消息使用独立表，可通过会话输入触发 run。
6. 设备任务领取后通过设备 SSE 下发；结果写入 `agent_device_tool_run` 并合并进时间线；设备浏览器历史/书签保存在设备域表。
7. 业务应用、项目和补全各自维护运行/上下文表，通过 id 关联 Agent run/实体。场景运行走 `biz_application_run` → `agent_work_item` → Worker run；任务自动化写入 `agent_task_automation_log` 并复用任务运行时。
8. 文档与会话分享落在 `agent_document` / `agent_chat_share`；文档评论和文件桶通过 id 与分享 token 关联。

### 4.5 数据治理

| 规则 | 说明 |
|---|---|
| 逻辑删除 | 多数表带 `delete_flag`；类型在 `smallint`（0/1）与 `boolean` 之间不统一，SQL 必须匹配真实列类型。少数结构性/追加表没有该列（`sys_role`、`sys_permission`、`sys_role_permission`、`sys_user_role`、`agent_sso_identity`、`agent_task_artifact`、`agent_task_automation_log`）。会话清理是受控硬删除 |
| 通用列 | 新业务表带 `status`、`remark`、`delete_flag`、`created_by`、`updated_by`、`created_at`、`updated_at`；审计字段由 `AuditMetaObjectHandler` 自动填充 |
| 多租户 | `sys_tenant` 分层（`PLATFORM` / `ENTERPRISE` / `ORGANIZATION`，带 `path`、`depth`、`root_enterprise_id`）；`sys_user_tenant` 保存成员关系与可见性（`SELF_ONLY` / `TENANT` / `TENANT_SUBTREE`）。`DataPermissionInterceptor` 按租户范围改写 SELECT，owner 表再叠加 `created_by`；空范围变成 `1=0`；系统任务 scope 为空时不过滤 |
| 迁移 | 当前 4 个 Flyway 文件：`V1__init.sql`（合并基线，109 张表）+ V2 场景实例归属 + V3 加固 + V4 文档/任务索引。开启 `baseline-on-migrate`；已应用迁移不可修改，新迁移从 V2 开始 |
| 大表 | `agent_llm_interaction_record`、`agent_timeline`、`agent_tool_call_record` 与 `agent_file_store` 是增长主力 |
| 磁盘回收 | 硬删除只释放 PostgreSQL 内部空间，文件系统需 `VACUUM FULL` 才回收；文件字节直接增大数据库体积 |
| 索引 | 清理依赖会话时间/状态索引与 `agent_task(session_id)`；V4 增加文档实例/会话索引与任务/自动化索引 |
| 事件幂等 | 入站事件/delivery 按来源键去重；工作项通过 CAS 领取；cron 自动化用 CAS 推进 `next_fire_at` |
| 外发 outbox | 外发消息先落库后发送；重试复用同一幂等键 |
| 保留策略 | 会话清理硬删过期会话与文件桶；`SuperAgentRetentionTask`、`ImRetentionTask`、`AuditLogCleanupTask`、`StaleInteractionCleanupTask`、`UserTokenCleanupTask` 按各自周期与策略执行 |
| 资源范围 | `owner_scope` 的 `USER`、`ENTERPRISE`、`ORGANIZATION`、`PLATFORM` 全部 fail-closed 校验；企业默认资源来自 `tenant.resource-template`，每个企业初始化一次 |

---

## 5. 4A 对照矩阵

| 业务能力 | 应用落点 | 数据落点 | 技术手段 |
|---|---|---|---|
| 配置 Agent | `InstanceController → InstanceService` | `agent_instance`, `agent_instance_capability` | MyBatis-Plus + 租户/所有者拦截器 |
| 进行一次对话 | `ChatRuntimeController → ChatRuntimeService → SessionRunCoordinator / SessionRunner` | `agent_session`, `agent_run`, `agent_timeline`, `agent_tool_call_record` | 虚拟线程 + SSE `afterSeq` |
| 等待人工回答 | `SessionRunner` 挂起 → `ChatRuntimeService.resume` | `agent_pending_clarification` | CAS claim + 调度/补偿唤醒 |
| 等待一段时间 | `wait` 工具 → `WaitWakeTask` / `WaitingRunReconciler` | `agent_pending_wait` | 内存唤醒 + cron 兜底 |
| 让 Agent 使用工具 | `ContextPreparer.resolveTools → ToolExecutor → SPI` | `capability_*`, `agent_tool_call_record` | Java SPI + MCP + FiberSet |
| 让 Agent 看/点网页 | Chrome 扩展 → `/api/v1/chrome`；桌面浏览器 API | `agent_file_store`, `agent_timeline`, `agent_device_browser_*` | CDP + content script + 截图回调 |
| 业务需要结构化结果 | `TaskController` → execute/extract/refine | `agent_task`, `agent_task_artifact` | 异步轮询 + JSON Schema + 回调 |
| 周期性运行任务 | `TaskAutomationController → TaskAutomationService` | `agent_task_automation`, `agent_task_automation_log` | cron/时区 + `next_fire_at` CAS + run 监听 |
| 切换模型 / 降级 | `RouteController → ModelProviderService` | `agent_model_provider`, `agent_model_route`, `agent_api_key` | ProviderStrategy + 路由回退 + 退避 |
| 谁能用什么 | `@RequirePermission` + `AuthInterceptor` + `DataPermissionInterceptor` | `agent_user`, `sys_role`, `sys_permission`, `sys_user_tenant` | RBAC + 租户/所有者 SQL 范围 |
| 单点登录 | `SsoAuthController` | `agent_identity_provider`, `agent_sso_identity` | OIDC + PKCE + nonce + JWKS |
| 内部服务认证 | `AuthIntrospectController` | opaque 用户令牌与 claims | 服务令牌 + 时间戳 + HMAC |
| 事后追责 | `AuditLogAspect` / `AuditLogController`、`TimelineRecorder` | `sys_audit_log`, `agent_timeline` | AOP + 事件漏斗 |
| 运行数字员工 | `SuperAgentController → SuperAgentService` | `agent_super_agent` + Router/Worker 实例 | Router + Worker 拆分 |
| 接入渠道消息 | `ChannelWebhookController → EventIngestService` | `agent_thread`, `agent_event`, `agent_event_delivery` | 幂等 ingest + Channel SPI |
| 路由并执行工作项 | `GroupRouterScheduler → AgentRouterScheduler` | `agent_work_item`, `agent_router_fork` | 相关性路由 + CAS 派发 + fork 合并 |
| 回复渠道 / IM | `OutboundDispatchScheduler` / `ImMessageService` | `agent_outbound_message`, `im_message`, `im_notification` | Outbox + IM SSE + 读游标 |
| 从桌面客户端使用 Agent | `agent-sphere-desktop` ↔ 设备控制器 | `agent_device`, `agent_device_connection`, `agent_device_session` | 设备令牌 + 心跳 + SSE |
| 在用户电脑上执行本地工具 | `DeviceLocalToolCapability → DeviceToolExecutionServiceImpl`；桌面端 `LocalToolExecutor` | `agent_device_tool`, `agent_device_tool_run`, `agent_device_task`, `agent_device_task_delivery` | SSE 任务下发 + 产物回传 |
| 按设备信任无人值守工具 | `DeviceConsoleController.updateToolAuthorization`, `ContextPreparer.resolveLocalTool` | `agent_device.tool_authorization`, `sys_audit_log` | `PROMPT` / `ALLOW_ALL` + SSE 事件 |
| 审批敏感工具调用 | `SessionRunner` L2 拦截 → `ToolApprovalService`；`DesktopApprovalController` | `agent_tool_approval`, `agent_tool_approval_grant` | ONCE / RUN / SESSION 授权 + 桌面来源审批 |
| 把助手嵌入其他站点 | `agent-sphere-copilot-widget` + `SessionSurfacePolicy` | `agent_session`, `agent_file_store` | IIFE + Shadow DOM + SSE + `X-Client-Surface` |
| 浏览器控制 | Chrome 扩展 + `/api/v1/browser/screenshot` + `/api/v1/chrome/callback` | `agent_file_store`, `agent_timeline`, 扩展本地状态 | MV3 offscreen 任务流 + CDP |
| 以一次性 API 调用 Agent | `CompletionsController → CompletionsService` | `agent_completions`, `agent_completions_prompt`, `agent_completions_call` | `code + subject + businessType`、Prompt 版本、无 Bearer |
| 把 Agent 打包为业务应用 | `ApplicationController`, `ApplicationManageController` | `biz_application*`, `biz_application_instance` | 场景 + 场景自管实例 + 授权/成员 |
| 运行场景或场景训练 | `ApplicationRunServiceImpl`, `ApplicationChatServiceImpl`, `ApplicationSceneTrainingServiceImpl` | `biz_application_run`, `agent_work_item`, Agent 会话 | 幂等键 + 工作项派发 + 场景会话 |
| 接入 MCP Server | `CapabilityMcpSpi`, `McpHubService` | `capability_mcp`, `capability_mcp_hub`, `capability_mcp_follow` | Streamable HTTP + Hub 范围 + 工具命名空间 |
| 把 CLI 命令封装为能力 | `CapabilityCliSpi`, `CliHubService` | `capability_cli`, `capability_cli_hub`, `capability_cli_follow` | 命令模板 + 工作目录 + 安全级别 |
| 编写并同步 Skill | `CapabilitySkillSpi`, `SkillHubService`, `SkillSyncRunner` | `capability_skill`, `capability_skill_hub`, `capability_skill_sync_run` | 步骤锚点 + Hub 同步 + 运行留痕 |
| 分享会话或文档 | `ChatShareController`, `PublicChatShareController`, `DocumentController` | `agent_chat_share`, `agent_document.share_token` | 分享 Token + 公开只读 + 白名单 |
| 管理文档 | `DocumentController → DocumentService` | `agent_document`, `agent_document_folder`, `agent_document_comment`, `agent_file_store` | 目录、编辑、评论、版本与分享 |
| 让长会话不超上下文 | `CompactionService`, `CompactionTracker` | `agent_compact_record`, `agent_memory` | Token 估算 + 摘要压缩 + 历史重建 |
| 清理过期会话 | `SessionCleanupTask`, `SessionCleanupController` | `agent_session_cleanup_run` + 硬删除 + 文件桶 | Redisson 锁 + dry run + 异步轮询 |
| 查看模型调用与用量 | `LlmInteractionController`, `RunActivityController` | `agent_llm_interaction_record` | 原始请求/响应留存 + Token 聚合 |
| 跟踪项目上下文 | `ProjectController`, `ProjectAssistantController` | `pm_project`, `pm_requirement`, `pm_project_context_event`, `pm_project_assistant_session` | 上下文事件 + 助手会话 |
| 管理 IM 协作 | IM 控制器与服务 | `im_conversation`, `im_participant`, `im_message`, `im_read_cursor`, `im_notification` | SSE 流 + 读游标 + 会话输入 |
| 初始化租户与模板 | `TenantController`、admin 控制器、`TenantResourceProvisioner` | `sys_tenant`, `sys_user_tenant`, `agent_system_config` | `tenant.resource-template` + 范围化角色/权限 |

---

## 6. 快速开始

前置条件：JDK 21、Maven 3.9+、Node.js >= 20（桌面端需 Node.js 22+）、PostgreSQL 与 Redis。后端默认数据库 `buukle_agent_2026061101`、用户 `buukle`、密码 `buukle123`、地址 `127.0.0.1:5432`；可用 `DB_HOST`、`DB_PORT`、`DB_USERNAME`、`DB_PASSWORD`、`REDIS_HOST`、`REDIS_PORT` 覆盖。

```bash
# 后端（:8080；启动时由 Flyway 执行基线迁移与 V2-V4）
cd agent-sphere
mvn install -DskipTests
mvn -pl agent-sphere-bootstrap spring-boot:run -am
```

```bash
# 当前 Web 控制台（:8002）
cd agent-sphere-ui-next
npm install
# 指定本地后端；否则开发代理默认指向已部署 API
API_PROXY_TARGET=http://127.0.0.1:8080 npm run dev

# 嵌入 Widget（:5173；/api 代理到 http://localhost:8080）
cd ../agent-sphere-copilot-widget
npm install
npm run dev

# 桌面端（Node.js 22+；同时启动 UI Next 开发服务与 Electron）
cd ../agent-sphere-desktop
npm install
npm run dev
```

- **旧版控制台**：`agent-sphere-ui` 仍保留在仓库中并可使用自己的开发端口；部署工作流以 `agent-sphere-ui-next` 作为生产前端。
- **Chrome 扩展**：没有构建步骤。打开 `chrome://extensions`，启用开发者模式，加载未打包的 `agent-sphere-chrome-extension/`；部署工作流负责打包 zip。
- **控制台路由**：`/chat`、`/chat-lite`、`/instances`、`/documents`、`/tasks`、`/apps`（及 `/workspace` 别名）、`/collab`、`/tenant-admin`、`/platform-admin`、`/account/devices`；公开分享 `/s/:shareToken`。
- **本地中间件**：`agent-sphere/agent-docker-middleware/docker-compose.yml` 提供 PostgreSQL、Redis 与 pgAdmin；卷路径为本机绝对路径，需按系统修改。
- **后端测试不需要 DB/Redis**：

```bash
cd agent-sphere
mvn test
```

---

## 7. 仓库地图

```text
agent-sphere/                  后端（Java 21/Maven；唯一可运行 bootstrap + 各业务模块）
agent-sphere-ui-next/          当前 Web 控制台（React 19/Umi Max/Ant Design 6）
agent-sphere-ui/               旧版 Web 控制台（保留作参考）
agent-sphere-copilot-widget/   嵌入对话 Widget（Vite IIFE + Shadow DOM）
agent-sphere-chrome-extension/ Chrome MV3 浏览器控制扩展
agent-sphere-desktop/          Electron 桌面端（打包 UI Next + 本地运行时）
agent-sphere-readme/           README 截图、架构图、图标与联系二维码
k8s/                           k3s 清单（命名空间、中间件、应用、Ingress、日志）
.github/workflows/             CI、k3s 部署 + 扩展发布、桌面端打包
.local-workflow/               本地部署/镜像脚本与被忽略的凭据/缓存
examples/                      集成示例（parallel-search MCP 配置）
```

项目规则：

- `AGENTS.md`
- `agent-sphere/AGENTS.md`
- `agent-sphere-ui-next/AGENTS.md`
- `agent-sphere-ui/AGENTS.md`
- `agent-sphere-copilot-widget/AGENTS.md`
- `agent-sphere-chrome-extension/AGENTS.md`
- `agent-sphere-desktop/README.md`（桌面端配置/构建/运行时说明）

不要在根目录增加统一构建、lockfile 或跨项目依赖；各项目独立构建。

---

## 8. 开发与验证

| 项目 | 验证方式 |
|---|---|
| 后端 | `mvn test`（JUnit 5 + Mockito + MockMvc standalone，无需 DB/Redis；push/PR 由 CI 执行） |
| UI Next | `npm run biome` → `npm run lint` → `npm test` → `npm run build`；桌面渲染包用 `npm run build:desktop` |
| 旧版 UI | `npm run biome` → `npm run lint` → `npm test` |
| Widget | `npm run typecheck` → `npm test` → `npm run build`（Vitest） |
| 扩展 | 根级脚本 `vm.Script` 语法检查 + 手工 smoke test；无测试脚本 |
| 桌面端 | `npm run typecheck` → `npm run build` → `npm run package:win` / `package:mac` / `package:linux`（Node.js 22+） |

修改任一项目前，先读对应的 `AGENTS.md`。其中包含魔法值、枚举、方法行数、分层、测试与运行时不变量的强制规则。部署工作流不会替代本地 UI/Widget 校验；推送前保持上述检查通过。

---

## 许可证

见 [LICENSE](LICENSE)。

---

## 联系方式

<img src="agent-sphere-readme/contact-wechat.jpg" alt="微信二维码" width="240" />

微信扫码添加好友。

- 邮箱：[18001268330@163.com](mailto:18001268330@163.com)
- 邮箱：[zhangleielvin@gmail.com](mailto:zhangleielvin@gmail.com)
