import { HOJA, NO_LECTIVOS, COLORES } from './config.js';
import {
  direccionesCsv, direccionesNoLectivos, leerCsv, leerActividades, leerNoLectivos,
  sumarDias, sumarMeses, diaSemana, semanasDelMes, aFecha, enGranada, normal, enlaceGoogle, archivoIcs,
} from './datos.js';
import { initDecemberEasterEgg } from './nevada.js';

const COPIA = 'agenda-copia';
const REFRESCO = 5 * 60 * 1000;
const ESPERA = 12000;
const MAX_POR_DIA = 3;
const MAX_PROXIMAS = 4;

const $ = id => document.getElementById(id);
const parametros = new URLSearchParams(location.search);
const incrustada = parametros.has('incrustada');

/* ---------- DOM y textos ---------- */

function h(etiqueta, atributos, ...hijos) {
  const el = document.createElement(etiqueta);
  for (const [k, v] of Object.entries(atributos ?? {})) {
    if (v === false || v == null) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...hijos.flat().filter(Boolean));
  return el;
}

function icono(nombre) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const uso = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  svg.setAttribute('aria-hidden', 'true');
  uso.setAttribute('href', `#i-${nombre}`);
  svg.append(uso);
  return svg;
}

const formato = opciones => {
  const f = new Intl.DateTimeFormat('es-ES', { timeZone: 'UTC', ...opciones });
  return dia => f.format(aFecha(dia));
};
const mayuscula = s => s.charAt(0).toUpperCase() + s.slice(1);
const mesLargo = formato({ month: 'long' });
const semanaLargo = formato({ weekday: 'long' });
const semanaCorto = formato({ weekday: 'short' });
const numero = dia => Number(dia.slice(8));
const nombreMes = mes => `${mayuscula(mesLargo(`${mes}-01`))} ${mes.slice(0, 4)}`;
const nombreDia = dia => {
  const anio = dia.slice(0, 4) === estado.hoy.slice(0, 4) ? '' : ` de ${dia.slice(0, 4)}`;
  return `${mayuscula(semanaLargo(dia))} ${numero(dia)} de ${mesLargo(dia)}${anio}`;
};
const cuantas = n => (n === 1 ? '1 actividad' : `${n} actividades`);
const horario = ev => (ev.hora ? ev.hora + (ev.fin ? `–${ev.fin}` : '') : 'Todo el día');

/* ---------- Categorías ---------- */

const FIJOS = new Map(Object.entries(COLORES).map(([nombre, color]) => [normal(nombre), color]));
const ORDEN = [...FIJOS.keys()];
const OTROS = [['#0a5f86', '#7cc7ee'], ['#3d6b14', '#a8d67a'], ['#8a3324', '#f3a797'], ['#8c2f86', '#eba6e4'], ['#4f5a22', '#c9d389']];

function colorear(el, categoria) {
  const clave = normal(categoria);
  let color = FIJOS.get(clave);
  if (!color && clave) {
    let suma = 0;
    for (const c of clave) suma = (suma * 31 + c.codePointAt(0)) >>> 0;
    color = OTROS[suma % OTROS.length];
  }
  const [claro, oscuro] = color ?? ['#4c525c', '#b4bdcb'];
  el.style.setProperty('--c', `light-dark(${claro}, ${oscuro})`);
  return el;
}

/* ---------- Estado ---------- */

const estado = {
  hoy: enGranada().dia,
  dia: '',
  mes: '',
  vista: parametros.get('vista') === 'lista' ? 'lista' : 'mes',
  categorias: new Map(parametros.getAll('categoria').filter(c => c.trim()).map(c => [normal(c), c.trim()])),
  actividades: [],
  noLectivos: {},
  cargado: false,
  ultima: 0,
};
// Una web que incrusta la agenda con una categoría concreta muestra solo esa.
const filtroFijo = incrustada && estado.categorias.size > 0;

const pedido = parametros.get('dia') ?? '';
estado.dia = /^\d{4}-\d{2}-\d{2}$/.test(pedido) && !Number.isNaN(aFecha(pedido).getTime()) ? pedido : estado.hoy;
estado.mes = estado.dia.slice(0, 7);

const visibles = () => (estado.categorias.size
  ? estado.actividades.filter(ev => estado.categorias.has(normal(ev.categoria)))
  : estado.actividades);
