# Estado actual

**Última actualización:** 2026-12-22 · último commit de la app `55aef09` (paleta negro y naranja); memoria del proyecto en `7c4667d`.

## Funciona (confirmado por el dueño en su celular y PC)
- Inicio de sesión, sincronización en vivo entre dispositivos.
- Tareas: agregar, completar, eliminar, fecha límite o sin fecha.
- Enlace de Outlook (una entrada por día).
- Rediseño P1–P9 (D-08), en su versión grafito y cobre.

## Publicado, sin confirmación del dueño todavía
- Paleta Negro & Naranja (D-13), commit `55aef09`.
- Ícono naranja sin placa (D-12), commit `6cd8b3a`. El dueño solo vio instalada la versión anterior (cobre sobre grafito).

## Verificado solo en pruebas simuladas (Playwright + Supabase falso)
- 16 comprobaciones × 2 tamaños (celular y escritorio): login con error, resumen, grupos, agregar con fecha, editar título, quitar fecha, Escape, completar/deshacer, eliminar/deshacer/borrado real, enlace de Outlook, aviso sin conexión. Sin errores de consola.
- Las pruebas vivían en la carpeta temporal de la sesión: **no están en el repo**.

## Última sesión (2026-12-22)
Ícono B (naranja sin placa), rediseño P1–P9, paleta Negro & Naranja y sistema de memoria (`CLAUDE.md` + `docs/`, D-16). Sin cambios en Supabase.

## Pendientes y problemas conocidos
- **P10 gestos de deslizar:** aplazado (D-09).
- **Idea:** recordatorios/notificaciones el día de vencimiento (no aprobada).
- **Sin pruebas en el repo:** propuesta de agregar `tests/` con el cliente Supabase simulado y el script Playwright (pendiente de aprobación).
- `vista-previa.png` obsoleta y sin uso; se puede borrar (pendiente de aprobación).
- Las fuentes Geist vienen de Google Fonts y no se guardan para uso sin conexión (cae a la fuente del sistema). Menor.
- El lienzo de diseño en claude.ai sigue en grafito y cobre (solo referencia).
- Sin edición sin conexión: si se pierde la red, agregar o cambiar muestra error.

## Siguiente paso
1. Que el dueño confirme en el Samsung la paleta naranja y el ícono nuevo.
2. Elegir con el dueño entre: agregar `tests/` al repo, P10, recordatorios o limpieza (`vista-previa.png`).
