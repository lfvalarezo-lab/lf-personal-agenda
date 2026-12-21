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
  for (const t of tasks) {
    const day = t.due_date.replaceAll('-', '');
    const [y, m, d] = t.due_date.split('-').map(Number);
    const next = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10).replaceAll('-', '');
    lines.push(
      'BEGIN:VEVENT',
      `UID:${t.id}@mi-agenda`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${day}`,
      `DTEND;VALUE=DATE:${next}`,
      `SUMMARY:${escapeText('☐ ' + t.title)}`,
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