const delDia = (lista, dia) => lista.filter(ev => ev.dia <= dia && ev.hasta >= dia)
  .sort((a, b) => a.hora.localeCompare(b.hora));
const delMes = (lista, mes) => lista.filter(ev => ev.dia.slice(0, 7) <= mes && ev.hasta.slice(0, 7) >= mes);

function direccion(base = location.href) {
  const url = new URL(base);
  url.hash = '';
  const q = new URLSearchParams();
  if (incrustada && base === location.href) for (const k of ['incrustada', 'tema']) if (parametros.has(k)) q.set(k, parametros.get(k));
  if (estado.dia !== estado.hoy) q.set('dia', estado.dia);
  if (estado.vista === 'lista') q.set('vista', 'lista');
  for (const nombre of estado.categorias.values()) q.append('categoria', nombre);
  url.search = q;
  return url.href;
}

/* ---------- Piezas ---------- */

// Convierte en enlaces las direcciones web escritas dentro de la descripción.
function conEnlaces(texto) {
  return texto.split(/(https?:\/\/[^\s<>"]*[^\s<>".,;:!?)\]»”])/).map((trozo, i) => (
    i % 2 ? h('a', { href: trozo, target: '_blank', rel: 'noopener' }, trozo.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')) : trozo
  ));
}

