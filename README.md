# OpenWRT Dashboard

A lightweight TypeScript + Vite + React frontend for managing an OpenWRT router directly over OpenWRT's `/ubus` JSON-RPC API, with a built-in mock driver for local development.

## Features (Initial Module: System Overview)

- **Dual-mode `/ubus` client**:
  - **Mock Mode** (default on startup): simulates an OpenWRT 24.10 router with drifting CPU, load, memory, ticking uptime, and a simulated reboot/recovery cycle.
  - **Live Mode**: authenticates via `session.login` and calls `system.board`, `system.info`, optional `file.read` (`/proc/stat`), and `system.reboot`.
- **System Overview telemetry**:
  - Router identity (hostname, model, release, kernel, architecture, target, board name, local time)
  - CPU usage % (delta from `/proc/stat`, gracefully degrading if `rpcd-mod-file` ACL is not enabled)
  - Memory usage & breakdown (used, available, cached, buffered)
  - Load averages (`1m / 5m / 15m` decoded from OpenWRT's `65536` fixed-point scale)
  - Uptime and root (`/`) / temp (`/tmp`) storage usage
  - Live SVG sparklines, configurable polling interval, pause/resume, and confirmed router reboot

## Prerequisites

- **Node.js** 20+ and **pnpm** 10+
- On your OpenWRT router (for Live Mode):
  - `uhttpd` + `uhttpd-mod-ubus` + `rpcd` (installed by default on standard LuCI builds)
  - Optional: `rpcd-mod-file` if you want real-time CPU % via `/proc/stat`

## Quick Start

```bash
pnpm install
pnpm dev
```

Open `http://localhost:5173`. The dashboard starts in **Mock** mode automatically.

## Connecting to a Real OpenWRT Router

### Option 1: Local dev via Vite proxy (recommended during development)

To avoid CORS issues when running locally, Vite proxies `/ubus` to your router:

1. Copy `.env.example` to `.env.local`:
   ```bash
   cp .env.example .env.local
   ```
2. Set `OPENWRT_PROXY_TARGET` to your router's address (for example `http://192.168.1.1` or `https://192.168.1.1`).
3. Restart `pnpm dev`, switch the top toggle to **Live Router**, keep endpoint as `/ubus`, and sign in with your OpenWRT credentials (e.g. `root`).

### Option 2: Deploy directly to OpenWRT (`uhttpd`)

Build the static bundle:

```bash
pnpm build
```

Upload the contents of `dist/` to a directory served by `uhttpd` (for example `/www/dashboard/`):

```bash
scp -r dist/* root@192.168.1.1:/www/dashboard/
```

When served from the router itself, `/ubus` is same-origin so no proxy or CORS configuration is needed.

### Optional: Least-privilege `rpcd` ACL

If you create a dedicated `rpcd` user or want `/proc/stat` access for CPU %, see [openwrt/rpcd-acl.json](./openwrt/rpcd-acl.json). Copy it to `/usr/share/rpcd/acl.d/openwrt-dashboard.json` on the router and restart `rpcd`:

```sh
/etc/init.d/rpcd restart
```

## Project Structure

```text
├── openwrt/
│   └── rpcd-acl.json           # Example OpenWRT rpcd ACL definition
├── src/
│   ├── api/
│   │   ├── ubusClient.ts       # Real HTTP JSON-RPC 2.0 /ubus client
│   │   ├── mockUbusClient.ts   # Simulated OpenWRT router for local dev
│   │   └── index.ts            # Client factory & default env config
│   ├── components/
│   │   ├── ConnectionBar.tsx   # Mode toggle, login form, polling controls
│   │   ├── SystemOverview.tsx  # Hardware details, metrics cards & reboot
│   │   ├── MetricCard.tsx      # Reusable metric card with progress bar
│   │   ├── Sparkline.tsx       # Pure SVG trend sparkline
│   │   └── ConfirmDialog.tsx   # Confirmation modal for destructive actions
│   ├── hooks/
│   │   └── useSystemOverview.ts
│   ├── types/
│   │   └── ubus.ts
│   ├── utils/
│   │   └── format.ts
│   ├── App.tsx
│   ├── index.css
│   └── main.tsx
├── .env.example
├── index.html
├── package.json
├── tsconfig.json
├── tsconfig.node.json
└── vite.config.ts
```

## Scripts

- `pnpm dev` — start Vite dev server with `/ubus` proxy
- `pnpm typecheck` — run TypeScript type checking (`tsconfig.json` and `tsconfig.node.json`)
- `pnpm build` — typecheck and build production assets to `dist/`
- `pnpm preview` — preview the production build locally
