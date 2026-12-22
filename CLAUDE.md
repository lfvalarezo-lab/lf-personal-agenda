# Mi Agenda — instrucciones para Claude

App personal de tareas (PWA) para un solo usuario, usada en un Samsung (Android) y en la PC.
El dueño no es programador: explicar en español, paso a paso y sin jerga.

## Stack (sin build, sin dependencias npm)
- `index.html` + `styles.css` + `app.js` (módulo ES) + `sw.js` + `manifest.webmanifest`.
- Supabase (auth, Postgres con RLS, realtime, Edge Function). Cliente `supabase-js@2` desde CDN jsdelivr.
- Publicado con GitHub Pages desde `main` (raíz): https://lfvalarezo-lab.github.io/lf-personal-agenda/
- Contexto técnico: `docs/PROJECT_CONTEXT.md` · Diseño: `docs/DESIGN_SYSTEM.md` · Decisiones: `docs/DECISIONS.md` · Estado: `docs/CURRENT_STATUS.md`.

## Restricciones (requieren autorización explícita del dueño)
- NUNCA modificar la base de datos, tablas, políticas RLS, grants, funciones SQL, la Edge Function desplegada ni la autenticación/config de Supabase.
  Si algo lo necesita: proponer el SQL en un archivo nuevo `supabase/NN_*.sql`, explicar y esperar aprobación; lo ejecuta el dueño.
- No cambiar decisiones de `docs/DECISIONS.md` sin aprobación. Proponer primero, con razones de diseño (el dueño quiere que se cuestionen sus ideas, no que se acepten sin más).
- Cambios visuales grandes: mostrar vista previa (capturas) antes de aplicar.
- No hacer push ni commits sin que el dueño lo pida o apruebe el cambio.

## Seguridad
- En el cliente solo va la llave publicable (`config.js`). Jamás pedir, escribir ni commitear la `service_role`/secret key.
- Los datos se protegen por RLS (`auth.uid() = user_id`). No agregar consultas que dependan de filtrar en el cliente por seguridad.
- El enlace de Outlook es un token secreto por usuario: no imprimirlo en logs ni capturas compartidas.
- Insertar texto de usuario solo con `textContent` (nunca `innerHTML` con datos).

## Convenciones
- Interfaz y comentarios en español. JS moderno sin frameworks; helpers `$()` y `el()` en `app.js`.
- Colores y medidas solo vía variables CSS de `:root` (ver DESIGN_SYSTEM). Íconos SVG de línea inline, sin emojis.
- Fechas `due_date` son `date` (sin hora): usar `parseDate()`/`iso()` locales, nunca `new Date('YYYY-MM-DD')`.
- Cada cambio en archivos de la app: subir `CACHE` en `sw.js` (`agenda-vN`) para que el celular lo descargue.
- Mensajes de commit en español, describiendo el cambio para el dueño.

## Ejecutar y probar
- Local: `python3 -m http.server 8000` en la raíz y abrir http://localhost:8000 (necesita internet para Supabase).
- En la nube de Claude Code, supabase.co y github.io están bloqueados: probar con Playwright y un cliente Supabase simulado
  (interceptar `cdn.jsdelivr.net` con un módulo falso). No hay tests en el repo todavía (ver CURRENT_STATUS).
- Verificar siempre en tamaño celular (Galaxy S9+) y escritorio (1440×900) antes de entregar.
- La prueba real (cuenta, Outlook, instalación en el Samsung) la hace el dueño.

## Protocolo de inicio de sesión
1. Leer este archivo y `docs/CURRENT_STATUS.md`; abrir otros `docs/` solo si la tarea los necesita.
2. `git status` y `git log --oneline -5`: detectar cambios sin guardar o sin subir.
3. Confirmar en 3–5 líneas dónde quedó el proyecto y cuál es el siguiente paso. No re-analizar todo el código.

## Protocolo "CERRAR SESIÓN"
Cuando el dueño escriba **CERRAR SESIÓN**:
1. Resumir lo realizado y listar archivos modificados (`git status`/`git diff --stat`).
2. Actualizar `docs/CURRENT_STATUS.md`: funcionalidades terminadas, errores pendientes, siguiente paso exacto, fecha.
3. Agregar a `docs/DECISIONS.md` las decisiones nuevas aprobadas (sin reescribir las anteriores).
4. Pedir aprobación y hacer commit + push de docs y cambios pendientes.
5. Responder con el resumen y el siguiente paso concreto para la próxima sesión.
