# CHECK.md — Test & release checklist

Project: video-chat-proyecto (Bun + TypeScript + React SPA + Bun.serve + native WebSocket + MySQL).
Run these steps from the repo root unless noted. Do not edit `respaldo/` (original app kept as reference).

## 0. Preconditions

- [ ] `bun --version` is 1.4 or newer.
- [ ] Docker is running (or a local MySQL/MariaDB server is available).
- [ ] Copy env file: `cp .env.example .env` and adjust `DB_*` values if needed.
- [ ] Start MySQL:
  ```sh
  docker compose up -d db
  ```
  Wait until healthy (`docker compose ps`).
- [ ] Install dependencies (if not already done):
  ```sh
  bun install
  ```

## 1. Automated checks (must all pass)

Run in this order:

- [ ] Typecheck:
  ```sh
  bun run typecheck
  ```
  Expected: no errors.

- [ ] Unit + API + WebSocket tests (no DB needed):
  ```sh
  bun test
  ```
  Expected: `16 pass`, `1 skip` (the skip is the gated MySQL integration test), `0 fail`.

  Focused commands if debugging:
  ```sh
  bun test tests/validation.test.ts
  bun test tests/api.test.ts
  bun test tests/ws.test.ts
  bun test -t "name of test"
  ```

- [ ] Database setup (development):
  ```sh
  bun run db:setup
  ```
  Expected: `Base de datos "videochat" lista`.

- [ ] Database setup (test DB, drops/recreates `videochat_test`):
  ```sh
  bun run db:setup:test
  ```
  Expected: `Base de datos "videochat_test" lista`. Script must refuse any DB name not ending in `_test`.

- [ ] MySQL integration test:
  ```sh
  DB_NAME=videochat_test RUN_DB_TESTS=1 bun test tests/db.integration.test.ts
  ```
  Expected: `1 pass`, `0 fail`.

- [ ] Production build:
  ```sh
  bun run build
  ```
  Expected: Bundled files in `dist/`, including `dist/public/` assets.

- [ ] Production build smoke test (run from `dist/`):
  ```sh
  cd dist
  NODE_ENV=production bun index.js
  ```
  In another terminal:
  ```sh
  curl -s http://localhost:3000/api/health        # {"ok":true}
  curl -s -o /dev/null -w '%{http_code}\n' http://localhost:3000/                # 200
  curl -s -o /dev/null -w '%{http_code}\n' http://localhost:3000/assets/uvm-logo.png  # 200
  ```
  Then stop the server. Start it back from repo root with `bun run dev` for the manual tests.

## 2. HTTP / API checks (quick edge cases)

With the server running on port 3000:

- [ ] Health: `curl -s http://localhost:3000/api/health` → `{"ok":true}`.
- [ ] Careers: `curl -s http://localhost:3000/api/careers` → array with the 5 seeded careers.
- [ ] Unknown room: `curl -s -o /dev/null -w '%{http_code}\n' http://localhost:3000/api/rooms/NOPE` → `404`.
- [ ] Invalid room payload (missing judges): `POST /api/rooms` with `judges: []` → `400`.
- [ ] Unknown email lookup:
  `curl -s -o /dev/null -w '%{http_code}\n' 'http://localhost:3000/api/lookup/defenders?email=nadie%40uvm.edu.ve'` → `404`.
- [ ] Duplicate person email on create → `409` with Spanish error.
- [ ] Invalid join token on `/share` → `401`.
- [ ] Origin check on WebSocket upgrade (optional): send an upgrade request to `/ws` with `Origin: http://evil.test`; expected `403`. Same-host origin should upgrade.

## 3. Manual browser checks (real WebRTC / PeerJS)

Open two different tabs or browser profiles (sessionStorage is per tab) at `http://localhost:3000`.
Use Chrome with fake media if no camera is available:
`--use-fake-ui-for-media-stream --use-fake-device-for-media-stream`.
Internet access is required because PeerJS uses its public cloud broker.

### 3.1 Create room

- [ ] Click **Crear**; modal opens fullscreen with Spanish labels and the 5 careers load in the selects.
- [ ] Empty title or description shows a warning SweetAlert.
- [ ] Clicking **Buscar** on an unregistered email shows “No registrado” and leaves fields editable.
- [ ] Create a room with 1 defender + 3 new judges; succeeds and returns a 12-character uppercase room code (e.g. `108DF737BEF4`).
- [ ] Second defender switch shows/hides the second defender block; create a room with 2 defenders works.
- [ ] Lookup of the newly created defender/judge emails now pre-fills and disables name/card/career fields.
- [ ] Creating a room reusing looked-up person IDs works.
- [ ] Verify room persisted: `curl -s http://localhost:3000/api/rooms/<CODE>` returns title, description, defenders and judges in order `primary/secondary`, `tutor/president/member`.

### 3.2 Join room

