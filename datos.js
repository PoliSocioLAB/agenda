/* Lectura e interpretación de la hoja de Google. Sin DOM: se prueba en tests/. */

export const ZONA = 'Europe/Madrid';

export const normal = texto => String(texto ?? '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/\s+/g, ' ').trim();

/* ---------- Direcciones ---------- */

// Convierte cualquier enlace de Google Sheets en direcciones CSV, por orden de
// preferencia. «export» entrega el texto tal como se ve en la hoja; «gviz» es la
// alternativa, pero vacía las celdas cuyo tipo no coincide con el de su columna.
export function direccionesCsv(enlace) {
  if (/\/spreadsheets\/d\/e\//.test(enlace)) {
    const url = new URL(enlace.replace(/\/pubhtml/, '/pub'));
    const gid = enlace.match(/[?#&]gid=(\d+)/)?.[1];
    url.hash = '';
    if (gid) { url.searchParams.set('gid', gid); url.searchParams.set('single', 'true'); }
    url.searchParams.set('output', 'csv');
    return [url.href];
  }
  const id = enlace.match(/\/spreadsheets\/d\/([\w-]+)/)?.[1];
  if (!id) return [enlace];
  const base = `https://docs.google.com/spreadsheets/d/${id}`;
  const pestana = enlace.match(/[?&]sheet=([^&#]+)/)?.[1];
  if (pestana) return [`${base}/gviz/tq?tqx=out:csv&headers=1&sheet=${pestana}`];
  const gid = enlace.match(/[?#&]gid=(\d+)/)?.[1] ?? '0';
  return [
    `${base}/export?format=csv&gid=${gid}`,
    `${base}/gviz/tq?tqx=out:csv&headers=1&gid=${gid}`,
  ];
}

export function direccionesNoLectivos(valor, hoja) {
  if (!valor) return [];
  if (/^https?:/.test(valor)) return direccionesCsv(valor);
  const id = hoja.match(/\/spreadsheets\/d\/(?!e\/)([\w-]+)/)?.[1];
  return id ? direccionesCsv(`https://docs.google.com/spreadsheets/d/${id}/?sheet=${encodeURIComponent(valor)}`) : [];
}

/* ---------- Celdas ---------- */

export function leerCsv(texto) {
  const filas = [];
  let fila = [], campo = '', entrecomillado = false;
  const t = texto.replace(/^\ufeff/, '');
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (entrecomillado) {
      if (c !== '"') campo += c;
      else if (t[i + 1] === '"') { campo += '"'; i++; }
      else entrecomillado = false;
    } else if (c === '"') entrecomillado = true;
    else if (c === ',') { fila.push(campo); campo = ''; }
    else if (c === '\n') { fila.push(campo); filas.push(fila); fila = []; campo = ''; }
    else if (c !== '\r') campo += c;
  }
  if (campo || fila.length) { fila.push(campo); filas.push(fila); }
  return filas;
}

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

// Admite 18/12/2026, 18-12-26, 18.12.2026, 2026-12-18 y «18 de diciembre de 2026».
export function leerFecha(valor) {
  const v = normal(valor);
  let a, m, d, x;
  if ((x = v.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/))) [, a, m, d] = x;
  else if ((x = v.match(/(?:^|[^\d])(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?!\d)/))) [, d, m, a] = x;
  else if ((x = v.match(/(\d{1,2})(?: de)? ([a-z]{3})[a-z]*\.?(?: de| del)? (\d{4})/))) {
    [, d, m, a] = x;
    m = MESES.indexOf(m.replace('set', 'sep')) + 1;
  } else return null;
  a = Number(a); m = Number(m); d = Number(d);
  if (a < 100) a += 2000;
  const fecha = new Date(Date.UTC(a, m - 1, d));
  // Descarta fechas imposibles (31/02) en lugar de moverlas a otro día.
  if (fecha.getUTCMonth() !== m - 1 || fecha.getUTCDate() !== d) return null;
  return fecha.toISOString().slice(0, 10);
}

// Admite 9:30, 09.30, 9h30, 9 h y tramos como «9:30 - 11:00» o «de 9:30 a 11:00».
export function leerHoras(valor) {
  const horas = [];
  for (const x of normal(valor).matchAll(/(\d{1,2})(?:\s*[:.h]\s*(\d{2}))?(?::\d{2})?/g)) {
    const h = Number(x[1]), min = Number(x[2] ?? 0);
    if (h < 24 && min < 60) horas.push(`${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`);
  }
  return [horas[0] ?? '', horas[1] ?? ''];
}

export function leerEnlace(valor) {
  const v = String(valor ?? '').trim();
  if (!v) return '';
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(v) ? v : `https://${v}`);
    return /^https?:$/.test(url.protocol) && url.hostname.includes('.') ? url.href : '';
  } catch { return ''; }
}

/* ---------- Filas ---------- */

// Las columnas se buscan por su encabezado, así que se pueden reordenar o añadir.
const COLUMNAS = {
  fecha: ['fecha', 'fecha inicio', 'fecha de inicio', 'dia'],
  hasta: ['fecha fin', 'fecha de fin', 'fecha final', 'hasta'],
  hora: ['hora', 'hora inicio', 'hora de inicio', 'horario'],
  fin: ['hora fin', 'hora de fin', 'hora final', 'fin'],
  titulo: ['titulo', 'actividad', 'nombre'],
  lugar: ['lugar', 'sala', 'ubicacion', 'espacio'],
  categoria: ['categoria', 'tipo'],
  descripcion: ['descripcion', 'detalles', 'informacion'],
  enlace: ['enlace', 'url', 'web', 'link'],
  motivo: ['motivo'],
};

function columnas(encabezados) {
  const nombres = encabezados.map(normal);
  const pos = {};
  for (const [campo, alias] of Object.entries(COLUMNAS)) pos[campo] = nombres.findIndex(n => alias.includes(n));
  return pos;
}

export function leerActividades(filas) {
  let pos = columnas(filas[0] ?? []);
  // Encabezados irreconocibles: se aplica el orden original de la hoja.
  if (pos.fecha < 0 || pos.titulo < 0) pos = { fecha: 0, hora: 1, titulo: 2, lugar: 3, categoria: 4, descripcion: 5 };
  const actividades = [], descartadas = [];
  filas.slice(1).forEach((fila, i) => {
    const celda = campo => (fila[pos[campo]] ?? '').trim();
    if (!fila.some(c => c.trim())) return;
    const dia = leerFecha(celda('fecha')), titulo = celda('titulo');
    if (!dia || !titulo) {
      descartadas.push({ fila: i + 2, motivo: dia ? 'falta el título' : `fecha no válida («${celda('fecha')}»)` });
      return;
    }
    const [hora, tramo] = leerHoras(celda('hora'));
    const hasta = leerFecha(celda('hasta'));
    actividades.push({
      dia,
      hasta: hasta && hasta > dia ? hasta : dia,
      hora,
      fin: hora ? leerHoras(celda('fin'))[0] || tramo : '',
      titulo,
      lugar: celda('lugar'),
      categoria: celda('categoria').replace(/\s+/g, ' '),
      descripcion: celda('descripcion'),
      enlace: leerEnlace(celda('enlace')),
    });
  });
  actividades.sort((a, b) => a.dia.localeCompare(b.dia) || a.hora.localeCompare(b.hora) || a.titulo.localeCompare(b.titulo, 'es'));
  return { actividades, descartadas };
}

// Devuelve { '2026-12-25': 'Navidad' }. Si la pestaña no existe, Google responde con
// la primera de la hoja: la columna «Motivo» es lo que confirma que es la buena.
export function leerNoLectivos(filas) {
  const pos = columnas(filas[0] ?? []), dias = {};
  if (pos.fecha < 0 || pos.motivo < 0) return dias;
  for (const fila of filas.slice(1)) {
    const desde = leerFecha(fila[pos.fecha]);
    if (!desde) continue;
    const hasta = leerFecha(fila[pos.hasta]) ?? desde;
    for (let d = desde, n = 0; d <= hasta && n < 366; d = sumarDias(d, 1), n++) dias[d] = (fila[pos.motivo] ?? '').trim();
  }
  return dias;
}

/* ---------- Fechas ---------- */

export const aFecha = dia => new Date(`${dia}T00:00:00Z`);
export function sumarDias(dia, n) {
  const f = aFecha(dia);
  f.setUTCDate(f.getUTCDate() + n);
  return f.toISOString().slice(0, 10);
}
// Mismo día de otro mes, o el último si ese mes es más corto.
export function sumarMeses(dia, n) {
  const [a, m, d] = dia.split('-').map(Number);
  const ultimo = new Date(Date.UTC(a, m + n, 0)).getUTCDate();
  return new Date(Date.UTC(a, m - 1 + n, Math.min(d, ultimo))).toISOString().slice(0, 10);
}
export const diaSemana = dia => (aFecha(dia).getUTCDay() + 6) % 7; // lunes = 0

export function semanasDelMes(mes) {
  const primero = `${mes}-01`, ultimo = sumarDias(sumarMeses(primero, 1), -1);
  const semanas = [];
  for (let d = sumarDias(primero, -diaSemana(primero)); d <= ultimo; d = sumarDias(d, 7)) {
    semanas.push(Array.from({ length: 7 }, (_, i) => sumarDias(d, i)));
  }
  return semanas;
}

const partes = new Intl.DateTimeFormat('en-GB', {
  timeZone: ZONA, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
});
// Fecha y hora de Granada, esté donde esté quien consulta la agenda.
export function enGranada(fecha = new Date()) {
  const p = Object.fromEntries(partes.formatToParts(fecha).map(x => [x.type, x.value]));
  return { dia: `${p.year}-${p.month}-${p.day}`, hora: `${p.hour}:${p.minute}` };
}
function aUtc(dia, hora) {
  const buscada = Date.parse(`${dia}T${hora}:00Z`);
  const { dia: d, hora: h } = enGranada(new Date(buscada));
  return new Date(buscada - (Date.parse(`${d}T${h}:00Z`) - buscada));
}

/* ---------- Exportar a calendarios ---------- */

const compacta = dia => dia.replaceAll('-', '');
const instante = f => f.toISOString().replace(/[-:]|\.\d{3}/g, '');

function horario(ev) {
  if (!ev.hora) return null;
  // «22:00 a 01:00» termina al día siguiente.
  const cruza = ev.fin && ev.fin <= ev.hora && ev.hasta === ev.dia;
  return { inicio: ev.hora, diaFin: cruza ? sumarDias(ev.dia, 1) : ev.hasta, fin: ev.fin };
}

export function enlaceGoogle(ev) {
  const h = horario(ev);
  const t = (dia, hora) => `${compacta(dia)}T${hora.replace(':', '')}00`;
  const fechas = h
    ? `${t(ev.dia, h.inicio)}/${t(h.diaFin, h.fin || h.inicio)}`
    : `${compacta(ev.dia)}/${compacta(sumarDias(ev.hasta, 1))}`;
  const q = new URLSearchParams({ action: 'TEMPLATE', text: ev.titulo, dates: fechas, ctz: ZONA });
  if (ev.lugar) q.set('location', ev.lugar);
  const detalles = [ev.descripcion, ev.enlace].filter(Boolean).join('\n\n');
  if (detalles) q.set('details', detalles);
  return `https://calendar.google.com/calendar/render?${q}`;
}

const textoIcs = s => s.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');

// El identificador depende solo del día y el título: si cambia la hora o el lugar,
// los calendarios suscritos actualizan la actividad en vez de crear otra.
function identificador(ev, repetida = 0) {
  let huella = 5381;
  for (const c of normal(ev.titulo)) huella = (huella * 33 ^ c.codePointAt(0)) >>> 0;
  return `${compacta(ev.dia)}-${huella.toString(36)}${repetida ? `-${repetida + 1}` : ''}@polisociolab.github.io`;
}

function eventoIcs(ev, uid, ahora) {
  const h = horario(ev);
  return [
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${instante(ahora)}`,
    h ? `DTSTART:${instante(aUtc(ev.dia, h.inicio))}` : `DTSTART;VALUE=DATE:${compacta(ev.dia)}`,
    h ? h.fin && `DTEND:${instante(aUtc(h.diaFin, h.fin))}` : `DTEND;VALUE=DATE:${compacta(sumarDias(ev.hasta, 1))}`,
    `SUMMARY:${textoIcs(ev.titulo)}`,
    ev.lugar && `LOCATION:${textoIcs(ev.lugar)}`,
    ev.descripcion && `DESCRIPTION:${textoIcs(ev.descripcion)}`,
    ev.categoria && `CATEGORIES:${textoIcs(ev.categoria)}`,
    ev.enlace && `URL:${ev.enlace}`,
    'END:VEVENT',
  ];
}

const calendario = lineas => ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//PoliSocioLAB//Agenda//ES', ...lineas, 'END:VCALENDAR']
  .filter(Boolean).map(plegar).join('\r\n') + '\r\n';

// Una sola actividad, para «Añadir al calendario».
export const archivoIcs = (ev, ahora = new Date()) => calendario(eventoIcs(ev, identificador(ev), ahora));

// Todas las actividades, para la suscripción (scripts/generar-ics.mjs).
export function calendarioIcs(actividades, nombre, ahora = new Date()) {
  const vistas = new Map();
  return calendario([
    'METHOD:PUBLISH', `NAME:${textoIcs(nombre)}`, `X-WR-CALNAME:${textoIcs(nombre)}`, `X-WR-TIMEZONE:${ZONA}`,
    'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H',
    ...actividades.flatMap(ev => {
      const uid = identificador(ev), n = vistas.get(uid) ?? 0;
      vistas.set(uid, n + 1);
      return eventoIcs(ev, identificador(ev, n), ahora);
    }),
  ]);
}

// El formato limita cada línea a 75 octetos; las siguientes empiezan por un espacio.
function plegar(linea) {
  const octetos = new TextEncoder();
  let salida = '', largo = 0;
  for (const c of linea) {
    const n = octetos.encode(c).length;
    if (largo + n > 74) { salida += '\r\n '; largo = 1; }
    salida += c; largo += n;
  }
  return salida;
}
