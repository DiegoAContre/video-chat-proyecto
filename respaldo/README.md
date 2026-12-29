# video-chat-proyecto

Sistema de video-chat para defensas de tesis (UVM) usando Node.js, Express,
Socket.IO, PeerJS y WebRTC. Permite crear salas con defensor, jurado e
invitados, con chat, audio y compartir pantalla.

## Requisitos

- Node.js (npm)
- MySQL o MariaDB (servidor local)

## Instalación

1. `npm install`
2. Crea una base de datos llamada `videochat` en MySQL e importa el dump:
   `public/db/videochat.sql`
3. Ajusta las credenciales de conexión en `datebase.js` si tu servidor MySQL
   no usa `host=localhost`, `user=root`, `password=''`.

## Uso

- `npm start` → arranca el servidor (producción).
- `npm run dev` → arranca con `nodemon` (recarga en cada cambio).
- El servidor escucha en `process.env.PORT` o `3000` por defecto.

En el navegador, abre `http://localhost:3000`:

- **Crear sala**: pulsa "Crear", completa los datos de la tesis, defensor(es)
  y jurado (los correos deben ser institucionales `@uvm.edu.ve`). Al crear
  devuelve un **código de sala**.
- **Entrar a una sala**: escribe el código recibido, selecciona tu rol y correo:
  - Opción **Defensor** → entra como `/room/student`
  - Opción **Jurado** → entra como `/room/judge`
  - Opción **Invitado** → entra como `/room/guest`
- **Compartir pantalla**: dentro de la sala del defensor hay un enlace a
  `/room/share` para iniciar la pantalla compartida.

El acceso al micrófono y cámara lo concede el navegador; la señalización va
por Socket.IO y la conexión de medios por WebRTC vía el broker público de
PeerJS.