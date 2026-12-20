# AgentSphere UI Next (agent-sphere-ui-next)

This file is the canonical, top-priority implementation contract for `agent-sphere-ui-next`.
It MUST be loaded at the very beginning of every session and after every context compaction.
If any other instruction conflicts with this file for work inside `agent-sphere-ui-next`, follow this file first.

## Project decisions

- Stack: UmiJS Max + React 19 + TypeScript + Ant Design 6 + TanStack Query, consistent with `agent-sphere-ui`.
- Scope: full product surface including chat, observability, settings/capabilities, agent instances, collaboration, applications, tenant administration, and platform administration.
- Backend strategy: reuse existing AgentSphere backend capabilities; align the frontend to real backend semantics. Do not invent unsupported endpoints, data, or mock-only behavior.
- Product shape: create `agent-sphere-ui-next` as an independent frontend project. Do not build it from the repository root and do not commit `package-lock.json`, `node_modules`, or build output.

## Mandatory implementation principles

1. **No Chinese outside i18n**
   - Never use Chinese in source code, identifiers, comments, tests, logs, documentation, or other non-i18n content.
   - All Chinese user-facing copy must live in i18n locale resources.

2. **Full i18n compatibility**
   - Every page, component, menu, status label, button, toast, validation message, placeholder, empty state, and error state must be i18n-ready from the start.
   - Add matching keys to both `zh-CN` and `en-US` locale resources.
   - Do not hardcode user-facing text in JSX/TSX.

3. **Global design before implementation; modular and reusable**
   - Before implementation, consider the whole module architecture, component boundaries, shared hooks, pure models, state ownership, data contracts, and visual tokens.
   - Do not hardcode pages, styles, repeated logic, or one-off components.
   - Build reusable primitives and feature modules; keep files focused and split large pages into models, hooks, and presentational components.

4. **Strictly follow the demo style and interaction; align with existing backend capabilities**
   - Preserve the demo's light, borderless color-block visual system, rounded workspace card, top-level navigation pattern, avatar-menu administration entries, Codex-style chat bubbles, inline/collapsed composer controls, resizable multi-tab observation dock, capability/instance management flows, and responsive behavior.
   - Implement backend behavior against the existing AgentSphere backend only. Adapt UI concepts to actual backend semantics instead of fabricating APIs, statuses, metrics, or workflows.
   - Respect existing authentication, permissions, tenant boundaries, SSE contracts, and dev proxy requirements for `/stream` routes.

5. **All list queries use backend pagination**
   - Never fetch an unpaginated full list and paginate it in the frontend.
   - Every list request must pass backend pagination parameters (`page`/`size` or `offset`/`limit` according to the endpoint contract).
   - Use backend totals/metadata for pagination controls; frontend-only pagination is prohibited.

6. **No magic values**
   - Do not hardcode status strings, polling/timing numbers, permission codes, API paths, pagination sizes, event types, capability types, route names, or repeated identifiers in pages/components.
   - Centralize values in shared constants, enums, or domain-specific maps and keep client values synchronized with backend contracts.

## Validation order

Run inside `agent-sphere-ui-next`:

```bash
npm run biome
npm run lint
npm test
npm run build
```
