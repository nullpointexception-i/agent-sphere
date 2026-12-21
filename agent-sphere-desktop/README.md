# AgentSphere Desktop

Electron client for AgentSphere. It packages the `agent-sphere-ui-next` bundle and
acts as a local runtime connector for opencode and Codex.

## Prerequisites

- Node.js 22+
- AgentSphere backend with the device connection API
- opencode Desktop 2.2.x (for the opencode driver)
- ChatGPT / Codex Desktop with Codex CLI `0.167.x` (for the Codex driver)

## Development

```bash
npm install
npm run icons        # generates resources/tray.png and resources/icon.png
npm run dev          # starts UI Next dev server (:8002) and Electron together
```

`npm run dev` starts the `agent-sphere-ui-next` dev server on `http://localhost:8002`
and launches Electron with `AS_DEV_URL=http://localhost:8002`. `npm run build:main`
bundles the main process and preload only.

The app loads `app://bundle/chat-lite` in production and `AS_DEV_URL` in development.
Both the Electron shell and the UI Next bundle are built from this repository; the
old `agent-sphere-ui` project is kept only as a fallback reference.

## Build

```bash
npm run typecheck
npm run build:main
npm run build:ui       # writes ../agent-sphere-ui-next/dist-desktop
npm run package:win    # NSIS installer under release/
```

`electron-builder.yml` maps `../agent-sphere-ui-next/dist-desktop` to the `renderer`
resource. `npm run build:ui` runs `npm run build:desktop` in `agent-sphere-ui-next`
(`UMI_ENV=desktop`, output directory `dist-desktop`).

## Configuration

Settings live in `userData/settings.json`; the device token is encrypted with
Electron `safeStorage` in `userData/secrets.bin`.

The first run opens `/desktop/setup` and asks for:

- AgentSphere server URL
- Local runtime ID
- One-time device token

The desktop only sends runtime data to the backend. Commands, workspace paths and
model choices stay on this machine.

## Runtime drivers

### opencode

- Finds the shared opencode service through `Service.discover()`.
- Never starts, stops or reconfigures the user's service.
- Creates one session per `(agent, thread)` and streams `session.text.delta`.

### Codex

- Finds the bundled `codex.exe` from ChatGPT/Codex Desktop (or `codex` on PATH).
- Spawns a private `codex app-server` over stdio JSON-RPC.
- Uses the existing `~/.codex` login and configuration.
- Maps app-server approvals to the local approval UI.

Protocol notes for `0.167.0-alpha.3.2`:

```bash
npm run generate:codex   # requires CODEX_BIN or an installed desktop app
```

Generated types are reference material; the driver uses a small hand-written subset
to avoid coupling the build to a user's Codex installation.

## External apps

The workspace embeds external MICRO apps with qiankun, in the browser and in the
desktop client. In the desktop client the renderer runs from `app://bundle`, so an
app's entry assets (and any API it calls) must answer cross-origin requests from
that origin. The Insight UI image ships `Access-Control-Allow-Origin: *` and its
API adds CORS headers; apps that cannot be embedded keep using IFRAME or NEW_TAB
entry modes.

## Security model

- `contextIsolation`, `sandbox`, `nodeIntegration: false`
- device token never reaches the renderer
- server payloads contain no commands; commands and workspaces come from local profiles
- write/shell/network approvals are declined by default
- logs redact authorization headers and tokens