- [ ] Wrong code → Spanish error alert.
- [ ] Student with wrong email → `403` error alert; with defender email → enters room as `Nombre_Apellido`.
- [ ] Judge with a judge email enters as judge; guest enters with only the code and gets `Invitado-xxxxxx`.
- [ ] Session is saved in `sessionStorage`; refreshing the room tab keeps you in the room.
- [ ] Opening `#/room` without a session shows “No hay una sesión activa” and a back link.
- [ ] Opening `#/share` without token shows “Enlace de compartir inválido”.

### 3.3 Video / audio / chat / presence

Use 3 tabs: student + judge + guest (all joined to same room).

- [ ] All tabs show remote video tiles; student local video is visible; judge/guest local video is hidden (as in original behavior). Student camera preview works.
- [ ] Microphones start muted in every role; judge and student can toggle their own mic button (warning/green state and icon changes).
- [ ] Guest click on **Sonido**: shows “Has solicitado activar tu micrófono” and the guest appears in the judge **Control de sonido invitados** list.
- [ ] Judge toggles guest audio button: guest mic toggles (enabled/disabled); guest button state updates accordingly.
- [ ] Judge “Quitar” (ban icon) disables guest mic and removes the guest from the judge list.
- [ ] Guest disables their own mic while enabled: judge list removes the guest.
- [ ] Judge “Silenciar Todos” disables guest mic and resets list buttons to activate state.
- [ ] Judge chat panel: sending a message shows it in judge tab with username and time; join/leave system messages from `ChatBot` appear.
- [ ] Guest/student cannot send chat/audio-control via UI; server rejects unauthorized WS controls (also covered by `tests/ws.test.ts`).
- [ ] Close one tab: its video tile disappears in the others and a `salió de la sala` chat message appears.
- [ ] Refresh a participant tab: they rejoin, existing peers see old peer leave/new peer join and video reconnects.
- [ ] Stop/start dev server: WS reconnect attempts with backoff occur; after restart old sessions are invalid (must join again from home).

### 3.4 Screen share

- [ ] Student clicks **Compartir**: new tab opens `#/share?token=...` with controls **Empezar** / **Detener**.
- [ ] Clicking **Empezar** opens browser display picker; after choosing a screen/window, preview appears locally and the big shared area appears for student/judge/guest tabs.
- [ ] Browser “Stop sharing” or **Detener** stops the stream and removes the shared video for everyone.
- [ ] Start screen share again after stopping: works (new Peer/session flow).
- [ ] Without screen share, judge clicking **Empezar** (record) shows “No hay pantalla compartida activada”.

### 3.5 Judge extras

- [ ] Guest/judge **Info** modal shows code badge, title, description, defender cards with career and C.I.
- [ ] Judge **Apertura** and **Veredicto** modals show generated Spanish text based on room data and are editable.
- [ ] Judge **Grabar material → Empezar** while screen sharing: recording starts; **Pausar/Reanudar** works; **Detener** downloads `recorded-call.mp4` or `.webm`; no console errors.
- [ ] Leaving/refreshing judge page stops recording cleanly.

### 3.6 Error paths

- [ ] Deny camera/microphone permission: room page shows “No se pudo iniciar la cámara o el micrófono” with explanation about HTTPS/localhost and exit button.
- [ ] Use an unsupported/blocked WebSocket or stop server while in room: no crash, reconnect attempts visible in network tab.
- [ ] Browser console has no uncaught errors during the normal flows above.

## 4. Database / repository checks

- [ ] Running `bun run db:setup` twice is safe (no duplicate careers, existing rooms remain).
- [ ] `db:setup:test` only drops/recreates a DB ending in `_test`; running it with another name fails with guard error.
- [ ] Tables exist with expected names: `careers`, `defenders`, `judges`, `theses`, `thesis_defenders`, `thesis_judges`.
- [ ] Foreign keys reject invalid career/defender/judge ids; duplicate emails rejected.
- [ ] Room creation with a new defender and existing judges (or vice versa) works in one transaction; failed create leaves no partial people/room rows.

## 5. Build / deployment checks

- [ ] `bun run build` succeeds and copies `public/` to `dist/public/`.
- [ ] Running `cd dist && NODE_ENV=production bun index.js` serves `/`, hashed JS/CSS, `/assets/*`, `/api/health`, and a full create/join smoke flow.
- [ ] Dev mode `bun run dev` gives HMR without needing a build step.
- [ ] `.env` values (`PORT`, DB credentials, `ALLOWED_ORIGINS`) are respected; `.env` is not committed.
- [ ] HTTPS reverse-proxy note verified if deploying remotely (camera/mic/screen share require secure context; proxy must forward WebSocket upgrade on `/ws`).

## 6. Git hygiene / definition of done

- [ ] `git status --short` does not show `node_modules/`, `dist/`, `.env`, `.agents/`, `skills-lock.json`.
- [ ] `respaldo/` is unchanged relative to original files (backup only).
- [ ] All boxes in sections 1–3 are checked; optional section 4–5 checks done for the release.
- [ ] Stop dev/prod servers and DB if needed: `docker compose down` (use `docker compose down -v` only if you want to wipe test data volume).
- [ ] Report remaining known limits: PeerJS public broker requires internet; sessions are in-memory; real WebRTC quality depends on browsers/network.
