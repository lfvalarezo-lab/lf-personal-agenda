# Sistema de diseño — Negro & Naranja

Fuente de verdad: variables `:root` en `styles.css`. Este documento explica su uso; si difieren, manda el CSS.
Nota: las variables de acento conservan el nombre `--copper*` del diseño anterior (Graphite & Copper), aunque hoy son naranja.

## Color
| Variable | Valor | Uso |
|---|---|---|
| `--bg` | `#000000` | Fondo de la app y de la barra del sistema. |
| `--surface` | `#161616` | Tarjetas, grupos de tareas, hojas, campos. |
| `--elevated` | `#222222` | Elementos sobre superficie: barra de captura, calendario, botón secundario. |
| `--border` | `#2E2E2E` | Solo líneas divisorias (muy tenue; no usar para delimitar campos). |
| `--copper` | `#F27405` | Acento único: acción principal, pestaña activa, línea "hoy", foco. |
| `--copper-pressed` | `#D96503` | Botón principal presionado. |
| `--copper-light` | `#FF8A2B` | Texto/enlaces en naranja ("Cambiar", "Deshacer"). |
| `--copper-tint` | naranja 16 % | Fondo de chip seleccionado. |
| `--on-copper` | `#000000` | Texto sobre naranja (7,3:1). **Blanco sobre naranja no pasa (2,9:1).** |
| `--text` / `--text-2` / `--text-disabled` | `#F4F2EF` / `#A5A7AA` / `#6B7178` | Texto principal, secundario, deshabilitado. |
| `--done` | `#6BA58A` | Completada. |
| `--overdue` / `--overdue-text` | `#EF5350` / `#FF7A75` | Vencida (formas / texto). |
| `--soon` | `#E8C547` | Vence en ≤ 7 días (amarillo, separado del naranja). |
| `--no-date` | `#89919B` | Sin fecha, barras neutras. |

Reglas:
- El naranja es identidad y acción: **una acción principal por pantalla**. No usarlo para estados.
- El estado nunca depende solo del color: anillo lleno (con fecha), anillo **punteado** (sin fecha), círculo **relleno con check** (hecha), más el texto de fecha.
- Profundidad por luminosidad (bg → surface → elevated), no por sombras. Única sombra: `--shadow-float` en el aviso.
- Campos: se distinguen por relleno; foco = anillo naranja 1,5 px; error = anillo `--overdue`.

## Tipografía
- **Geist** (texto) y **Geist Mono** (solo datos: fechas, contadores, plazos, encabezados de grupo). Google Fonts; sin conexión cae a la fuente del sistema.
- Escala: display 30/36 (600), título 22/28, cuerpo 16/22, etiqueta 13, meta 12 mono, overline 11 mono mayúsculas +8 % de espaciado.
- Números con `tabular-nums`.

## Espaciado, radios, movimiento
- Espaciado base 4: 4, 8, 12, 16, 20, 24, 32, 48. Margen de pantalla 20 px.
- Radios: 8 tag · 12 ícono/botón pequeño · 14 bloque/botón · 16 tarjeta grande · 24 hoja · pill.
- Área táctil mínima 44 × 44 (la casilla usa `::after` para ampliarla).
- Movimiento: `--ease-out`, 180 ms (rápido), 240 ms (base), 280 ms (hojas). `prefers-reduced-motion` desactiva animaciones.

## Íconos
- SVG inline estilo Lucide: rejilla 24, trazo 1,75, puntas redondeadas, `currentColor`. Sin emojis en la interfaz (el `.ics` sí usa 📋).
- Ícono de la app: "check que se vuelve lista" en `#F27405` sobre negro, sin placa (igual que los íconos de línea del tema del Samsung). Trazo 7,5 sobre 100 en PNG, 8 en favicon. Maskable: símbolo dentro de la zona segura.

## Navegación y pantallas
- **Celular:** encabezado (overline mono + título + avatar con iniciales) → resumen (Vencidas / Para hoy / Pendientes) → contenido. Fijos abajo: barra "Anotar algo…" (calendario + enviar) y pestañas Agenda / Cronograma / Hechas. Sin botón flotante.
- **Escritorio (≥ 1024 px):** barra lateral (marca, secciones con contadores, Outlook, cerrar sesión), captura arriba, lista + panel "Próximos 3 meses" (este panel se oculta entre 1024 y 1240 px). Las hojas se muestran como ventana centrada.
- **Agenda:** grupos Vencidas, Esta semana (0–7 días), Más adelante, Sin fecha. Tocar la fila abre el detalle; tocar el círculo la completa.
- **Cronograma:** de hoy − 7 días a hoy + 3 meses. Barra transcurrida (desde creación) + restante, rombo en la fecha, línea naranja "hoy". Después de 3 meses: fecha con "→".
- **Hechas:** cifra del mes en verde + "N a tiempo"; grupos Hoy / Ayer / Esta semana / Antes; 30 visibles y "Mostrar todas".
- **Hojas:** fecha (atajos Sin fecha, Hoy, Mañana, Viernes, Próx. semana + calendario lunes-primero que marca días con tareas), detalle, cuenta (correo, enlace de Outlook con pasos, cerrar sesión).
- **Avisos:** abajo, 5 s, con "Deshacer" al completar o eliminar; errores 8 s con "Detalle: …".

## Lienzo de diseño (referencia)
Mockups en el artefacto "Graphite & Copper" de claude.ai (https://claude.ai/artifact/518guRgbnTKN4T2MVxHqbi). **Desactualizado en color**: muestra grafito y cobre; la estructura y los componentes siguen siendo válidos.
