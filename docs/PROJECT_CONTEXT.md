# Contexto técnico del proyecto

Verificado contra el código del repositorio el 2026-12-22 (commit `55aef09`). Lo que no se pudo verificar se marca **[sin verificar]**.

## Arquitectura

```
Navegador (PWA instalada en Samsung / PC)
  index.html + styles.css + app.js  ──supabase-js (CDN)──►  Supabase
  sw.js (caché de la "cáscara")                              ├─ Auth (correo + contraseña)
                                                             ├─ Postgres: tasks, calendar_feeds (RLS)
                                                             ├─ Realtime (cambios de tasks)
                                                             └─ Edge Function "calendario" ──► .ics
Outlook (suscripción web) ──GET ?token=…──► Edge Function ──RPC calendar_tasks(token)──► Postgres
```

- Sin paso de compilación ni dependencias locales. Lo que hay en `main` es lo publicado.
- Hosting: GitHub Pages, rama `main`, carpeta raíz. Repo `lfvalarezo-lab/lf-personal-agenda`.

## Estructura de carpetas

| Ruta | Qué es |
|---|---|
| `index.html` | Toda la interfaz: login, app (barra lateral, encabezado, captura, 3 vistas, pestañas), hojas (fecha, detalle, cuenta) y aviso. |
| `styles.css` | Sistema de diseño (variables `:root`), componentes, escritorio en `@media (min-width:1024px)`. |
| `app.js` | Toda la lógica (módulo ES, ~850 líneas, por secciones con comentarios `// ====`). |
| `config.js` | `SUPABASE_URL` y llave **publicable**. |
| `sw.js` | Service worker: red primero, caché como respaldo, solo mismo origen. Constante `CACHE`. |
| `manifest.webmanifest` | Nombre "Mi Agenda", `display: standalone`, íconos any + maskable, color `#000000`. |
| `icons/` | `icon.svg` (favicon), `icon-full.svg` (fuente para PNG), PNG 192/512, maskable 192/512, apple-touch 180, favicon 32. |
| `supabase/schema.sql` | Tabla `tasks`, índice, RLS, grant, realtime. |
| `supabase/02_fecha_limite.sql` | Columna `due_date`. |
| `supabase/03_calendario.sql` | Tabla `calendar_feeds`, RLS, función `calendar_tasks`. |
| `supabase/functions/calendario/index.ts` | Edge Function (Deno) que genera el `.ics`. |
| `README.md` | Puesta en marcha para el dueño. |
| `vista-previa.png` | Captura de la primera versión. No se usa en ningún archivo (obsoleta). |

## app.js por secciones
- **Sesión:** `getSession` + `onAuthStateChange` → `showView`. Al entrar: carga caché local (`localStorage['agenda-cache']`), `loadTasks()`, `subscribe()`. Al salir: borra la caché.
- **Datos:** `loadTasks`, `addTask`, `setDone` (con Deshacer), `updateTask` (título/fecha), `deleteTask` (borrado diferido de 5,2 s con Deshacer; `flushDeletes` al ocultar la página), `upsertLocal`.
- **Realtime:** canal `tasks-changes`, `postgres_changes` sobre `public.tasks`. Recarga al volver a la app (`visibilitychange`).
- **Sin conexión:** eventos `online/offline` y error de carga → aviso `#offline` con lo último guardado.
- **Fechas:** `parseDate`, `iso`, `today`, `daysUntil`, `urgency()` → `overdue | soon (≤7 d) | later | undated | done`, `lateness()` (días de retraso al completar).
- **Pantalla:** `render()` → resumen, `renderAgenda` (grupos), `renderTimeline` (vista Cronograma y mini panel de escritorio, máx. 6 filas), `renderDone`.
- **Navegación:** `go(view)` con `data-go`; vista guardada en `localStorage['agenda-view']`. Acciones `data-action`: `account`, `outlook`, `logout`.
- **Captura y selector de fecha:** `openDatePicker(valor, alElegir, título)` reutilizado para nueva tarea y detalle.
- **Detalle:** `openDetail(id)`; título editable (guarda al perder foco o Enter), fecha, progreso, completar, eliminar.
- **Hojas:** pila `sheetStack`; Escape y fondo cierran la de arriba.
- **Avisos:** `showToast(texto, {icon, onUndo, duration})`, `showError(qué, error)` muestra "Detalle: …".

## Supabase
- Proyecto: `https://zsatqbxxfuvutdrceqqo.supabase.co`.
- **tasks**: `id uuid pk`, `user_id uuid default auth.uid()`, `title text (1–500)`, `done bool`, `done_at timestamptz`, `due_date date`, `created_at timestamptz`.
  RLS: select/insert/update/delete solo si `auth.uid() = user_id`. `grant select, insert, update, delete … to authenticated`. En la publicación `supabase_realtime`.
- **calendar_feeds**: `user_id pk default auth.uid()`, `token text unique` (64 hex), `created_at`. RLS select/insert propios. La app crea la fila la primera vez que se abre "Tu cuenta".
- **calendar_tasks(feed_token)**: `security definer`, devuelve tareas pendientes con fecha del dueño del token. `execute` para `anon` y `authenticated`.
- **Edge Function `calendario`**: `GET /functions/v1/calendario?token=…`. Llama a la RPC con la llave publicable. Genera eventos de día completo, **una entrada por día** ("📋 N tareas vencen" si hay varias), `TRANSP:TRANSPARENT`, `REFRESH-INTERVAL` 1 h, líneas plegadas a 75 bytes.
- Lo que el código no puede confirmar **[sin verificar desde el repo]**: que la función desplegada sea idéntica al archivo, que "Verify JWT" esté desactivado (el dueño lo hizo y el enlace funciona), que los registros públicos estén cerrados (paso 3 del README).

## Autenticación y seguridad
- Correo y contraseña; un único usuario creado a mano en Supabase.
- Llave publicable en el cliente (diseñada para ser pública). Protección real: RLS.
- El token del calendario es el único acceso sin sesión. Solo expone título y fecha de tareas pendientes.

## Entorno de desarrollo con Claude Code (nube)
- La red del contenedor bloquea `*.supabase.co` y `*.github.io`: no se puede probar contra datos reales ni ver el sitio publicado.
- Push a GitHub funciona (Claude GitHub App instalada en el repo). La API de Pages no es accesible.
- Chromium + Playwright preinstalados para pruebas con Supabase simulado.
