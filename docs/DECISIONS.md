# Registro de decisiones

Solo se agregan entradas nuevas al final. Cambiar una decisión requiere aprobación del dueño y una entrada nueva que diga cuál reemplaza.
Formato: **D-NN · fecha · título**. Decisión. *Por qué.* (Estado)

**D-01 · 2026-12 · PWA + Supabase + GitHub Pages.** App web instalable, sin tienda de apps ni servidor propio. *Uso en celular y PC, gratis, mantenible por un no programador.* (Vigente)

**D-02 · 2026-12 · Sin build ni frameworks.** HTML/CSS/JS plano; supabase-js desde CDN. *Lo que está en `main` es lo que corre; no hay nada que instalar.* (Vigente)

**D-03 · 2026-12 · Un solo usuario, correo y contraseña.** Usuario creado a mano; el README indica desactivar el registro público **[sin verificar en el panel]**. *App personal.* (Vigente)

**D-04 · 2026-12 · Seguridad por RLS con llave publicable.** Cada tabla con RLS `auth.uid() = user_id` y `grant` explícito a `authenticated` (sin el grant, la carga fallaba). (Vigente)

**D-05 · 2026-12 · Fecha límite opcional (`due_date date`).** Sin hora. "Sin fecha" es un estado válido. (Vigente)

**D-06 · 2026-12 · Outlook por suscripción `.ics`, solo lectura.** Enlace secreto por usuario (`calendar_feeds.token`) + función `security definer` + Edge Function sin verificación JWT. *Outlook no puede enviar sesión; Microsoft To Do fue descartado por complicado.* Solo se publican tareas pendientes con fecha. (Vigente)

**D-07 · 2026-12 · Outlook: una entrada por día.** Eventos de día completo, transparentes (no bloquean agenda); una tarea = "☐ título"; si varias vencen el mismo día, una sola entrada "📋 N tareas vencen". *Evitar llenar el calendario.* (Vigente; reemplaza a "un evento por tarea")

**D-08 · 2026-12 · Rediseño aprobado P1–P9.** P1 resumen, P2 pestañas inferiores + barra de captura (sin botón flotante), P3 agrupación por urgencia, P4 Deshacer en vez de confirmar, P5 hoja de detalle con edición de título, P6 atajos de fecha + calendario en español, P7 estadística a tiempo/tarde en Hechas, P8 aviso sin conexión, P9 escritorio con barra lateral. (Vigente, implementado)

**D-09 · 2026-12 · P10 (gestos de deslizar) aplazado.** (Pendiente, futuro)

**D-10 · 2026-12 · Solo tema oscuro.** No hay modo claro. (Implementado; el dueño no lo aprobó explícitamente por separado)

**D-11 · 2026-12 · Ícono "B": check que se vuelve lista.** Elegido entre A (calendario con check) y C (calendario con líneas). *Más propio y legible a 48 px y 16 px.* (Vigente)

**D-12 · 2026-12 · Ícono en `#F27405` sobre negro, sin placa.** Color tomado de la captura del tema del Samsung para combinar con sus íconos de línea. (Vigente)

**D-13 · 2026-12 · Paleta Negro & Naranja.** Reemplaza el grafito y cobre (`#17191D` / `#C78355`) de D-08. Fondo `#000000`, acento `#F27405`, texto negro sobre naranja. Amarillo "pronto" → `#E8C547` y rojo "vencida" → `#EF5350`/`#FF7A75` para no confundirse con el naranja. (Vigente)

**D-14 · 2026-12 · Borrado diferido.** Al eliminar, la tarea desaparece al instante y se borra en Supabase a los ~5 s salvo "Deshacer" (o al ocultar la página). *Permite deshacer sin re-insertar.* (Vigente)

**D-15 · 2026-12 · Caché local de tareas.** `localStorage['agenda-cache']` para mostrar lo último guardado sin conexión; se borra al cerrar sesión. Sin edición sin conexión. (Vigente)

**D-16 · 2026-12-22 · Memoria del proyecto en archivos.** `CLAUDE.md` (corto, siempre cargado) + `docs/` (bajo demanda) + protocolos de inicio y "CERRAR SESIÓN". *Sesiones cortas e independientes.* (Vigente)
