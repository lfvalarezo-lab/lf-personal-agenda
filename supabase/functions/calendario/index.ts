// Calendario para Outlook (formato .ics) con tus tareas pendientes que tienen fecha límite.
// Outlook lo consulta solo cada cierto tiempo, usando el enlace secreto que muestra la app.

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? 'https://zsatqbxxfuvutdrceqqo.supabase.co';
// Llave pública (la misma de la app). Las tareas solo salen si el enlace secreto es correcto.
const PUBLIC_KEY = 'sb_publishable_jhkAvtu0r53EdDD0GFbKEQ_0Av2oIr6';

Deno.serve(async (req) => {
  const token = new URL(req.url).searchParams.get('token');
  if (!token) return new Response('Falta el enlace secreto', { status: 400 });

  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/calendar_tasks`, {
    method: 'POST',
    headers: { apikey: PUBLIC_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ feed_token: token }),
  });
  if (!res.ok) return new Response('No se pudieron leer las tareas: ' + (await res.text()), { status: 502 });

  const tasks = await res.json();
  return new Response(buildIcs(tasks), {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'inline; filename="mi-agenda.ics"',
      'Cache-Control': 'no-cache',
    },
  });
});

function buildIcs(tasks: { id: string; title: string; due_date: string }[]) {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Mi Agenda//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Mi Agenda',
    'REFRESH-INTERVAL;VALUE=DURATION:PT1H',
    'X-PUBLISHED-TTL:PT1H',
  ];
  // Una sola entrada por día: si vencen varias tareas el mismo día, se agrupan.
  const byDay = new Map<string, { id: string; title: string }[]>();
  for (const t of tasks) {
    if (!byDay.has(t.due_date)) byDay.set(t.due_date, []);
    byDay.get(t.due_date)!.push(t);
  }
  for (const [date, list] of byDay) {
    const day = date.replaceAll('-', '');
    const [y, m, d] = date.split('-').map(Number);
    const next = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10).replaceAll('-', '');
    const one = list.length === 1;
    const summary = one ? '☐ ' + list[0].title : `📋 ${list.length} tareas vencen`;
    const description = list.map((t) => '☐ ' + t.title).join('\n');
    lines.push(
      'BEGIN:VEVENT',
      `UID:${one ? list[0].id : 'dia-' + day}@mi-agenda`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${day}`,
      `DTEND;VALUE=DATE:${next}`,
      `SUMMARY:${escapeText(summary)}`,
      `DESCRIPTION:${escapeText(description)}`,
      'TRANSP:TRANSPARENT',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}

function escapeText(s: string) {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

// Las líneas de un .ics no deben pasar de 75 bytes: se parten con salto + espacio.
function fold(line: string) {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let cur = '';
  for (const ch of line) {
    if (enc.encode(cur + ch).length > (parts.length ? 74 : 75)) { parts.push(cur); cur = ''; }
    cur += ch;
  }
  parts.push(cur);
  return parts.join('\r\n ');
}
