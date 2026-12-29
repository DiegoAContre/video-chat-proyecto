# video-chat-proyecto

Sistema de video-chat para defensas de tesis (UVM). Reescrito en **Bun + TypeScript**
con `Bun.serve`, WebSockets nativos, React y MySQL.

El código original en Node.js/Express/Socket.IO/Handlebars se conserva sin cambios en
[`respaldo/`](respaldo/) como referencia.

## Tecnologías

- **Bun + TypeScript** (`Bun.serve` con rutas HTTP y WebSockets nativos)
- **React 19 + TSX** empaquetado por Bun, Bootstrap 5, SweetAlert2 y Font Awesome
- **PeerJS** (broker público) + WebRTC para video, audio y compartir pantalla
- **MySQL/MariaDB** con `mysql2/promise` y validación con Zod

## Requisitos

- Bun 1.4 o superior (`bun --version`)
- MySQL/MariaDB local o Docker
- Navegador con cámara/micrófono; en producción se requiere HTTPS (excepto `localhost`)

## Instalación

1. Instala dependencias:

   ```sh
   bun install
   ```

2. Copia el archivo de entorno y ajusta las credenciales si es necesario:

   ```sh
   cp .env.example .env
   ```

   Variables: `PORT`, `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`,
   `TEST_DB_NAME` y `ALLOWED_ORIGINS` (opcional, orígenes permitidos para WebSocket).

3. Prepara la base de datos (crea la base si no existe, aplica `db/schema.sql` y
   `db/seed.sql`):

   ```sh
   bun run db:setup
   ```

   Opción con Docker (incluye MySQL 8.4 en el puerto 3306 con usuario `root` sin
   contraseña):

   ```sh
   docker compose up -d db
   bun run db:setup
   ```

## Ejecutar

```sh
bun run dev      # servidor de desarrollo con recarga en caliente (HMR)
bun run start    # servidor en modo producción (sin HMR)
```

Abre `http://localhost:3000`.

Para compilar y ejecutar el build de producción:

```sh
bun run build
cd dist && NODE_ENV=production bun index.js
```

## Uso

1. **Crear una sala**: pulsa "Crear", completa los datos de la tesis, defensor(es) y
   jurado (correos institucionales `@uvm.edu.ve`). Los correos ya registrados se
   pueden buscar para autocompletar; los datos nuevos se crean en la misma
   transacción. Al finalizar se muestra el **código de sala**.
2. **Entrar a una sala**: escribe el código, selecciona tu rol e ingresa tu correo:
   - **Estudiante**: solo si el correo pertenece a un defensor de esa tesis.
   - **Jurado**: solo si el correo pertenece a un juez de esa tesis.
   - **Invitado**: entra solo con el código; recibe un nombre aleatorio.
3. **Sala**:
   - Video y audio P2P mediante PeerJS/WebRTC.
   - El estudiante puede abrir **Compartir** en una pestaña nueva para transmitir
     pantalla.
   - El invitado solicita micrófono; el jurado lo activa/silencia desde el panel de
     control de invitados o con "Silenciar Todos".
   - El jurado tiene chat, información de la tesis, discursos de apertura/veredicto
     y grabación de la defensa (requiere compartir pantalla activo).
   - Los botones de sonido activan/desactivan el micrófono propio.

Las sesiones viven en memoria del servidor: al reiniciarlo hay que volver a entrar a
la sala.

## Scripts

| Comando | Descripción |
| --- | --- |
| `bun run dev` | Servidor con HMR y bundling en desarrollo |
| `bun run start` | Servidor en modo producción |
| `bun run build` | Build de producción en `dist/` (incluye `public/`) |
| `bun run typecheck` | Verificación de tipos con `tsc --noEmit` |
| `bun test` | Pruebas unitarias, de API y de WebSocket |
| `bun test tests/api.test.ts` | Ejecutar un archivo de pruebas |
| `bun test -t "nombre"` | Ejecutar pruebas cuyo nombre coincida |
| `bun run db:setup` | Crear/aplicar esquema y semilla en la base de desarrollo |
| `bun run db:setup:test` | Recrear la base de pruebas (`*_test`) |

### Pruebas de integración con MySQL

Las pruebas de integración se omiten por defecto. Con MySQL/Docker activo:

```sh
bun run db:setup:test
DB_NAME=videochat_test RUN_DB_TESTS=1 bun test tests/db.integration.test.ts
```

`db:setup:test` elimina y recrea la base cuyo nombre termine en `_test`. Las pruebas
de API y WebSocket usan un repositorio en memoria y no necesitan base de datos.

## API y WebSocket

Rutas HTTP (`src/server/routes.ts`):

- `GET /api/health`
- `GET /api/careers`
- `GET /api/lookup/defenders?email=...` y `GET /api/lookup/judges?email=...`
- `POST /api/rooms` (crea tesis, defensores y jueces en una transacción)
- `GET /api/rooms/:code`
- `POST /api/rooms/:code/join` (devuelve `token`, `participant` y `room`)
- `POST /api/rooms/:code/share` (crea una sesión de compartir pantalla)

La señalización usa un WebSocket nativo en `/ws` con mensajes JSON tipados en
`src/shared/protocol.ts`. El token de sesión se guarda en `sessionStorage` y se envía
al WebSocket junto con el `peerId` de PeerJS.

## Estructura

```text
src/
  server/    servidor Bun.serve, rutas API, WebSocket, repositorio MySQL, setup
  client/    SPA React (páginas, componentes, hooks de PeerJS/media/grabación)
  shared/    tipos, protocolo WebSocket y validación Zod
db/          schema.sql y seed.sql
public/      assets estáticos servidos en /assets/*
tests/       pruebas unitarias, API, WebSocket e integración MySQL
respaldo/    código original Node/Express/Socket.IO sin modificar
```

## Notas

- PeerJS usa el broker público de PeerJS (`new Peer()`), por lo que se necesita
  conexión a internet; el video/audio viaja directo entre navegadores.
- La captura de cámara, micrófono y pantalla requiere un contexto seguro: `localhost`
  o HTTPS.
- La API, el esquema y el protocolo WebSocket no son compatibles con la versión
  anterior; el código viejo queda en `respaldo/` solo como referencia.
