# OpenWRT Dashboard

A lightweight TypeScript + Vite + SolidJS frontend for monitoring and managing an OpenWRT gateway and multiple OpenWRT dumb access points directly over OpenWRT's `/ubus` JSON-RPC API, with a built-in mock driver for local development.

## Features

- **Dual-mode `/ubus` client**:
  - **Mock Mode** (default on startup): simulates an OpenWRT gateway with live-drifting CPU, memory, WAN throughput, WiFi radios, connected clients, dumb APs, and a simulated reboot/recovery cycle.
  - **Live Mode**: authenticates via `session.login` against your OpenWRT router's `/ubus` endpoint and persists gateway and AP sessions across page reloads.
- **Multi-AP Support**:
  - Add and monitor multiple OpenWRT dumb access points alongside your main gateway.
  - Aggregates WiFi radios, SSIDs, and wireless clients across the gateway and all connected APs.
- **Dashboard & Views**:
  - **Dashboard**: WAN health, live traffic chart, system vitals (CPU, memory, load, uptime), plus dedicated **WiFi**, **Ports**, **Access Points**, and **Networks** cards.
  - **Topology**: visual overview of the gateway, access points, and connected clients.
  - **Devices**: gateway and AP hardware inventory and status.
  - **Clients**: unified wired and wireless client list with filtering (works under stock OpenWRT `rpcd` ACLs).
  - **WiFi**: radio, band, channel, and SSID details across gateway and APs.
  - **Network**: WAN/LAN interfaces, subnets, and port speeds.
  - **Logs**: event and alert timeline.
  - **Settings**: polling interval, pause/resume, theme toggle, AP management, and confirmed router reboot.

## Prerequisites

- **Node.js** 20+ and **pnpm** 10+
- On your OpenWRT router(s) (for Live Mode):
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

To avoid CORS issues when running locally, Vite proxies `/ubus` to your router (and supports dynamic AP proxying):

1. Copy `.env.example` to `.env.local`:
   ```bash
   cp .env.example .env.local
   ```
2. Set `OPENWRT_PROXY_TARGET` to your router's address (for example `https://192.168.1.1` or `http://192.168.1.1`). Self-signed HTTPS certificates are accepted by the dev proxy.
3. Restart `pnpm dev`, switch to **Live** mode, keep endpoint as `/ubus`, and sign in with your OpenWRT credentials (e.g. `root`).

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
│   │   ├── mockUbusClient.ts   # Simulated OpenWRT router & APs for local dev
│   │   └── index.ts            # Client factory & default env config
│   ├── components/             # Shell, LoginPage, NetworkPath, TrafficChart, Icons, ConfirmDialog
│   ├── hooks/
│   │   └── useRouterData.ts    # Polling, session persistence & multi-AP aggregation
│   ├── pages/                  # Dashboard, Topology, Devices, Clients, Wifi, Network, Logs, Settings
│   ├── types/
│   │   └── ubus.ts
│   └── utils/                  # apStorage, sessionStorage, format, theme
├── .env.example
├── index.html
├── LICENSE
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

## License

[MIT](./LICENSE)
