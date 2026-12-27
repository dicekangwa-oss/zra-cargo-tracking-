# ZRA Sentinel — National Transit Cargo Monitoring Portal

Web frontend for **ZRA Sentinel**, featuring three role-based dashboards:
- **Sentinel Hub (`dashboard-hub.html`)** — Live transit map (MapLibre GL JS) and alert monitoring
- **Sentinel Control (`dashboard-engineer.html`)** — Device health telemetry and remote MDM commands
- **Sentinel Gate (`dashboard-gate.html`)** — Border entry/exit E-Seal issuance and return clearance

All Google Fonts have been removed in favor of native system font stacks so the UI loads immediately with zero external font requests.

## Opening & Running in VS Code

### Option 1: Live Server (No Node.js required)
1. Open this folder (or just the `zra-sentinel-web/` folder) in **VS Code**.
2. Install the recommended **Live Server** extension (`ritwickdey.LiveServer`).
3. Right-click `index.html` and select **Open with Live Server**.
4. The app opens at `http://127.0.0.1:5500/index.html`.

### Option 2: Vite Dev Server (Node.js)
```bash
npm install
npm run dev
```
The app runs at `http://localhost:3000`.

### Production Build & Preview
```bash
npm run build
npm run preview
```

### Included VS Code Config
- `.vscode/settings.json` — Editor formatting and Live Server configuration
- `.vscode/extensions.json` — Recommended extensions
- `.vscode/tasks.json` — One-click tasks for dev, build, preview, and type check
- `.vscode/launch.json` — Chrome debugging profiles for Vite and Live Server

## Demo Sign-In Accounts
On `index.html`, click **Officer Sign In** and select any role card, or enter:
- `police` — Sentinel Hub (Customs / Police Command)
- `engineer` — Sentinel Control (Hardware Diagnostics)
- `border` — Sentinel Gate (Border Clearance Operations)
