# AGENTS.md

Spanish-language video-chat for thesis defenses (UVM). The current app is a Bun +
TypeScript rewrite at the repo root. The original Node/Express/Socket.IO/Handlebars
code is archived verbatim in `respaldo/` — do not edit it; use it only as reference.

## Commands

- Install: `bun install`
- Dev (HMR + on-demand bundling): `bun run dev`
- Production: `bun run start` (runs `src/server/index.ts` directly), or `bun run build` then `cd dist && NODE_ENV=production bun index.js`
- Typecheck: `bun run typecheck` (`tsc --noEmit`)
- Tests: `bun test`; single file `bun test tests/api.test.ts`; single test `bun test -t "nombre"`; watch `bun run test:watch`
- DB setup: `bun run db:setup`; test DB (drops/recreates a `*_test` database): `bun run db:setup:test`
- Verify order: `bun run typecheck && bun test && bun run build`
- MySQL integration tests (skipped by default): `bun run db:setup:test` then `DB_NAME=videochat_test RUN_DB_TESTS=1 bun test tests/db.integration.test.ts`
- Docker DB: `docker compose up -d db` (MySQL 8.4 on `127.0.0.1:3306`, root/empty password)

## Stack and layout

- Runtime/server: Bun 1.4, `Bun.serve` with built-in `routes` + native WebSockets (`/ws`). No Express, Socket.IO, Handlebars or jQuery — do not reintroduce them.
- `src/server/index.ts` is the entry: imports `../client/index.html` so Bun bundles the React SPA; routes are spread from `createRoutes` (`src/server/routes.ts`) plus `/` and `/assets/*` (`{ dir: './public' }`).
- `src/server/ws.ts`: native WebSocket signaling. In-memory `SessionStore` (`src/server/session-store.ts`) issues join tokens; WS clients send `{type:'join', token, peerId}`. Restarting the server invalidates sessions.
- `src/server/repository.ts`: `mysql2/promise` repository with parameterized queries; `createThesis` inserts missing defenders/judges and the thesis in one transaction. Errors are `RepositoryError` (mapped to HTTP 4xx in routes).
- `src/server/setup-db.ts`: reads `db/schema.sql` + `db/seed.sql`; `--test` uses `TEST_DB_NAME` and refuses names not ending in `_test`.
- `src/shared/`: types, WS protocol discriminated unions, Zod schemas (`validation.ts`), chat formatting. Both server and client import these types; import types with `import type`.
- `src/client/`: React 19 TSX SPA, hash routing (`#/`, `#/room`, `#/share?token=...`). `src/client/hooks/useMediaRoom.ts` owns PeerJS + `RoomSocket` (`lib/ws.ts`) + media; `useRecorder.ts` mixes audio + share video with MediaRecorder; `components/CreateRoomModal.tsx` replicates the old create form; `pages/RoomPage.tsx` has role-specific UI.
- PeerJS uses the public cloud broker (`new Peer()`), no server-side PeerServer. WebRTC media is browser-to-browser; Bun only signals.

## Conventions and gotchas

- UI strings, README and user-facing errors are in Spanish (keep them Spanish).
- DB schema is clean/normalized (`careers`, `defenders`, `judges`, `theses`, `thesis_defenders`, `thesis_judges`). Old `id_defensor = 1` sentinel, Spanish table/column names and old POST/PUT role asymmetry are gone; see `respaldo/` only for historical behavior.
- Auth is lightweight: room code + institutional email lookup for student/judge; guest gets a random username. Server assigns participant identities; judge-only audio controls are enforced in `ws.ts`.
- Validation happens at trust boundaries with Zod (`src/shared/validation.ts`); never drop validation/role checks.
- WS server iterates the `connections` map for room broadcasts (no Bun pub/sub), validates Origin during upgrade (`ALLOWED_ORIGINS` or same host), and caps messages via `maxPayloadLength: 64 * 1024`.
- Browser `WebSocket` has no auto-reconnect: `src/client/lib/ws.ts` reconnects with exponential backoff (1s→10s) and re-sends `join` with the existing PeerJS id.
- `src/client/index.html` must reference bundled assets with relative paths (`./assets/icon.ico`); an absolute `/assets/...` link breaks `bun build`. `public/` is served via a `dir` route (Bun does not filter dotfiles there — keep only public assets in it).
- `src/client/index.html` is imported by the server, so the SPA is bundled by Bun's HTML bundler; no Vite/Webpack. Client CSS/JS deps come from npm (Bootstrap, Font Awesome, SweetAlert2, PeerJS), not CDNs.
- Building outputs `dist/index.js` + hashed assets; run it from the `dist/` directory because HTML-import manifest paths are relative to it (`bun run build` copies `public/` into `dist/`).
- Tests: `tests/api.test.ts` and `tests/ws.test.ts` use `createFakeRepository` + `Bun.serve({port:0})`; no DB needed. `tests/db.integration.test.ts` only runs when `RUN_DB_TESTS=1` AND `DB_NAME` ends in `_test`. `tests/validation.test.ts` covers schemas/helpers.
- Media capture needs HTTPS except `localhost`; recording requires an active screen-share stream and downloads `.mp4`/`.webm` (MediaRecorder chooses supported mime).
- Existing old quirks (keep in mind when reading `respaldo/`): required partial JS modules `views/partials/{form,entrar,chat,modal}.js` never existed so old app crashed on boot; `datebase.js` has a typo; old room code was `uuid.v4().slice(0,13)`; old join routes used `?room=<id_tesis>&username=...`.

## Verification

After changes: `bun run typecheck && bun test && bun run build`. For DB/repo changes run the MySQL integration command above (Docker compose is available). For UI/media flows, run `bun run dev` and manually check create room → student/judge/guest join → chat → mic request/control → screen share → recording; `bun test` does not exercise real WebRTC/PeerJS.
