# AgentSphere

**English** | [Chinese](README.zh-CN.md)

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

> 4A = **Business Architecture / Application Architecture / Technology Architecture / Data Architecture**

## Contents

- [0. One-Line Positioning](#0-one-line-positioning)
- [Product Overview](#product-overview)
- [1. Business Architecture](#1-business-architecture)
- [2. Application Architecture](#2-application-architecture)
- [3. Technology Architecture](#3-technology-architecture)
- [4. Data Architecture](#4-data-architecture)
- [5. 4A Traceability Matrix](#5-4a-traceability-matrix)
- [6. Quick Start](#6-quick-start)
- [7. Repository Map](#7-repository-map)
- [8. Development & Verification](#8-development--verification)

---

## 0. One-Line Positioning

> Package LLM + tools + browser + memory + model routing into a configurable **Agent instance**, and expose it through chat, business applications and scenes, collaboration, task/completion APIs, an embedded widget, browser extension and local device tools.

AgentSphere is a multi-tenant **agent hosting, application packaging and collaboration platform**, not a single agent. Instances are the configuration unit, capabilities are the supply unit, models are the routing unit, applications package scenes around scene-owned instances, and Super Agents route and execute work across digital avatars, IM and external channels. All of these share one runtime, one tenant/role model and one persistence layer.

---

## Product Overview

Live captures from the deployed system. Each screen is shown in both languages; this file uses the `-en` captures and [README.zh-CN.md](README.zh-CN.md) uses the matching `-zh` captures.

The sign-in page at `/user/login` supports password login, configured OIDC providers, account registration and language switching.

![Sign in](agent-sphere-readme/snapshot/07-login-en.png)

### Agents

The agent workspace is the primary configuration and conversation surface. `/chat` and `/chat-lite` provide multi-session conversations with streaming replies, timeline and loop inspection, inline tool calls, image/document previews, L2 tool approvals, context usage, feedback and share links. `/instances` manages agent instances: prompt and opening, model route, run policy, loop limit, memory, capability bindings and per-surface switches. The same workspace also hosts the task center, document center, model/capability/Hub settings and local device management.

| Chat | Agent management |
|---|---|
| ![Agent chat](agent-sphere-readme/snapshot/01-chat-en.png) | ![Agent management](agent-sphere-readme/snapshot/02-instances-en.png) |

The settings center opens from the avatar menu and has four focused tabs: **Models & Routing** (personal providers, API keys and routes, plus an enterprise shared view), **My Capabilities** (MCP, Skill, CLI and Builtin definitions maintained by type), **Capability Hub** (browse, follow and install published MCP/Skill/CLI entries), and **Account & Security** (profile/avatar, preferences, tenant switching, password and session security).

| Models & Routing | My Capabilities |
|---|---|
| ![Models and routing settings](agent-sphere-readme/snapshot/08-settings-models-en.png) | ![My capabilities settings](agent-sphere-readme/snapshot/09-settings-capabilities-en.png) |
| **Capability Hub** | **Account & Security** |
| ![Capability Hub settings](agent-sphere-readme/snapshot/10-settings-hub-en.png) | ![Account and security settings](agent-sphere-readme/snapshot/11-settings-account-en.png) |

| Applications | Collaboration | Platform administration | Tenant administration |
|---|---|---|---|
| `/apps` packages agents into built-in, external or custom apps with typed scenes, scene-owned instances, members, grants, runs and project workspace. | `/collab` provides conversations, digital avatars, contacts, training/activity pages, IM messaging and project collaboration entry points. | `/platform-admin` governs enterprises, users, roles, permissions, OIDC providers, Platform Hubs, system apps, global settings, dictionaries and audit. | `/tenant-admin` manages organizations, members, roles/permissions, shared resources, identity providers, applications and audit for the current enterprise. |
| ![Applications](agent-sphere-readme/snapshot/03-apps-en.png) | ![Collaboration](agent-sphere-readme/snapshot/04-collab-en.png) | ![Platform administration](agent-sphere-readme/snapshot/05-platform-admin-en.png) | ![Tenant administration](agent-sphere-readme/snapshot/06-tenant-admin-en.png) |

---

## 1. Business Architecture

### 1.1 Positioning

| Dimension | Content |
|---|---|
| Served parties | Platform admins / tenant admins / operators and developers / application owners and members / end users / collaboration users / external business systems / IM and channel users / desktop users |
| Core value | Let teams configure an agent once and deliver it through chat, application scenes, collaboration, tasks and completions without writing orchestration code: it calls MCP/Skill/CLI/builtin/local tools, drives a real browser and returns structured results |
| Delivery shapes | Conversational (console / widget) · Application scenes (chat / QA / page / periodic / action; workbench / micro-app / iframe / new-tab entries) · Task-based (submit + callback, plus periodic task automation) · Capability-based (one-shot completions) · Digital employee and collaboration (`/collab`, Super Agent, IM) · Desktop (local tools and browser) |
| Differentiation | Instance-level configuration, scene-owned application instances, real browser operation, MCP/Skill/CLI Hubs, multi-provider failover, Super Agent routing, tenant/organization governance, document/task centers and local device tools |

#### Product surfaces

| Entry | Surface | Main capabilities |
|---|---|---|
| `/chat`, `/chat-lite`, `/instances` | Agent workspace | Configure agent instances; multi-session chat; timeline, loop and context inspection; L2 approvals; documents and tasks |
| `/apps`, `/workspace` | Application center | Discover and manage built-in/external/custom apps, scenes, members, scene chat/training and runs; project workspace |
| `/collab` | Collaboration | Conversations, digital avatars, contacts, training/activity views, IM messaging and project assistant entry points |
| `/tasks`, `/documents` | Task and document centers | One-off tasks and artifacts, periodic task automations, document folders/editing/comments and share links |
| `/tenant-admin` | Tenant administration | Organizations, members, roles and permissions, shared resources, identity providers, applications and audit |
| `/platform-admin` | Platform administration | Enterprises, users, roles, permissions, identity providers, Platform Hubs, system apps, global settings/resource template, dictionaries and audit |
| `/account/devices` + AgentSphere Desktop | Devices and local tools | Device pairing/tokens, heartbeat and task stream, local tool authorization, browser data and screenshots |
| Embedded widget / Chrome extension / external APIs | Other clients | Shadow-DOM chat widget, MV3 browser control, one-shot completions and phased tasks |

- Every console route is authenticated; visible menus follow permissions while the server enforces `@RequirePermission`, tenant/org scope and session surface policy.
- `/workspace` is kept as an alias of the application center.
- Public share routes (`/s/:shareToken`, shared document preview) and external capability APIs under `/api/v1/api/*` are explicit whitelisted paths.

### 1.2 Actors and Roles

| Role | Primary entry | Focus |
|---|---|---|
| Platform admin | `/platform-admin` | Enterprises, platform users, roles, permissions, identity providers, Platform Hubs, system apps, global settings, dictionaries, audit |
| Tenant / enterprise admin | `/tenant-admin` | Organization tree, members, roles and permissions, shared resources, identity providers, applications, audit |
| Operator / developer | Agent workspace and settings | Configure instances, bind capabilities, manage MCP/Skill/CLI resources, tune providers/routes and tasks/documents |
| Application owner / admin / member | `/apps` | Maintain applications, scenes, scene-owned instances, members, grants and runs; access is checked fail-closed |
| End user | `/chat`, `/chat-lite`, widget, scene chat | Ask, answer clarifications, approve sensitive tools, follow execution, share sessions/documents |
| Collaboration user | `/collab`, project workspace | Group/agent conversations, digital avatar training/activity, contacts, requirements and project assistant |
| External business system | `/api/v1/api/tasks`, `/api/v1/api/completions` | Submit phased tasks, fetch artifacts, run one-shot completions with `code + subject + businessType` |
| IM / channel user | IM, webhook, embedded channel | Send messages to a Super Agent; receive routed replies through the outbox |
| Desktop user | AgentSphere Desktop | Run local tools and the desktop browser, approve or trust a device, use local runtime drivers |
| Browser operator | Chrome extension | Let the agent control real pages through CDP; screenshots, callbacks and task stream |
| Trusted internal service | `/api/v1/auth/introspect` | Validate opaque tokens with service token + timestamp + HMAC for cross-system auth |

### 1.3 Business Capability Map

![Business capability map](agent-sphere-readme/diagrams/en/01-business-capability-map.png)

### 1.4 Core Business Flows

#### Conversational path (human in the loop)

![Conversational path](agent-sphere-readme/diagrams/en/02-conversational-path.png)

The request thread only creates a run and returns `{runId}`; execution happens on a virtual thread. `wait` and clarification suspend the run instead of holding a thread, while L2 approvals use a separate approval/grant flow. Every turn is persisted to `agent_timeline`, and SSE clients reconnect with `afterSeq`.

#### Task path (system to system, three phases)

![Task path sequence](agent-sphere-readme/diagrams/en/03-task-path-sequence.png)

External callers submit a task through `/api/v1/api/tasks` with `code + subject + businessType`. The task runs three phases — execute, structured extract, and refine on schema validation failure — and returns the result via `callbackUrl` or polling. The task center also displays one-off tasks/artifacts and exposes periodic task automations with cron, timezone, misfire and blocking policies.

#### Capability path (supply → consumption)

![Capability path](agent-sphere-readme/diagrams/en/04-capability-path.png)

Capabilities come from MCP servers, Skills, CLI commands, builtin tools (Java SPI) and desktop local tools. MCP/Skill/CLI resources can be published to two-level Hubs (`PLATFORM` / `ENTERPRISE`) for discovery, follow and install; installing creates a local copy with origin/version metadata. `ContextPreparer` aggregates tool schemas, `ToolExecutor` dispatches calls, and L2/device approvals gate sensitive execution.

#### Super Agent path (digital employee)

![Super Agent path sequence](agent-sphere-readme/diagrams/en/05-super-agent-path.png)

A Super Agent is a digital employee composed of a **Router instance + Worker instance + channel bindings** and optional project/entity bindings. Inbound events become threads/work items; the Group Router decides relevance, the Agent Router creates work items, Worker runs produce reports, and outbound messages are delivered back to the originating channel. A watchdog and retention tasks keep the pipeline bounded.

#### IM collaboration path

![IM collaboration path](agent-sphere-readme/diagrams/en/06-im-collaboration-path.png)

IM is a channel for human-to-human and human-to-agent collaboration. Conversations, participants, messages, attachments, notifications and read cursors are independent from Agent timelines; a message can trigger an Agent run, and the reply is written back as an IM message. Session inputs, clarifications and SSE updates connect IM interactions with the runtime without sharing timeline tables.

### 1.5 Business Rules

| Rule | Why |
|---|---|
| Sessions are gated per entry point: `allow_console_session` / `allow_widget_session` (widget default false); `INTERNAL` is always allowed | Console and widget share one API; only `X-Client-Surface` plus `SessionSurfacePolicy` distinguishes them. Forcing widget calls to carry the header prevents silently using the console allowance |
| Skill body must follow `# H1 + ## stepN + ### stepN.M` | Step numbers anchor todo-to-skill lookup; broken format breaks per-step retrieval |
| MCP/Skill/CLI Hubs are two-level (`PLATFORM` / `ENTERPRISE`); publishing, follow, install and takedown are scope-checked (MCP/Skill expose takedown; CLI Hub is browse/follow/install only) | Platform entries are visible to enterprises; enterprise entries stay inside the enterprise. Installed copies keep origin/version and skill sync records every scan |
| Task timeout = `max(caller value, server floor)`; server floor is 3 hours and polling fallback defaults to 1 hour | Production tasks need long execution windows; a client cannot lower the safety floor |
| `finish` is the only legal close-out for agentic runs and is not exposed to pure-chat instances | Otherwise a few sentences can fake delivery and fail silently. `finish_reason` is preserved and length/content-filter without tools is treated as failure |
| Loop budget is persisted on the run (`loop_count` / `loop_limit`) and `PINNED` has highest priority; “no more tools” guidance is injected only near the final turn | Re-entry, approval and retry paths must not reset the budget; banning tools early truncates work |
| A Super Agent owns one Router instance and one Worker instance plus channel bindings | The Router judges relevance and ownership; the Worker executes. Keeping the roles separate prevents one prompt from doing both |
| Inbound channel events are persisted before routing; deliveries and outbound messages are idempotent; work items are claimed with CAS; only the worker report writes terminal state | Webhook retries and scheduler retries must not duplicate work or overwrite a finished result |
| Outbound replies use persist-then-send with retry and an idempotency key | Channel delivery can fail; the outbox is the source of truth |
| Application scene bindings mark instances as `usage_kind=SCENE` with `managed_application_id` / `managed_scene_id`; ordinary assistants stay `ASSISTANT` | Scene instances are managed by the application lifecycle and must not be mixed with personal agents |
| Scene configuration is validated by scene type; scene runs use an idempotency key and dispatch through the work-item pipeline (`requestSource=APPLICATION_RUN`) | Applications reuse the Agent runtime instead of maintaining a parallel executor, while retries stay safe |
| Application access fails closed: personal apps are readable by owner/members and manageable by owner/ADMIN; enterprise/organization/platform apps require matching scoped admins; unknown scopes are rejected | `owner_scope` + member role + tenant/org context are the only authority |
| Tenant scope is resolved from `sys_user_tenant` with visibility `SELF_ONLY` / `TENANT` / `TENANT_SUBTREE`; empty or failed resolution is fail-closed | `DataPermissionInterceptor` scopes rows by tenant and, for owner tables, `created_by`; scoped admins bypass the `SELF_ONLY` restriction |
| Local tools have two approval layers: server-side L2 and the desktop executor; `ALLOW_ALL` covers both for that device | A trusted device should not ask twice, but trust must be scoped and auditable |
| Device authorization never overrides tool enablement, command/app allowlist, workspace, timeout, rate or concurrency limits | Device trust removes prompts, not execution guardrails |

### 1.6 Scope Boundaries (Non-Goals)

- **Not a general workflow orchestrator**: orchestration lives inside an agent’s ReAct loop; applications provide typed scenes and periodic/action triggers, not a visual DAG designer.
- **No model training / fine-tuning**: inference-side routing and adaptation only.
- **No SaaS billing/quota**: tenants, organizations and visibility scopes exist, but no billing or quota module is shipped.
- **No server-side browser farm**: browser automation is executed by the Chrome extension or AgentSphere Desktop on the user’s machine.

---

## 2. Application Architecture

### 2.1 Application Landscape

![Application landscape](agent-sphere-readme/diagrams/en/07-application-landscape.png)

### 2.2 Backend Modules and Dependencies

The backend is a Maven reactor with 19 top-level modules; `agent-sphere-bootstrap` is the only runnable module and owns Flyway migrations and `application.yml`.

| Group | Modules |
|---|---|
| Platform foundation | `common` (contexts, events, errors, runtime properties), `util` (JSON/schema helpers), `infrastructure` (MyBatis-Plus, Redis, web config, interceptors, cache, file config), `bootstrap` |
| Runtime | `runtime-kernel` (run coordinator, SessionRunner, compaction, LLM invocation), `runtime-orchestration` (chat runtime, SSE relay/cache, background jobs, project assistant hooks) |
| Capability supply | `capability` with `mcp`, `skill`, `cli`, `builtin` (each split by layer; builtin tools are separate SPI modules), plus their Hub services |
| Business domains | `instance`, `model`, `admin`, `sso`, `completions`, `tasks`, `channel-spi`, `im`, `superagent`, `device`, `application`, `project`, `resource-template` |
| Shared contracts | `channel-spi` (channel adapter contract) and `*-spi` modules inside each domain; `resource-template` is currently a placeholder module, while enterprise default resource provisioning is implemented in `admin` (`TenantResourceProvisioner`) |

Business domains use the same layered split:

```text
-domain → -exception → -dtvo → -spi → -repository → -service → -controller
```

![Backend module dependencies](agent-sphere-readme/diagrams/en/08-backend-modules.png)

Dependency discipline:

- `controller → service → repository → spi → domain`; controllers depend on `*-spi`, never implementations.
- `runtime-kernel` does not depend on `runtime-orchestration` or `infrastructure`; `runtime-orchestration` depends on kernel, infrastructure and domain SPIs. Use Spring local events and `RedisEventBus` for cross-layer/cross-replica side effects.
- `infrastructure` depends on `instance` and `model` SPI/repository/service plus `admin-spi`; instance and runtime-kernel must not depend back on infrastructure.
- Cross-domain integration goes through `*-spi`. Capability providers implement `CapabilityMcpSpi`, `CapabilitySkillSpi`, `CapabilityCliSpi` and builtin SPI contracts.

### 2.3 Call Graphs

#### Static component relationships

![Static component relationships](agent-sphere-readme/diagrams/en/09-static-component-relationships.png)

#### One `chat` call sequence

![chat call sequence](agent-sphere-readme/diagrams/en/10-chat-call-sequence.png)

The request thread returns `202 {runId}` after persisting the run; a virtual thread runs the ReAct loop. Tool approvals, local device tools, compaction and SSE events are handled inside the loop and persisted to timeline/tool records.

#### Super Agent digital-employee sequence

![Super Agent digital-employee sequence](agent-sphere-readme/diagrams/en/11-super-agent-sequence.png)

#### IM message sequence

![IM message sequence](agent-sphere-readme/diagrams/en/12-im-message-sequence.png)

### 2.4 Integration Matrix

| Direction | Counterparty | Protocol / credentials |
|---|---|---|
| Inbound | Web console (UI Next), workspace and collaboration | REST + SSE (`/stream`), Bearer token |
| Inbound | Embedded widget | REST + SSE, Bearer token in `sessionStorage`; every request carries `X-Client-Surface: widget` |
| Inbound | Chrome extension | `/api/v1/runtime/user/task/stream` task SSE + `/api/v1/chrome/callback`; browser screenshots POST to `/api/v1/browser/screenshot` |
| Inbound | AgentSphere Desktop | `/api/v1/device-api/*` + `/api/v1/devices/me/*`, device token, heartbeat and SSE task stream |
| Inbound | External business systems | `/api/v1/api/tasks` and `/api/v1/api/completions` with `code + subject + businessType`, no Bearer token |
| Inbound | Trusted internal services | `/api/v1/auth/introspect`, Bearer token + `X-AS-Service-Token` + timestamp + HMAC signature |
| Inbound | IM / webhook channels | Normalized events through `EventIngestPort`; channel bindings |
| Outbound | Channel adapter | IM / webhook replies from the outbound outbox |
| Outbound | LLM providers | OpenAI-compatible streaming + provider strategy by company |
| Outbound | MCP server | Model Context Protocol (Streamable HTTP) |
| Outbound | OIDC identity provider | Authorization code + PKCE + nonce + JWKS |
| Outbound | Business callback | `callbackUrl` POST |
| In-product | External applications | Qiankun micro-app (`MICRO`), `IFRAME` or `NEW_TAB` opened from app `entryUrl`; the shell only embeds it, while the app keeps its own API/CORS setup |

### 2.5 Progressive Tool and Skill Loading

#### Progressive tool loading

All capabilities exposed to the model are normalized as tools: MCP tools, CLI commands, builtin tools and desktop local tools share one `RuntimeTool` / `ToolDescriptor` model. Source differences remain only in the internal execution adapter; `group` is an optional display namespace and does not participate in permissions or loading policy.

At the start of each run, `ContextPreparer.prepare()` resolves the instance's capability bindings, appends system tools, applies read-only/role filtering and builds `RuntimeToolCatalog`:

```text
Instance capability bindings
  -> resolve MCP / MCP Hub / CLI / builtin / local tools + system tools
  -> read-only filter -> role policy
  -> RuntimeToolCatalog (toolId, name, description, group, tags, schema tokens)
  -> eager or deferred loading
```

Loading is threshold-driven with no enable switch or mode flag:

| Setting | Default | Meaning |
|---|---|---|
| `buukle.agent.tool-loading.eager-tool-limit` | `10` | Maximum tool count for eager loading |
| `buukle.agent.tool-loading.eager-schema-token-budget` | `8000` | Maximum estimated schema-token sum for eager loading |
| `max-loaded-tools` | `20` | Maximum dynamically loaded tools in one session |
| `max-loaded-schema-token-budget` | `12000` | Maximum schema-token budget for dynamically loaded tools |
| `search-page-size` / `search-max-page-size` | `10` / `20` | Tool search pagination |
| `load-batch-max` | `10` | Tools per `load` call |
| `state-ttl-hours` | `24` | Persisted loaded-tool TTL |

- **Eager**: when catalog size ≤ `eager-tool-limit` and total schema tokens ≤ `eager-schema-token-budget`, all tools are sent to the model and `tool_lib` is not injected.
- **Deferred**: otherwise `ContextPreparer` injects `tool_lib` (`builtin_28`) and only activates `systemRequired` tools (`finish`, `ask_clarification`, `wait`, `todowrite`, `progress`, `read_tool_result`, `skill_library`, `skill_manage`, `delegate`, `tool_lib`), configured `hotTools` (by id/name/tag globally or per instance), and valid session-persisted loaded tools. Everything else is discoverable only through `tool_lib`.
- Raising the thresholds restores eager loading without any feature flag.

`tool_lib` protocol:

| Action | Behavior |
|---|---|
| `groups` | List groups with tool/loaded counts |
| `list` | Browse the catalog with pagination |
| `search` | Keyword search over name/display name/description/group/tags; returns compact summaries only |
| `load` | Activate selected `toolIds`; full schemas are available from the next turn |
| `loaded` | List currently loaded dynamic tools |
| `unload` | Release tools that are no longer needed to keep context small |

Loading only changes what schema is in context; it never bypasses permission, role, read-only or L2 approval checks. The catalog is built after those filters, so a tool rejected by them cannot be loaded. `tool_lib` prompts the model to query only when needed, load only task-relevant tools and unload unused tools promptly.

Loaded state is persisted per session in `agent_session_tool_load` (Flyway `V6`) with tenant scoping and TTL. After `load`/`unload`, `ToolLibraryRuntime` persists through `SessionToolStateSpi` and writes the updated `KernelContext` back through `RunContextStore` (Redis), so the next loop iteration sees the new tool definitions. New runs, approval/retry resumes and restarts restore the same state. `ContextPreparer` validates restored entries again against the current catalog, permissions and budgets. Timeout cleanup removes expired rows; `SessionCleanupTask` cascades deletion with the session.

#### Progressive skill loading

Skills are not injected as full documents. `skill_library` (`builtin_8`) exposes a progressive read protocol:

| Action | Behavior |
|---|---|
| `list` / `count` | Bound skills summary and total; `list` supports keyword filtering and pagination |
| `search` / `search_by_title` | Find skills by title/name keyword |
| `get` (no section) | Return the outline only: `# skill name`, `## stepN ...`, `### stepN.M ...` |
| `get(sectionHeading=stepN)` | Return only that step section |
| `get(startLine/endLine)` | Return only the requested line range |

The intended workflow is: discover a skill with `skill_library` -> inspect its outline -> record `skillId` and `stepId` in the task list -> before executing each step, call `skill_library(action=get, skillId=..., sectionHeading=stepId)` to load just that section. Skill authoring/update uses `skill_manage` (`builtin_9`), keeping reads and writes separate. This keeps large skill bodies out of context until a step actually needs them.

---

## 3. Technology Architecture

### 3.1 Technology Stack

| Layer | Choice |
|---|---|
| Language / runtime | Java 21, Spring Boot 3.4.3, virtual threads enabled, Jackson timezone `Asia/Shanghai` |
| Persistence | PostgreSQL (k3s `16-alpine`; local compose file uses `14.23-trixie`), MyBatis-Plus 3.5.9, Flyway 10.22.0; current baseline has 109 tables in `V1__init.sql` plus V2–V4 |
| Coordination | Redis 7 + Redisson 3.40.2; Redis pub/sub event bus, locks, SSE cache and cache service; access through Redisson/CacheService, not Spring Data Redis |
| Resilience / cache | Resilience4j 2.3.0, Caffeine 3.2.0 |
| Tools / schema | MCP Streamable HTTP client, victools 4.38.0, swagger-core 2.2.28, Hutool 5.8.34 |
| Auth | Bearer opaque tokens, RBAC permissions, OIDC SSO, Nimbus JOSE+JWT |
| Runtime shapes | Virtual-thread runs, persisted suspension, Redisson owner lease, Redis SSE replay + `agent_timeline.afterSeq`, background jobs |
| Super Agent / channels | Channel SPI adapters, Group/Agent Router, Worker, Outbound and Watchdog schedulers, retention tasks |
| Frontend | `agent-sphere-ui-next`: React 19.2.5, UmiJS Max 4.6.51, Ant Design 6.4.3, TanStack Query 5, TypeScript, Biome, Jest; legacy `agent-sphere-ui` retained in repo |
| Widget | Vite 6 library mode, IIFE (`agent-sphere-widget.js` + `agent-sphere-auth.js`), Shadow DOM |
| Extension | Manifest V3, native ESM, offscreen task stream, `chrome.debugger` only in `cdp-client.js` |
| Desktop | Electron 45.3.0, Node 22+, bundles the UI Next desktop build, local runtime drivers (opencode / Codex), device token encrypted with Electron `safeStorage` |
| Deployment | k3s, Traefik Ingress, cert-manager, Aliyun ACR, Fleet GitOps, Alloy → Loki → Grafana logging |

### 3.2 Deployment Topology

![Deployment topology](agent-sphere-readme/diagrams/en/13-deployment-topology.png)

Key points:

- Two backend replicas with no session affinity: session/run ownership and leases live in Redis; state and timeline live in PostgreSQL.
- SSE reconnects replay recent events from Redis (`SseEventCache`, up to 300 events with sliding TTL) and recover older history from `agent_timeline` via `afterSeq`.
- One frontend replica serves UI Next static assets; one widget replica serves the embeddable bundle on its own Ingress host. Both call the backend through `/api`.
- PostgreSQL is a single StatefulSet with a 20Gi `local-path` PVC; Redis is a single Deployment. Neither has HA, and `local-path` storage is node-bound.
- Deployed images come from ACR and use immutable `sha-*` tags rewritten by the deploy workflow.
- The `logging` namespace runs Alloy as a DaemonSet scraping `agent-sphere` pod logs into Loki (PVC-backed), queried by Grafana.

### 3.3 Key Mechanisms

| Mechanism | Implementation | Problem solved |
|---|---|---|
| Async run | Request thread creates a run and returns `{runId}`; execution on a virtual thread | Long tasks never pin Tomcat threads |
| Single writer | A run is executed by one owning replica; owner lease is renewed every 60s and stored in Redis | No distributed state machine for normal execution |
| Suspend / resume | Pending clarification/wait record + in-memory wake + cron/reconciler fallback + CAS claim; approval/retry resume paths; distinct `WAITING` and `AWAITING_USER` states | No thread held; survives restart; resumes once |
| Multi-replica coordination | Redisson locks for cleanup, skill/CLI sync, pending waits, routers and retention; Redis pub/sub topics under `runtime.*` | Jobs do not run twice; replicas can wake each other |
| Tenant / org context | `TenantScopeHolder` with `SELF_ONLY` / `TENANT` / `TENANT_SUBTREE`; `AuthInterceptor`; `DataPermissionInterceptor` rewrites SELECT SQL; empty scope becomes `1=0` | Fail-closed tenant/owner isolation, including background entries |
| Event decoupling | Spring local events + `RedisEventBus` for runtime events, AGUI updates and background-job notifications | Breaks kernel → orchestration cycles and supports cross-replica delivery |
| Model fault tolerance | ProviderStrategy selected by `company` + route fallback + graded retry/backoff | Provider hiccups do not fail the batch |
| Streaming consistency | SSE deltas + persisted timeline + `afterSeq` + Redis event cache + frontend dedupe by `seq` | Reconnect and multi-device consistency |
| Context watermark | History loader + tiered compaction + tool-result compression + actual `prompt_tokens` calibration + context composition view | Prevents context blow-up and keeps usage observable |
| Progressive tool / skill context | Unified catalog + threshold eager/deferred loading + `tool_lib` (`builtin_28`) load/unload + session-persisted state + `skill_library` outline/section/line-range reads | Large tool catalogs and long skills do not flood model context; loading never bypasses permissions or approvals |
| Input queue and background jobs | `agent_input_message` queue for active-run guidance; `agent_background_job` with heartbeat, promotion/cancel/settle and notifications | Follow-up input and detached tool jobs do not block the loop |
| Channel event pipeline | Persist thread/event/delivery first; Group Router + Agent Router + Worker scheduler; watchdog | Webhook retries are idempotent; routing and execution scale separately |
| Outbound outbox | Persist-then-send, retry with backoff, idempotency key | Channel failures do not lose replies |
| IM streaming | Dedicated IM SSE stream, notifications, attachments, session inputs and per-conversation read cursors | Message delivery is independent from Agent timelines |
| Application scenes | Scene type validation; scene-owned instances (`usage_kind=SCENE`) bound via `biz_application_instance`; scene chat/training; run -> work item -> worker with idempotency key; periodic scheduler and reconciler | Applications reuse the agent runtime without a parallel executor |
| Task automation | Cron/timezone validation, next-fire CAS, misfire/block policies, log table and run listener | Recurring tasks run reliably without an external scheduler |
| Device tool dispatch | Device token + device/connection heartbeats + SSE task stream + lease/CAS completion | Local tools run on the user's machine; the server never dials the device |
| Device authorization | `PROMPT` / `ALLOW_ALL` on `agent_device`, pushed over SSE to runtime security level and desktop executor | No per-call prompts on a trusted device, still auditable |

### 3.4 Key Technical Decisions

| Problem | Decision | Cost |
|---|---|---|
| Tools must return quickly, but waits take minutes | `wait` suspends instead of sleeping | Two wake paths + a state machine |
| “No tool called” is ambiguous | Three-branch criterion + `finish` + `finish_reason` | Model must learn `finish` |
| Turn budget drifts across re-entry points | Persist `loop_count` and `loop_limit`; `PINNED` wins | Extra columns and idempotent writes |
| Context blow-up | Tiered compaction + history rebuild + token calibration | Compaction costs tokens |
| Logical vs hard delete | Session cleanup is the sanctioned hard delete in FK order; other retention tasks apply their own logical-delete policy | Delete order is hard-coded and hard delete needs `VACUUM FULL` to reclaim disk |
| Two replicas, no affinity | Persist state in PostgreSQL; coordinate via Redis locks/leases/pub-sub; SSE catch-up | Redis becomes a runtime dependency; slightly less real-time |
| Provider parameter differences | Strategy by `company`, no model-name guessing | One strategy per vendor |
| Digital employee needs routing + execution | One Router instance + one Worker instance per Super Agent | Two prompts and two runtimes to maintain |
| Channel events can retry | Persist-before-route + delivery idempotency + CAS work-item claim | More scheduler tables and states |
| IM and Agent history differ | Separate IM tables and Agent timeline; link by ids | Two retention models |
| Local tools must execute on the user's machine | Desktop pulls tasks over an authenticated device stream; the server never opens a port | Device must stay online; lease/retry bookkeeping |
| Global device trust vs per-call approval | Device policy feeds both the runtime security level and the desktop executor | Wider blast radius; changes are audited and limits still apply |
| Applications need custom prompts/capabilities without losing agent runtime | Scene-owned instances + validated scene config + run dispatch via work item | Ownership hardening/repair paths and extra migrations (V2/V3) |
| Tenant isolation must never leak data | Tenant/org scope resolved per request; SQL interceptor fail-closed; empty scope yields no rows | Scope-aware queries and explicit admin bypass |
| Reusable capabilities need sharing without global coupling | Two-level `PLATFORM` / `ENTERPRISE` Hubs with local installed copies | Scope resolution and version sync bookkeeping |
| Files must stay transactional with business rows | `agent_file_store` stores bytes in PostgreSQL `bytea` with `biz_key` + `file_key` | DB growth managed by cleanup/retention and vacuum |

### 3.5 Observability

| Layer | Carrier | Purpose |
|---|---|---|
| Request | `TraceIdFilter` + `ControllerLogAspect` | Stitch one HTTP call together, highlight slow requests |
| User | `agent_timeline` | User-visible execution trace; SSE catch-up source |
| Model | `agent_llm_interaction_record` | Raw request/response/reasoning and token usage; `prompt_tokens IS NULL AND duration_ms < 1000` flags provider instant errors |
| Audit | `sys_audit_log` + `*_run` tables | Admin actions and background job trails |
| Metrics | Micrometer `MeterRegistry` via `AgentMetrics` | Super Agent / IM counters; no-op when no registry is present |
| Super Agent | `agent_work_item`, `agent_outbound_message`, `agent_watchdog_run`, `agent_router_fork` | Routing, dispatch, fork/merge and delivery visibility |
| IM | `im_message`, `im_read_cursor`, `im_notification` | Conversation delivery, read state and notifications |
| Device | `agent_device`, `agent_device_connection`, `agent_device_task`, `agent_device_tool_run` | Presence, dispatch and local tool execution |
| Infrastructure | `k8s/09-logging.yaml` (Alloy + Loki + Grafana) | Pod log collection, storage and dashboards |

Log levels: `com.buukle` DEBUG; repository packages (`instance`, `model`, `tasks`, `completions`, `sso`, `admin`, `project`, `application`, `superagent`, `im`, `infrastructure.persistence`), `com.buukle.agent.capability` and selected scheduler mappers at WARN/INFO.

### 3.6 Delivery Pipeline

![Delivery pipeline](agent-sphere-readme/diagrams/en/14-delivery-pipeline.png)

- **CI** (`.github/workflows/ci.yml`): on push to `main` and pull requests, runs backend `mvn -B test` only. UI Next, widget, extension and desktop checks are not in CI.
- **Deploy** (`.github/workflows/deploy.yml`): triggered by `v*` tags or manual dispatch. It verifies the commit is reachable from `main`, runs backend tests, builds and pushes backend, UI Next frontend and widget images to ACR, rewrites the three `k8s/` image tags, commits to `main` to trigger Fleet, then zips the extension with the numeric release version and creates/updates the GitHub Release.
- **Desktop** (`.github/workflows/desktop.yml`): triggered by `v*` tags or manual dispatch. It builds the UI Next desktop renderer and Electron main bundle, typechecks, packages Windows x64 and macOS x64/arm64 installers, and attaches them to the release.
- **Local equivalents**: `.local-workflow/deploy.sh` (`--dry-run` / `--skip-existing` / `--only` / `--tag`) and `mirror-middleware-images.sh`; they require Docker and are primarily used on macOS/Linux. Windows users should prefer GitHub Actions.

### 3.7 Technical Debt and Risks

| Item | Impact |
|---|---|
| CI covers backend tests only | UI Next Jest, widget Vitest, extension syntax/smoke and desktop typecheck rely on local runs or separate workflows |
| Single PostgreSQL instance, 20Gi `local-path` PVC; single Redis | No HA; Redis holds runtime coordination, locks and SSE cache, so a Redis outage degrades live coordination and replay; `local-path` is node-bound |
| SSE event cache uses up to 300 Redis events per session | Replay only covers recent events; older gaps fall back to `agent_timeline.afterSeq` DB queries |
| `agent_llm_interaction_record` and `agent_timeline` are large tables | Session cleanup hard-deletes data; disk shrinks only after `VACUUM FULL` |
| Flyway history was consolidated into `V1__init.sql` | Existing databases must be baselined to V1; legacy migrations V1–V238 are archived outside the repo; new migrations start from V2 |
| Extension/widget not version-locked to backend | Release ordering is manual; outdated clients can call newer APIs |
| Super Agent depends on several schedulers | Group/Agent Router, Worker, Outbound and Watchdog must all be healthy for end-to-end delivery |
| Channel delivery is at-least-once | Consumers must tolerate duplicate replies; idempotency keys reduce but do not eliminate retries |
| File bytes live in PostgreSQL (`agent_file_store.content`) | File growth increases DB size; cleanup handles known buckets (`browser-screenshot`, `chat-attachment`, `timeline-image`, `im-attachment`) but needs retention discipline |
| Desktop drivers depend on external installations | opencode service and Codex Desktop/CLI availability and protocol versions are environment-dependent |

---

## 4. Data Architecture

### 4.1 Storage Split

| Store | Holds | Why |
|---|---|---|
| PostgreSQL | 109 baseline tables, timeline, raw LLM interactions, IM messages, tasks, documents, file bytes (`agent_file_store.content bytea`) | Strong consistency, `jsonb`, row-level SQL permission |
| Redis (Redisson) | Cache, distributed locks, runtime event bus, SSE event cache, session/run owner and state, background job notifications | Shared by replicas; access must go through Redisson/CacheService |
| Browser `sessionStorage` | Widget token | Cross-site embedding does not share cookies |
| Desktop local files | Desktop settings (`settings.json`) and encrypted device token (`secrets.bin` via Electron `safeStorage`) | Keeps device credentials out of the backend and renderer |
| k8s `local-path` volumes | PostgreSQL data (20Gi), Redis, Loki logs | Lightweight single-node storage; not HA |

### 4.2 Data Domains

| Domain | Core tables |
|---|---|
| Agent configuration | `agent_instance`, `agent_instance_capability`, `agent_entity_binding` |
| Session runtime | `agent_session`, `agent_session_context`, `agent_session_input`, `agent_input_message`, `agent_run`, `agent_run_suspension`, `agent_pending_clarification`, `agent_pending_wait`, `agent_timeline`, `agent_tool_call_record`, `agent_tool_approval`, `agent_tool_approval_grant`, `agent_session_todo`, `agent_user_in_loop_record`, `agent_message_feedback`, `agent_background_job`, `agent_sub_agent_run`, `agent_sub_agent_report`, `agent_sub_agent_run_message` |
| Models & memory | `agent_model_provider`, `agent_model_route`, `agent_api_key`, `agent_llm_interaction_record`, `agent_compact_record`, `agent_memory` |
| Capability supply | `capability_mcp`, `capability_skill`, `capability_cli`, `capability_*_hub`, `capability_*_follow`, `capability_skill_sync_run` |
| Tasks & completions | `agent_task`, `agent_task_artifact`, `agent_task_automation`, `agent_task_automation_log`, `agent_completions`, `agent_completions_prompt`, `agent_completions_call` |
| Super Agent / channels | `agent_super_agent`, `agent_channel_binding`, `agent_thread`, `agent_thread_subscription`, `agent_event`, `agent_event_delivery`, `agent_work_item`, `agent_outbound_message`, `agent_router_fork`, `agent_watchdog_run` |
| Applications & scenes | `biz_application`, `biz_application_scene`, `biz_application_instance`, `biz_application_run`, `biz_application_member`, `biz_application_grant` |
| Projects | `pm_project`, `pm_project_member`, `pm_requirement`, `pm_requirement_activity`, `pm_requirement_comment`, `pm_requirement_comment_mention`, `pm_project_context_event`, `pm_project_assistant_config`, `pm_project_assistant_session`, `pm_project_analysis_batch` |
| IM / collaboration | `im_conversation`, `im_conversation_setting`, `im_message`, `im_participant`, `im_read_cursor`, `im_notification` |
| Desktop devices | `agent_device`, `agent_device_connection`, `agent_device_session`, `agent_device_tool`, `agent_device_tool_run`, `agent_device_task`, `agent_device_task_delivery`, `agent_device_browser_bookmark`, `agent_device_browser_history` |
| Platform & tenant governance | `agent_user`, `agent_user_token`, `agent_user_preference`, `sys_user_locale`, `sys_i18n_text`, `agent_sso_identity`, `agent_identity_provider`, `sys_tenant`, `sys_user_tenant`, `sys_role`, `sys_permission`, `sys_role_permission`, `sys_user_role`, `sys_audit_log`, `agent_system_config`, `system_dic`, `agent_session_cleanup_run` |
| Content & files | `agent_file_store`, `agent_document`, `agent_document_folder`, `agent_document_comment`, `agent_chat_share` |

### 4.3 ER Model

> Physical foreign keys are limited to structural edges: `agent_run.session_id → agent_session`, `agent_task_artifact.task_id → agent_task`, `agent_instance_capability.instance_id → agent_instance`, `agent_api_key` / `agent_model_route → agent_model_provider`, `agent_completions_prompt.completions_id → agent_completions`, `sys_permission.parent_id → sys_permission`, and the RBAC join tables. Other relations — applications/scenes, projects, devices, approvals, channel, IM and documents — are logical `*_id` associations enforced by application code.

![ER model](agent-sphere-readme/diagrams/en/15-er-model.png)

`capability_mcp`, `capability_skill` and `capability_cli` are polymorphically bound through `agent_instance_capability(capability_type, capability_id)` and have no foreign key. Scene bindings go through `biz_application_instance` and are mirrored onto `agent_instance.usage_kind = SCENE`.

![Device and business data model](agent-sphere-readme/diagrams/en/17-device-business-model.png)

Device, completion, application and project tables are split into a second diagram to keep the core model readable.

### 4.4 Data Flow

![Data flow](agent-sphere-readme/diagrams/en/16-data-flow.png)

Key characteristics:

1. One run writes several tables: run state, timeline display, tool details, raw LLM interactions and background-job/notification rows.
2. Timeline merges SSE deltas with page queries; frontend dedupes by `seq` (sub-agent rows use `seq < 0`). Reconnects replay recent events from Redis and catch up from `agent_timeline.afterSeq`.
3. Compaction chain: history over threshold → compact record → session summary → later runs rebuild context. Incoming user guidance is queued in `agent_input_message` and consumed at the next safe boundary.
4. Cleanup records every round, including dry runs. Session cleanup hard-deletes the session subtree in FK order and purges expired file-store buckets; other retention tasks logically delete their own domains.
5. Channel events flow through event/delivery → work item → run → outbound; IM messages use separate tables and can trigger a run through session inputs.
6. Device tasks are leased and pushed over the device SSE stream; results land in `agent_device_tool_run` and merge into the timeline; device browser history/bookmarks stay in device-scoped tables.
7. Business applications, projects and completions own their run/context tables and link to agent runs/entities by ids. Scene runs go through `biz_application_run` → `agent_work_item` → worker run; task automations write `agent_task_automation_log` and reuse the task runtime.
8. Documents and chat shares are stored in `agent_document` / `agent_chat_share`; document comments and file-store buckets are linked by ids and share tokens.

### 4.5 Data Governance

| Rule | Description |
|---|---|
| Logical delete | Most tables carry `delete_flag`; type varies between `smallint` (0/1) and `boolean`, so SQL must match the actual column type. A few structural/append tables omit it (`sys_role`, `sys_permission`, `sys_role_permission`, `sys_user_role`, `agent_sso_identity`, `agent_task_artifact`, `agent_task_automation_log`). Session cleanup is the sanctioned hard delete |
| Common columns | New business tables carry `status`, `remark`, `delete_flag`, `created_by`, `updated_by`, `created_at`, `updated_at`; audit fields are auto-filled by `AuditMetaObjectHandler` |
| Multi-tenancy | `sys_tenant` is hierarchical (`PLATFORM` / `ENTERPRISE` / `ORGANIZATION`, with `path`, `depth`, `root_enterprise_id`); `sys_user_tenant` stores membership and visibility (`SELF_ONLY` / `TENANT` / `TENANT_SUBTREE`). `DataPermissionInterceptor` rewrites SELECTs with tenant scope, plus `created_by` for owner tables; empty scope becomes `1=0`; system tasks with null scope are unfiltered |
| Migrations | 4 Flyway files now: `V1__init.sql` (consolidated baseline, 109 tables) + V2 scene-instance ownership + V3 hardening + V4 document/task indexes. `baseline-on-migrate` is enabled; applied migrations are immutable and new ones start at V2 |
| Large tables | `agent_llm_interaction_record`, `agent_timeline`, `agent_tool_call_record` and `agent_file_store` drive growth |
| Disk reclaim | Hard delete only frees space inside PostgreSQL; the filesystem shrinks after `VACUUM FULL`; file bytes increase DB size directly |
| Indexes | Cleanup relies on session time/status indexes and `agent_task(session_id)`; V4 adds document instance/session indexes and task/automation indexes |
| Event idempotency | Inbound events/deliveries dedupe by source keys; work items are claimed with CAS; cron automations advance `next_fire_at` with CAS |
| Outbox | Outbound messages persist before send; retries keep the same idempotency key |
| Retention | Session cleanup hard-deletes expired sessions and file buckets; `SuperAgentRetentionTask`, `ImRetentionTask`, `AuditLogCleanupTask`, `StaleInteractionCleanupTask` and `UserTokenCleanupTask` apply their own schedules/policies |
| Resource scope | `owner_scope` values `USER`, `ENTERPRISE`, `ORGANIZATION`, `PLATFORM` are enforced fail-closed; enterprise default resources come from `tenant.resource-template` once per enterprise |

---

## 5. 4A Traceability Matrix

| Business capability | Application landing point | Data landing point | Technical means |
|---|---|---|---|
| Configure an agent | `InstanceController → InstanceService` | `agent_instance`, `agent_instance_capability` | MyBatis-Plus + tenant/owner interceptor |
| Have one conversation | `ChatRuntimeController → ChatRuntimeService → SessionRunCoordinator / SessionRunner` | `agent_session`, `agent_run`, `agent_timeline`, `agent_tool_call_record` | Virtual threads + SSE with `afterSeq` |
| Wait for a human answer | `SessionRunner` suspends → `ChatRuntimeService.resume` | `agent_pending_clarification` | CAS claim + scheduler/reconciler wake paths |
| Wait for a period of time | `wait` tool → `WaitWakeTask` / `WaitingRunReconciler` | `agent_pending_wait` | In-memory wake + cron fallback |
| Let the agent use tools | `ContextPreparer.resolveTools → ToolExecutor → SPI` | `capability_*`, `agent_tool_call_record` | Java SPI + MCP + FiberSet |
| Let the agent see/click a page | Chrome extension → `/api/v1/chrome`; Desktop browser APIs | `agent_file_store`, `agent_timeline`, `agent_device_browser_*` | CDP + content script + screenshot callback |
| Business wants structured result | `TaskController` → execute/extract/refine | `agent_task`, `agent_task_artifact` | Async polling + JSON Schema + callback |
| Run a task periodically | `TaskAutomationController → TaskAutomationService` | `agent_task_automation`, `agent_task_automation_log` | Cron/timezone + CAS next-fire + run listener |
| Swap a model / degrade | `RouteController → ModelProviderService` | `agent_model_provider`, `agent_model_route`, `agent_api_key` | ProviderStrategy + route fallback + backoff |
| Who may use what | `@RequirePermission` + `AuthInterceptor` + `DataPermissionInterceptor` | `agent_user`, `sys_role`, `sys_permission`, `sys_user_tenant` | RBAC + tenant/owner SQL scoping |
| Single sign-on | `SsoAuthController` | `agent_identity_provider`, `agent_sso_identity` | OIDC + PKCE + nonce + JWKS |
| Validate internal service auth | `AuthIntrospectController` | opaque user tokens / claims | Service token + timestamp + HMAC |
| Post-hoc accountability | `AuditLogAspect` / `AuditLogController`, `TimelineRecorder` | `sys_audit_log`, `agent_timeline` | AOP + event funnel |
| Run a digital employee | `SuperAgentController → SuperAgentService` | `agent_super_agent` + Router/Worker instances | Router + Worker split |
| Ingest a channel message | `ChannelWebhookController → EventIngestService` | `agent_thread`, `agent_event`, `agent_event_delivery` | Idempotent ingest + channel SPI |
| Route work to a worker | `GroupRouterScheduler → AgentRouterScheduler` | `agent_work_item`, `agent_router_fork` | Relevance routing + CAS dispatch + fork merge |
| Reply to a channel / IM | `OutboundDispatchScheduler` / `ImMessageService` | `agent_outbound_message`, `im_message`, `im_notification` | Outbox + IM SSE + read cursors |
| Use the agent from a desktop app | `agent-sphere-desktop` ↔ desktop device controllers | `agent_device`, `agent_device_connection`, `agent_device_session` | Device token + heartbeat + SSE |
| Run local tools on the user's computer | `DeviceLocalToolCapability → DeviceToolExecutionServiceImpl`; desktop `LocalToolExecutor` | `agent_device_tool`, `agent_device_tool_run`, `agent_device_task`, `agent_device_task_delivery` | SSE task dispatch + artifact upload |
| Trust a device for unattended tools | `DeviceConsoleController.updateToolAuthorization`, `ContextPreparer.resolveLocalTool` | `agent_device.tool_authorization`, `sys_audit_log` | `PROMPT` / `ALLOW_ALL` + SSE event |
| Approve a sensitive tool call | `SessionRunner` L2 gate → `ToolApprovalService`; `DesktopApprovalController` | `agent_tool_approval`, `agent_tool_approval_grant` | ONCE / RUN / SESSION grants + desktop-source approval |
| Embed the assistant into another site | `agent-sphere-copilot-widget` + `SessionSurfacePolicy` | `agent_session`, `agent_file_store` | IIFE + Shadow DOM + SSE + `X-Client-Surface` |
| Browser control | Chrome extension + `/api/v1/browser/screenshot` + `/api/v1/chrome/callback` | `agent_file_store`, `agent_timeline`, extension local state | MV3 offscreen stream + CDP |
| Call an agent as a one-shot API | `CompletionsController → CompletionsService` | `agent_completions`, `agent_completions_prompt`, `agent_completions_call` | `code + subject + businessType`, prompt versions, no Bearer |
| Ship an agent as a business application | `ApplicationController`, `ApplicationManageController` | `biz_application*`, `biz_application_instance` | Scenes + scene-owned instances + grants/members |
| Run a scene or scene training | `ApplicationRunServiceImpl`, `ApplicationChatServiceImpl`, `ApplicationSceneTrainingServiceImpl` | `biz_application_run`, `agent_work_item`, agent sessions | Idempotency key + work-item dispatch + scene sessions |
| Connect an MCP server | `CapabilityMcpSpi`, `McpHubService` | `capability_mcp`, `capability_mcp_hub`, `capability_mcp_follow` | Streamable HTTP + hub scope + namespaced tools |
| Wrap a CLI command as a capability | `CapabilityCliSpi`, `CliHubService` | `capability_cli`, `capability_cli_hub`, `capability_cli_follow` | Command template + workspace + security level |
| Author and sync skills | `CapabilitySkillSpi`, `SkillHubService`, `SkillSyncRunner` | `capability_skill`, `capability_skill_hub`, `capability_skill_sync_run` | Step anchors + hub sync + recorded runs |
| Share a conversation or document | `ChatShareController`, `PublicChatShareController`, `DocumentController` | `agent_chat_share`, `agent_document.share_token` | Share token + public read + whitelist |
| Organize documents | `DocumentController → DocumentService` | `agent_document`, `agent_document_folder`, `agent_document_comment`, `agent_file_store` | Folders, editing, comments, versions and share links |
| Keep a long conversation within context | `CompactionService`, `CompactionTracker` | `agent_compact_record`, `agent_memory` | Token estimate + summary + history rebuild |
| Clean up expired sessions | `SessionCleanupTask`, `SessionCleanupController` | `agent_session_cleanup_run` + hard deletes + file buckets | Redisson lock + dry run + async polling |
| Inspect model calls and token usage | `LlmInteractionController`, `RunActivityController` | `agent_llm_interaction_record` | Raw request/response capture + token aggregation |
| Track project context | `ProjectController`, `ProjectAssistantController` | `pm_project`, `pm_requirement`, `pm_project_context_event`, `pm_project_assistant_session` | Context events + assistant sessions |
| Manage IM collaboration | IM controllers/services | `im_conversation`, `im_participant`, `im_message`, `im_read_cursor`, `im_notification` | SSE stream + read cursors + session inputs |
| Provision tenants and templates | `TenantController`, admin controllers, `TenantResourceProvisioner` | `sys_tenant`, `sys_user_tenant`, `agent_system_config` | `tenant.resource-template` + scoped roles/permissions |

---

## 6. Quick Start

Prerequisites: JDK 21, Maven 3.9+, Node.js >= 20 (Node.js 22+ for the desktop client), PostgreSQL and Redis. The backend defaults to database `buukle_agent_2026061101`, user `buukle`, password `buukle123`, host `127.0.0.1:5432`; override with `DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD`, `REDIS_HOST` and `REDIS_PORT`.

```bash
# Backend (:8080; Flyway applies the baseline and V2-V4 on startup)
cd agent-sphere
mvn install -DskipTests
mvn -pl agent-sphere-bootstrap spring-boot:run -am
```

```bash
# Current web console (:8002)
cd agent-sphere-ui-next
npm install
# Use a local backend; otherwise the dev proxy defaults to the deployed API
API_PROXY_TARGET=http://127.0.0.1:8080 npm run dev

# Embedded widget (:5173; proxies /api to http://localhost:8080)
cd ../agent-sphere-copilot-widget
npm install
npm run dev

# Desktop client (Node.js 22+; starts UI Next dev + Electron together)
cd ../agent-sphere-desktop
npm install
npm run dev
```

- **Legacy UI**: `agent-sphere-ui` is retained for reference and still runs on its own dev port; the deploy workflow builds `agent-sphere-ui-next` as the production frontend.
- **Chrome extension**: there is no build step. Open `chrome://extensions`, enable Developer mode and load `agent-sphere-chrome-extension/` unpacked; the deploy workflow packages the zip.
- **Console routes**: `/chat`, `/chat-lite`, `/instances`, `/documents`, `/tasks`, `/apps` (and `/workspace` alias), `/collab`, `/tenant-admin`, `/platform-admin`, `/account/devices`; public share routes `/s/:shareToken`.
- **Local middleware**: `agent-sphere/agent-docker-middleware/docker-compose.yml` provides PostgreSQL, Redis and pgAdmin; its volume paths are machine-specific (update them for your OS).
- **Backend tests need no DB/Redis**:

```bash
cd agent-sphere
mvn test
```

---

## 7. Repository Map

```text
agent-sphere/                  Backend (Java 21/Maven; runnable bootstrap + modules)
agent-sphere-ui-next/          Current web console (React 19/Umi Max/Ant Design 6)
agent-sphere-ui/               Legacy web console (retained for reference)
agent-sphere-copilot-widget/   Embeddable chat widget (Vite IIFE + Shadow DOM)
agent-sphere-chrome-extension/ Chrome MV3 browser-control extension
agent-sphere-desktop/          Electron desktop client (bundles UI Next + local runtimes)
agent-sphere-readme/           README screenshots, architecture diagrams, icons, contact QR
k8s/                           k3s manifests (namespace, middleware, app, ingress, logging)
.github/workflows/             CI, k3s deploy + extension release, desktop package
.local-workflow/               Local deploy/mirror scripts and ignored credentials/cache
examples/                      Integration examples (parallel-search MCP config)
```

Project rules:

- `AGENTS.md`
- `agent-sphere/AGENTS.md`
- `agent-sphere-ui-next/AGENTS.md`
- `agent-sphere-ui/AGENTS.md`
- `agent-sphere-copilot-widget/AGENTS.md`
- `agent-sphere-chrome-extension/AGENTS.md`
- `agent-sphere-desktop/README.md` (desktop setup/build/runtime notes)

Do not add a root build, lockfile, or cross-project dependency; each project builds independently.

---

## 8. Development & Verification

| Project | Verification |
|---|---|
| Backend | `mvn test` (JUnit 5 + Mockito + MockMvc standalone; no DB/Redis; CI runs on push/PR) |
| UI Next | `npm run biome` → `npm run lint` → `npm test` → `npm run build`; desktop renderer via `npm run build:desktop` |
| Legacy UI | `npm run biome` → `npm run lint` → `npm test` |
| Widget | `npm run typecheck` → `npm test` → `npm run build` (Vitest) |
| Extension | `vm.Script` syntax check on root scripts + manual smoke test; no test script |
| Desktop | `npm run typecheck` → `npm run build` → `npm run package:win` / `package:mac` / `package:linux` (Node.js 22+) |

Read the matching `AGENTS.md` before changing a project. It contains the mandatory rules for magic values, enums, method size, layering, tests and runtime invariants. Deployment workflows do not replace local UI/widget verification; keep the checks above green before pushing.

---

## License

See [LICENSE](LICENSE).

---

## Contact

<img src="agent-sphere-readme/contact-wechat.jpg" alt="WeChat QR code" width="240" />

Scan the QR code to add me on WeChat. 微信扫码添加好友。

- Email: [18001268330@163.com](mailto:18001268330@163.com)
- Email: [zhangleielvin@gmail.com](mailto:zhangleielvin@gmail.com)
