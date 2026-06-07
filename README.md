# Tomodachi Universal Pet

A full-stack prototype for one shared browser pet cared for by every connected user. The Next.js app renders a cozy virtual-pet device, while the `spacetime-module` folder contains the SpaceTimeDB schema and reducers for the universal shared state.

## Run the simulator prototype

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

The UI includes a local simulator so the experience is usable before a SpaceTimeDB database is published.

## Run true local realtime with SpaceTimeDB

Install the SpaceTimeDB CLI first. On Windows:

```powershell
iwr https://windows.spacetimedb.com -useb | iex
```

Restart your terminal if `spacetime` is not found. The installer also places the executable at:

```text
C:\Users\naevi\AppData\Local\SpacetimeDB\spacetime.exe
```

Create `.env.local` from `.env.example`, then use three terminals:

Terminal 1:

```powershell
npm run stdb:start
```

This starts SpaceTimeDB on `127.0.0.1:3002` so it does not collide with Next.js or other local apps on port `3000`.

Terminal 2:

```powershell
npm run stdb:add-local
npm run stdb:dev
```

If `stdb:add-local` says the nickname already exists, skip it and run `npm run stdb:dev`.

Terminal 3:

```powershell
npm run dev:realtime
```

Open `http://localhost:3001` in two browser contexts, such as a normal window and an incognito window. The header should say `Connected to shared pet`. Click Feed or Play in one window; the other window should update through the shared SpaceTimeDB rows.

The manual publish/codegen commands are:

```bash
npm run stdb:publish
npm run stdb:generate
```

The committed `src/spacetime/module_bindings.ts` mirrors the module schema for this prototype. If you regenerate bindings with the CLI, keep imports pointed at `src/spacetime/module_bindings`.

## Connect to hosted SpaceTimeDB (token-based)

If you want to use a hosted server instead of local `127.0.0.1`, publish to your hosted server and point the app to that endpoint.

1) Add your hosted connection values to `.env.local`:

```env
NEXT_PUBLIC_STDB_ENABLED=true
NEXT_PUBLIC_STDB_URI=wss://<your-hosted-spacetimedb-endpoint>
NEXT_PUBLIC_STDB_DATABASE=tomodachi-pet
NEXT_PUBLIC_STDB_TOKEN=<your-token>
```

2) In the SpaceTimeDB CLI, add/select your hosted server nickname (example uses `cloud-pet`) and publish:

```powershell
spacetime server add cloud-pet --url https://<your-hosted-spacetimedb-endpoint>
spacetime publish tomodachi-pet --module-path spacetime-module --server cloud-pet -y
```

3) Run the app:

```powershell
npm run dev:realtime
```

The client connection uses `NEXT_PUBLIC_STDB_TOKEN` first, then any browser-saved token.

## Next.js quickstart alignment

This repository already uses the Next.js + TypeScript shape from the SpacetimeDB Next.js quickstart (App Router client with generated `src/spacetime/module_bindings`).

If you are following the official quickstart docs and want the same env names, this app supports both naming styles:

- Existing names: `NEXT_PUBLIC_STDB_*`
- Quickstart-style aliases: `NEXT_PUBLIC_SPACETIMEDB_*`

Example hosted `.env.local` using quickstart naming:

```env
NEXT_PUBLIC_SPACETIMEDB_ENABLED=true
NEXT_PUBLIC_SPACETIMEDB_HOST=wss://<your-hosted-spacetimedb-endpoint>
NEXT_PUBLIC_SPACETIMEDB_DB_NAME=tomodachi-pet
NEXT_PUBLIC_SPACETIMEDB_TOKEN=<your-token>
```

For server-side/SSR helpers (if added), use:

```env
SPACETIMEDB_HOST=https://<your-hosted-spacetimedb-endpoint>
SPACETIMEDB_DB_NAME=tomodachi-pet
```

## LLM thoughts

Set `OPENAI_API_KEY` to enable pet thought generation through `/api/thought`. Without it, the app uses a deterministic cozy fallback.