function descargarIcs(ev) {
  const url = URL.createObjectURL(new Blob([archivoIcs(ev)], { type: 'text/calendar;charset=utf-8' }));
  const nombre = normal(ev.titulo).replace(/[^a-z\d]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'actividad';
  h('a', { href: url, download: `${nombre}.ics` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function ficha(ev, nivel) {
  const pasada = ev.hasta < estado.hoy;
  return h('article', { class: 'ficha' },
    h('div', { class: 'ficha-alto' },
      h('span', { class: 'hora' }, horario(ev)),
      ev.categoria && colorear(h('span', { class: 'etiqueta' }, ev.categoria), ev.categoria)),
    h(nivel, {}, ev.titulo),
    ev.hasta !== ev.dia && h('p', { class: 'tramo' }, `Del ${numero(ev.dia)} de ${mesLargo(ev.dia)} al ${numero(ev.hasta)} de ${mesLargo(ev.hasta)}`),
    ev.lugar && h('p', { class: 'lugar' }, icono('lugar'), h('span', {}, ev.lugar)),
    ev.descripcion && h('p', { class: 'descripcion' }, conEnlaces(ev.descripcion)),
    ev.enlace && h('p', {}, h('a', { href: ev.enlace, target: '_blank', rel: 'noopener', 'aria-label': `Más información sobre ${ev.titulo}` }, 'Más información')),
    !pasada && h('details', { class: 'anadir' },
      h('summary', {}, icono('anadir'), 'Añadir al calendario'),
      h('div', { class: 'opciones' },
        h('a', { class: 'boton', href: enlaceGoogle(ev), target: '_blank', rel: 'noopener' }, 'Google Calendar'),
        h('button', { type: 'button', class: 'boton', onclick: () => descargarIcs(ev) }, 'Apple, Outlook y otros'))));
}

function botonCompartir() {
  if (incrustada) return null;
  const boton = h('button', { type: 'button', class: 'boton icono', 'aria-label': 'Copiar el enlace a este día', title: 'Copiar el enlace a este día' }, icono('enlace'));
  boton.addEventListener('click', async () => {
    const url = new URL(direccion());
    url.searchParams.set('dia', estado.dia);
    try {
      await navigator.clipboard.writeText(url.href);
      boton.replaceChildren(icono('hecho'));
      anunciar('Enlace copiado');
      boton.title = 'Enlace copiado';
      setTimeout(() => {
        boton.replaceChildren(icono('enlace'));
        boton.title = 'Copiar el enlace a este día';
      }, 2000);
    } catch {
      prompt('Copia el enlace a este día:', url.href);
    }
  });
  return boton;
}

/* ---------- Pintado ---------- */

function pintarFiltros() {
  // Solo las categorías con actividades a la vista, más las elegidas (para poder quitarlas).
  const nombres = new Map(estado.categorias);
  const aLaVista = estado.vista === 'lista' ? [`${estado.mes}-01`, `${estado.mes}-31`] : (s => [s[0][0], s.at(-1)[6]])(semanasDelMes(estado.mes));
  for (const ev of estado.actividades) if (ev.dia <= aLaVista[1] && ev.hasta >= aLaVista[0] && ev.categoria && !nombres.has(normal(ev.categoria))) nombres.set(normal(ev.categoria), ev.categoria);
  const puesto = clave => (ORDEN.indexOf(clave) + 1 || ORDEN.length + 1);
  const claves = [...nombres.keys()].sort((a, b) => puesto(a) - puesto(b) || a.localeCompare(b));
  const caja = $('filtros');
  const foco = caja.contains(document.activeElement) ? document.activeElement.dataset.clave : null;
  caja.hidden = filtroFijo || (claves.length < 2 && !estado.categorias.size);
  caja.replaceChildren(
    h('button', { type: 'button', class: 'filtro', 'data-clave': '', 'aria-pressed': String(!estado.categorias.size) }, 'Todas'),
    ...claves.map(clave => colorear(
      h('button', { type: 'button', class: 'filtro', 'data-clave': clave, 'data-nombre': nombres.get(clave), 'aria-pressed': String(estado.categorias.has(clave)) }, h('i'), nombres.get(clave)),
      nombres.get(clave))));
  if (foco !== null) [...caja.children].find(b => b.dataset.clave === foco)?.focus();
}

function pintarCalendario(lista) {
  const caja = $('calendario');
  const teniaFoco = caja.contains(document.activeElement);
  const semanas = semanasDelMes(estado.mes);
  const finde = semanas.some(s => delDia(lista, s[5]).length || delDia(lista, s[6]).length);
  // La Facultad cierra en fin de semana: esas columnas se estrechan si están vacías.
  caja.classList.toggle('finde-vacio', !finde);

  const celda = dia => {
    const eventos = delDia(lista, dia);
    const fuera = !dia.startsWith(estado.mes);
    const noLectivo = dia in estado.noLectivos;
    const motivo = noLectivo ? estado.noLectivos[dia] || 'No lectivo' : '';
    const clases = ['dia', fuera && 'fuera', dia === estado.hoy && 'hoy', dia < estado.hoy && 'pasado', (noLectivo || diaSemana(dia) > 4) && 'cerrado', noLectivo && 'festivo'];
    const corta = eventos.length > MAX_POR_DIA ? MAX_POR_DIA - 1 : MAX_POR_DIA;
    const descripcion = [nombreDia(dia), noLectivo && `día no lectivo${estado.noLectivos[dia] ? `: ${estado.noLectivos[dia]}` : ''}`, eventos.length && cuantas(eventos.length)]
      .filter(Boolean).join(', ') + (eventos.length ? `: ${eventos.map(ev => `${horario(ev)} ${ev.titulo}`).join('; ')}` : '');
    return h('div', { role: 'gridcell', 'aria-selected': String(dia === estado.dia) },
      h('button', {
        type: 'button', class: clases.filter(Boolean).join(' '), 'data-dia': dia, 'aria-label': descripcion,
        tabindex: dia === estado.dia ? '0' : '-1', 'aria-current': dia === estado.hoy && 'date',
      },
      h('span', { class: 'numero' }, String(numero(dia))),
      // En un periodo de varios días, el motivo se escribe al empezar y cada lunes.
      motivo && (diaSemana(dia) === 0 || estado.noLectivos[sumarDias(dia, -1)] !== estado.noLectivos[dia]) && h('span', { class: 'motivo' }, motivo),
      eventos.slice(0, corta).map(ev => colorear(h('span', { class: 'evento' }, h('span', {}, ev.hora && h('b', {}, ev.hora), ev.hora && ' ', ev.titulo)), ev.categoria)),
      eventos.length > corta && h('span', { class: 'mas' }, `y ${eventos.length - corta} más`),
      eventos.length && h('span', { class: 'puntos' }, eventos.slice(0, 4).map(ev => colorear(h('i'), ev.categoria)))));
  };

  caja.replaceChildren(
    h('div', { role: 'row', class: 'fila dias' }, semanas[0].map(d => h('div', { role: 'columnheader', 'aria-label': semanaLargo(d) }, mayuscula(semanaCorto(d).replace('.', ''))))),
    ...semanas.map(s => h('div', { role: 'row', class: 'fila' }, s.map(celda))));
  if (teniaFoco) caja.querySelector('[tabindex="0"]')?.focus({ preventScroll: true });
}

function sinActividades(texto) {
  const siguiente = visibles().find(ev => ev.dia > (estado.vista === 'lista' ? `${estado.mes}-31` : estado.hoy));
  return h('div', { class: 'vacio' }, h('p', {}, texto),
    estado.vista === 'lista' && siguiente && h('button', { type: 'button', class: 'boton', onclick: () => irA(siguiente.dia) },
      `Ir a ${mesLargo(siguiente.dia)}`));
}

function pintarPanel(lista) {
  const panel = $('panel');
  if (!estado.cargado) {
    panel.replaceChildren(h('div', { class: 'panel-alto' }, h('h2', {}, nombreDia(estado.dia))),
      h('div', { class: 'esqueleto', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')));
    return;
  }
  const eventos = delDia(lista, estado.dia);
  const { hora } = enGranada();
  const proximas = lista.filter(ev => ev.dia !== estado.dia
    && (ev.dia > estado.hoy || (ev.dia === estado.hoy && (!ev.hora || (ev.fin || ev.hora) >= hora)))).slice(0, MAX_PROXIMAS);
  const motivo = estado.dia in estado.noLectivos ? `Día no lectivo${estado.noLectivos[estado.dia] ? `: ${estado.noLectivos[estado.dia]}` : ''}` : '';

  panel.replaceChildren(
    h('section', { 'aria-labelledby': 'panelDia' },
      h('div', { class: 'panel-alto' }, h('h2', { id: 'panelDia' }, nombreDia(estado.dia)), botonCompartir()),
      motivo && h('p', { class: 'no-lectivo' }, motivo),
      eventos.length ? eventos.map(ev => ficha(ev, 'h3'))
        : h('p', { class: 'nada' }, estado.categorias.size ? 'No hay actividades de esta selección.' : 'No hay actividades.')),
    proximas.length ? h('section', { class: 'proximas', 'aria-labelledby': 'panelProximas' },
      h('h2', { id: 'panelProximas' }, 'Próximas actividades'),
      h('ul', {}, proximas.map(ev => h('li', {},
        colorear(h('button', { type: 'button', onclick: () => irA(ev.dia, true) },
          h('span', { class: 'cuando' }, h('b', {}, String(numero(ev.dia))), ' ', formato({ month: 'short' })(ev.dia).replace('.', '')),
          h('span', { class: 'que' }, h('strong', {}, ev.titulo), ' ', h('span', {}, [mayuscula(semanaLargo(ev.dia)), ev.hora].filter(Boolean).join(', ')))), ev.categoria))))) : '');
}

function pintarLista(lista) {
  const caja = $('lista');
  const dias = semanasDelMes(estado.mes).flat().filter(d => d.startsWith(estado.mes));
  const conAlgo = dias.map(d => [d, delDia(lista, d).filter(ev => ev.dia === d || d === `${estado.mes}-01`)]).filter(([, e]) => e.length);
  if (!estado.cargado) { caja.replaceChildren(h('div', { class: 'esqueleto', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'))); return; }
  caja.replaceChildren(...(conAlgo.length
    ? conAlgo.map(([dia, eventos]) => h('section', { class: ['jornada', dia === estado.hoy && 'hoy'].filter(Boolean).join(' '), 'aria-label': nombreDia(dia) },
      h('h2', {}, nombreDia(dia), dia === estado.hoy && h('span', { class: 'marca-hoy' }, 'Hoy')),
      h('div', {}, eventos.map(ev => ficha(ev, 'h3')))))
    : [h('div', { class: 'jornada' }, sinActividades(`No hay actividades en ${mesLargo(`${estado.mes}-01`)} de ${estado.mes.slice(0, 4)}${estado.categorias.size ? ' de esta selección' : ''}.`))]));
}

function pintar() {
  const lista = visibles();
  const titulo = nombreMes(estado.mes);
  $('mes').textContent = titulo;
  document.title = `${titulo} | Agenda de la Facultad de Ciencias Políticas y Sociología (UGR)`;
  const n = delMes(lista, estado.mes).length;
  if (estado.cargado) anunciar(n ? cuantas(n) : 'Sin actividades');
  const enLista = estado.vista === 'lista';
  $('tablero').hidden = enLista;
  $('lista').hidden = !enLista;
  $('vMes').setAttribute('aria-pressed', String(!enLista));
  $('vLista').setAttribute('aria-pressed', String(enLista));
  pintarFiltros();
  if (enLista) pintarLista(lista);
  else { pintarCalendario(lista); pintarPanel(lista); }
  $('completa').href = direccion(new URL('./', location.href).href);
  try { history.replaceState(null, '', direccion()); } catch { /* Algunos navegadores limitan los cambios seguidos. */ }
}

let restaurar;
function anunciar(texto) {
  clearTimeout(restaurar);
  const p = $('estado');
  if (texto === 'Enlace copiado') {
    const previo = p.textContent;
    restaurar = setTimeout(() => { p.textContent = previo; }, 2000);
  }
  if (p.textContent !== texto) p.textContent = texto;
}

/* ---------- Navegación ---------- */

function irA(dia, enfocar = false) {
  estado.dia = dia;
  estado.mes = dia.slice(0, 7);
  pintar();
  if (enfocar) $('calendario').querySelector('[tabindex="0"]')?.focus({ preventScroll: true });
}

function cambiarMes(n) {
  const mes = sumarMeses(`${estado.mes}-01`, n).slice(0, 7);
  irA(estado.hoy.startsWith(mes) ? estado.hoy : `${mes}-01`);
}

$('anterior').addEventListener('click', () => cambiarMes(-1));
$('siguiente').addEventListener('click', () => cambiarMes(1));
$('hoy').addEventListener('click', () => irA(estado.hoy));
for (const [id, vista] of [['vMes', 'mes'], ['vLista', 'lista']]) {
  $(id).addEventListener('click', () => { estado.vista = vista; pintar(); });
}

$('filtros').addEventListener('click', ev => {
  const boton = ev.target.closest('button');
  if (!boton) return;
  const { clave, nombre } = boton.dataset;
  if (!clave) estado.categorias.clear();
  else if (!estado.categorias.delete(clave)) estado.categorias.set(clave, nombre);
  pintar();
});

$('calendario').addEventListener('click', ev => {
  const boton = ev.target.closest('.dia');
  if (!boton) return;
  irA(boton.dataset.dia);
  // En pantallas estrechas el detalle queda debajo: se acerca lo justo para verlo.
  if (!incrustada && matchMedia('(max-width: 60.99rem)').matches) {
    $('panel').scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
});

$('calendario').addEventListener('keydown', ev => {
  if (ev.altKey || ev.ctrlKey || ev.metaKey || !ev.target.closest('.dia')) return;
  const d = estado.dia;
  const destino = {
    ArrowLeft: () => sumarDias(d, -1),
    ArrowRight: () => sumarDias(d, 1),
    ArrowUp: () => sumarDias(d, -7),
    ArrowDown: () => sumarDias(d, 7),
    Home: () => sumarDias(d, -diaSemana(d)),
    End: () => sumarDias(d, 6 - diaSemana(d)),
    PageUp: () => sumarMeses(d, -1),
    PageDown: () => sumarMeses(d, 1),
  }[ev.key];
  if (!destino) return;
  ev.preventDefault();
  irA(destino(), true);
});

/* ---------- Suscripción ---------- */

{
  const ics = new URL('agenda.ics', document.querySelector('link[rel="canonical"]').href).href;
  const webcal = ics.replace(/^https?:/, 'webcal:');
  $('susApple').href = webcal;
  $('susGoogle').href = `https://calendar.google.com/calendar/render?${new URLSearchParams({ cid: webcal })}`;
  $('susOutlook').href = `https://outlook.office.com/calendar/0/addfromweb?${new URLSearchParams({ url: ics, name: 'Agenda de la Facultad' })}`;
  $('susDireccion').value = ics;
  $('susDireccion').addEventListener('focus', ev => ev.target.select());

  const boton = $('susCopiar');
  boton.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(ics);
      boton.textContent = 'Copiada';
      setTimeout(() => { boton.textContent = 'Copiar'; }, 2000);
    } catch { $('susDireccion').focus(); }
  });

  // Se abre bajo el botón, sin salirse de la pantalla.
  const caja = $('suscripcion');
  const colocar = () => {
    const b = $('suscribir').getBoundingClientRect(), margen = 12;
    const izquierda = Math.min(b.left, document.documentElement.clientWidth - caja.offsetWidth - margen);
    caja.style.left = `${Math.max(margen, izquierda) + scrollX}px`;
    caja.style.top = `${b.bottom + 8 + scrollY}px`;
  };
  caja.addEventListener('toggle', ev => {
    if (ev.newState === 'open') { colocar(); addEventListener('resize', colocar); } else removeEventListener('resize', colocar);
  });
}

/* ---------- Carga ---------- */

async function descargar(direcciones) {
  let error = new Error('Sin dirección');
  for (const url of direcciones) {
    try {
      const r = await fetch(url, { cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(ESPERA) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const texto = await r.text();
      if (/^\s*</.test(texto)) throw new Error('La hoja no es pública');
      return leerCsv(texto);
    } catch (e) { error = e; }
  }
  throw error;
}

function leerCopia() {
  try {
    const copia = JSON.parse(localStorage.getItem(COPIA));
    return copia?.hoja === HOJA && Array.isArray(copia.actividades) ? copia : null;
  } catch { return null; }
}

let cargando = false;
async function cargar() {
  if (cargando) return;
  cargando = true;
  $('reintentar').disabled = true;
  if (!estado.cargado) $('estado').textContent = 'Cargando actividades…';
  try {
    const [filas, noLectivos] = await Promise.all([
      descargar(direccionesCsv(HOJA)),
      descargar(direccionesNoLectivos(NO_LECTIVOS, HOJA)).then(leerNoLectivos).catch(() => null),
    ]);
    const { actividades, descartadas } = leerActividades(filas);
    for (const { fila, motivo } of descartadas) console.warn(`Agenda: la fila ${fila} de la hoja no se muestra: ${motivo}.`);
    estado.actividades = actividades;
    if (noLectivos) estado.noLectivos = noLectivos;
    estado.cargado = true;
    estado.ultima = Date.now();
    $('aviso').hidden = true;
    try {
      localStorage.setItem(COPIA, JSON.stringify({ hoja: HOJA, fecha: estado.ultima, actividades, noLectivos: estado.noLectivos }));
    } catch { /* Sin almacenamiento, la agenda funciona igual. */ }
    pintar();
  } catch (e) {
    console.error('Agenda: no se ha podido leer la hoja.', e);
    const copia = estado.cargado && (estado.ultima || leerCopia()?.fecha);
    $('avisoTexto').textContent = copia
      ? `No se ha podido actualizar la agenda. Estas actividades son las del ${new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(copia)}.`
      : 'No se han podido cargar las actividades. Comprueba la conexión y vuelve a intentarlo.';
    $('aviso').hidden = false;
    if (!estado.cargado) {
      $('estado').textContent = '';
      $('panel').replaceChildren();
      $('lista').replaceChildren();
    }
  } finally {
    cargando = false;
    $('reintentar').disabled = false;
  }
}

$('reintentar').addEventListener('click', cargar);
addEventListener('online', cargar);

// Al volver a la pestaña: datos recientes y, si ha cambiado el día, el «hoy» correcto.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  const { dia } = enGranada();
  if (dia !== estado.hoy) {
    const seguiaHoy = estado.dia === estado.hoy;
    estado.hoy = dia;
    if (seguiaHoy) irA(dia); else pintar();
  }
  if (Date.now() - estado.ultima > REFRESCO) cargar();
});

// La web que incrusta la agenda ajusta la altura del marco (embed.js).
if (incrustada && parent !== window) {
  for (const a of document.querySelectorAll('a[href]')) a.target = '_blank';
  new ResizeObserver(() => {
    parent.postMessage({ tipo: 'agenda-altura', altura: Math.ceil(document.body.getBoundingClientRect().height) }, '*');
  }).observe(document.body);
}

// La última copia se ve al instante mientras llega la hoja.
const copia = leerCopia();
if (copia) {
  estado.actividades = copia.actividades;
  estado.noLectivos = copia.noLectivos ?? {};
  estado.cargado = true;
}
pintar();
cargar();
if (!incrustada) initDecemberEasterEgg();
