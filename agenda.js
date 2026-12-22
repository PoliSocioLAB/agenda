import { HOJA, CIERRES, COLORES } from './config.js?v=5';
import {
  direccionesCsv, leerCsv, leerActividades, leerCierres,
  sumarDias, sumarMeses, diaSemana, semanaDe, semanasDelMes, tramosDeSemana, colocarPorHoras, estaCerrado, aFecha, enGranada, normal, enlaceGoogle, archivoIcs, clave as claveDe, buscarActividad, rutaActividad,
} from './datos.js?v=5';
import { initDecemberEasterEgg } from './nevada.js?v=5';

const COPIA = 'agenda-copia';
const REFRESCO = 5 * 60 * 1000;
const ESPERA = 12000;
const MAX_EN_PAPEL = 3;
const MAX_PROXIMAS = 4;
// Horas que muestran siempre la semana y el día; se amplían si una actividad queda fuera.
const HORAS = [8, 21];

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
const mesCorto = formato({ month: 'short' });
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
const OTROS = [['#0A7585', '#6FD6E6'], ['#5B7300', '#C3DC5A'], ['#8A5527', '#E8B88A'], ['#9A2FB0', '#E9A0F7'], ['#4A6078', '#B0C4DA']];

// Blanca si contrasta al menos 4,5:1 con el fondo; si no, oscura.
function letraSobre(fondo) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(fondo.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05) >= 4.5 ? '#fff' : '#171B20';
}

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
  el.style.setProperty('--relleno', claro);
  el.style.setProperty('--letra', letraSobre(claro));
  return el;
}

/* ---------- Estado ---------- */

const estado = {
  hoy: enGranada().dia,
  dia: '',
  mes: '',
  vista: '',
  categorias: new Map(parametros.getAll('categoria').filter(c => c.trim()).map(c => [normal(c), c.trim()])),
  actividades: [],
  cierres: null,
  cargado: false,
  ultima: 0,
  abierta: null,
};
// En pantallas estrechas la agenda empieza en la lista, donde cada actividad se lee entera.
const estrecha = matchMedia('(max-width: 44.99rem)');
const vistaInicial = () => (estrecha.matches ? 'lista' : 'mes');
const VISTAS = { dia: 'vDia', semana: 'vSemana', mes: 'vMes', lista: 'vLista' };
let vistaElegida = Object.hasOwn(VISTAS, parametros.get('vista') ?? '');
estado.vista = vistaElegida ? parametros.get('vista') : vistaInicial();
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
const cerrado = dia => estaCerrado(dia, estado.cierres);
const delMes = (lista, mes) => lista.filter(ev => ev.dia.slice(0, 7) <= mes && ev.hasta.slice(0, 7) >= mes);
const porHoras = () => estado.vista === 'dia' || estado.vista === 'semana';
// Días de la vista de horas.
const diasVisibles = () => (estado.vista === 'dia' ? [estado.dia] : semanaDe(estado.dia));

// «21–27 dic 2026», «28 dic – 3 ene 2027» o «Mar 22 dic 2026»: cabe en el sitio del mes.
function nombrePeriodo() {
  if (!porHoras()) return nombreMes(estado.mes);
  const dias = diasVisibles(), a = dias[0], b = dias.at(-1);
  const corto = dia => `${numero(dia)} ${mesCorto(dia).replace('.', '')}`;
  if (a === b) return `${mayuscula(semanaCorto(a).replace('.', ''))} ${corto(a)} ${a.slice(0, 4)}`;
  return `${a.slice(0, 7) === b.slice(0, 7) ? `${numero(a)}–` : `${corto(a)} – `}${corto(b)} ${b.slice(0, 4)}`;
}

function direccion(base = location.href) {
  const url = new URL(base);
  url.hash = '';
  const q = new URLSearchParams();
  if (incrustada && base === location.href) for (const k of ['incrustada', 'tema']) if (parametros.has(k)) q.set(k, parametros.get(k));
  if (estado.dia !== estado.hoy) q.set('dia', estado.dia);
  if (estado.vista !== vistaInicial()) q.set('vista', estado.vista);
  for (const nombre of estado.categorias.values()) q.append('categoria', nombre);
  if (estado.abierta && base === location.href) { q.set('dia', estado.abierta.dia); q.set('actividad', claveDe(estado.abierta.titulo)); }
  else if (pedida && base === location.href) q.set('actividad', pedida);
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
  h('a', { href: url, download: `${claveDe(ev.titulo)}.ics` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function ficha(ev, nivel) {
  const pasada = ev.hasta < estado.hoy;
  return h('article', { class: 'ficha' },
    h('div', { class: 'ficha-alto' },
      h('span', { class: 'hora' }, horario(ev)),
      ev.categoria && colorear(h('span', { class: 'etiqueta' }, ev.categoria), ev.categoria)),
    h(nivel, {}, h('button', { type: 'button', class: 'abrir', 'aria-haspopup': 'dialog', onclick: e => abrir(ev, e) }, ev.titulo)),
    ev.hasta !== ev.dia && h('p', {}, tramo(ev)),
    ev.lugar && h('p', { class: 'lugar' }, icono('lugar'), h('span', {}, ev.lugar)),
    ev.descripcion && h('p', { class: 'descripcion' }, conEnlaces(ev.descripcion)),
    ev.enlace && h('p', {}, h('a', { href: ev.enlace, target: '_blank', rel: 'noopener', 'aria-label': `Más información sobre ${ev.titulo}` }, 'Más información')),
    h('button', { type: 'button', class: 'accion', 'aria-haspopup': 'dialog', 'aria-label': `${pasada ? 'Compartir' : 'Añadir o compartir'}: ${ev.titulo}`, onclick: e => abrir(ev, e) },
      icono('compartir'), pasada ? 'Compartir' : 'Añadir o compartir'));
}

/* ---------- Ventana de una actividad ---------- */

const tramo = ev => `Del ${numero(ev.dia)}${ev.dia.slice(0, 7) === ev.hasta.slice(0, 7) ? '' : ` de ${mesLargo(ev.dia)}`} al ${numero(ev.hasta)} de ${mesLargo(ev.hasta)}`;
const cuando = ev => [ev.hasta === ev.dia ? nombreDia(ev.dia) : tramo(ev), ev.hora && horario(ev)].filter(Boolean).join(', ');

// El enlace compartido lleva siempre a la agenda completa, también desde una web que la incrusta.
const enlaceDe = ev => new URL(rutaActividad(ev), new URL('./', location.href)).href;

const ventana = h('dialog', { class: 'ventana', id: 'actividad', 'aria-labelledby': 'actividadTitulo' });
document.body.append(ventana);

function abrir(ev, evento) {
  const url = enlaceDe(ev);
  const texto = [ev.titulo, cuando(ev), ev.lugar].filter(Boolean).join('\n');
  const copiar = h('button', { type: 'button', class: 'boton' }, icono('enlace'), h('span', { role: 'status' }, 'Copiar enlace'));
  copiar.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(url);
      copiar.replaceChildren(icono('hecho'), h('span', { role: 'status' }, 'Enlace copiado'));
    } catch {
      // Una web que incrusta la agenda puede impedir copiar: el enlace queda a la vista y seleccionado.
      const campo = h('input', { class: 'campo', readonly: true, value: url, 'aria-label': 'Enlace a esta actividad' });
      copiar.replaceWith(campo);
      campo.select();
    }
  });
  ventana.replaceChildren(
    h('div', { class: 'ventana-alto' },
      ev.categoria ? colorear(h('span', { class: 'etiqueta' }, ev.categoria), ev.categoria) : h('span'),
      h('button', { type: 'button', class: 'boton icono cerrar', 'aria-label': 'Cerrar', onclick: () => ventana.close() }, icono('cerrar'))),
    h('div', { class: 'ventana-cuerpo' },
      h('h2', { id: 'actividadTitulo', tabindex: '-1', autofocus: true }, ev.titulo),
      h('p', { class: 'dato' }, icono('reloj'), h('span', {}, cuando(ev), !ev.hora && ev.hasta === ev.dia && ', todo el día')),
      ev.lugar && h('p', { class: 'dato' }, icono('lugar'), h('span', {}, ev.lugar)),
      ev.descripcion && h('p', { class: 'descripcion' }, conEnlaces(ev.descripcion)),
      ev.enlace && h('p', {}, h('a', { href: ev.enlace, target: '_blank', rel: 'noopener' }, 'Más información')),
      h('h3', {}, 'Compartir'),
      h('div', { class: 'opciones' },
        h('a', { class: 'boton', href: `https://wa.me/?${new URLSearchParams({ text: `${texto}\n${url}` })}`, target: '_blank', rel: 'noopener' }, 'WhatsApp'),
        h('a', { class: 'boton', href: `mailto:?subject=${encodeURIComponent(ev.titulo)}&body=${encodeURIComponent(`${texto}\n\n${url}`)}` }, 'Correo'),
        copiar,
        navigator.share && h('button', { type: 'button', class: 'boton', onclick: () => navigator.share({ title: ev.titulo, text: texto, url }).catch(() => {}) }, icono('compartir'), 'Más opciones')),
      ev.hasta >= estado.hoy && h('h3', {}, 'Añadir a mi calendario'),
      ev.hasta >= estado.hoy && h('div', { class: 'opciones' },
        h('a', { class: 'boton', href: enlaceGoogle(ev), target: '_blank', rel: 'noopener' }, 'Google Calendar'),
        h('button', { type: 'button', class: 'boton', onclick: () => descargarIcs(ev) }, 'Apple, Outlook y otros'))));
  estado.abierta = ev;
  if (!ventana.open) ventana.showModal();
  // Dentro de otra web el marco mide lo que la agenda entera: la ventana se abre junto al clic, no en su centro.
  if (incrustada && evento) {
    const y = evento.clientY || evento.currentTarget?.getBoundingClientRect().top || 0;
    ventana.style.marginTop = `${Math.max(12, Math.min(y - 80, innerHeight - ventana.offsetHeight - 12))}px`;
  }
  guardarDireccion();
}

// Enlace compartido: abre su actividad. Si ha cambiado de título o de fecha, se queda en su día.
let pedida = parametros.get('actividad');
function abrirPedida(definitivo) {
  if (!pedida) return;
  const ev = buscarActividad(estado.actividades, estado.dia, pedida);
  if (ev || definitivo) pedida = null;
  if (ev) abrir(ev);
  else if (definitivo) anunciar('Esa actividad ha cambiado o ya no está en la agenda', true);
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
  const dias = porHoras() ? diasVisibles() : semanasDelMes(estado.mes).flat();
  const aLaVista = estado.vista === 'lista' ? [`${estado.mes}-01`, `${estado.mes}-31`] : [dias[0], dias.at(-1)];
  for (const ev of estado.actividades) if (ev.dia <= aLaVista[1] && ev.hasta >= aLaVista[0] && ev.categoria && !nombres.has(normal(ev.categoria))) nombres.set(normal(ev.categoria), ev.categoria);
  const puesto = clave => (ORDEN.indexOf(clave) + 1 || ORDEN.length + 1);
  const claves = [...nombres.keys()].sort((a, b) => puesto(a) - puesto(b) || a.localeCompare(b));
  const caja = $('filtros');
  const foco = caja.contains(document.activeElement) ? document.activeElement.dataset.clave : null;
  // Sin nada que elegir se oculta, pero guarda su sitio para que el calendario no cambie de tamaño.
  caja.hidden = filtroFijo;
  caja.classList.toggle('sin-opciones', claves.length < 2 && !estado.categorias.size);
  caja.replaceChildren(
    h('button', { type: 'button', class: 'filtro', 'data-clave': '', 'aria-pressed': String(!estado.categorias.size) }, 'Todas'),
    ...claves.map(clave => colorear(
      h('button', { type: 'button', class: 'filtro', 'data-clave': clave, 'data-nombre': nombres.get(clave), 'aria-pressed': String(estado.categorias.has(clave)) }, h('i'), nombres.get(clave)),
      nombres.get(clave))));
  if (foco !== null) [...caja.children].find(b => b.dataset.clave === foco)?.focus();
}

const actividadDe = new WeakMap();
const pulsable = (ev, el) => { actividadDe.set(el, ev); return colorear(el, ev.categoria); };

// Todas las celdas miden lo mismo y cada actividad ocupa una línea. Aquí se calcula cuántas líneas
// caben en un día; las medidas, en rem, salen de styles.css.
let altoPintado = 0, imprimiendo = false;
function lineasPorDia() {
  if (imprimiendo) return MAX_EN_PAPEL;
  const caja = $('calendario'), estilo = getComputedStyle(caja);
  const [actividad, separacion, cabeza, borde, dias] = ['actividad', 'separacion', 'cabeza', 'borde', 'alto-dias'].map(v => parseFloat(estilo.getPropertyValue(`--${v}`)));
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
  const semana = (caja.clientHeight / rem - dias) / 6 - 0.07;
  return Math.max(1, Math.floor((semana - cabeza - 2 * borde + separacion) / actividad + 0.01));
}

function pintarCalendario(lista) {
  const caja = $('calendario');
  const teniaFoco = caja.contains(document.activeElement);
  const semanas = semanasDelMes(estado.mes);
  altoPintado = imprimiendo ? 0 : caja.clientHeight;
  const porDia = lineasPorDia(), maxTramos = Math.max(1, porDia - 1);

  const celda = (dia, columna, tramos, semana) => {
    const eventos = delDia(lista, dia);
    const sueltos = eventos.filter(ev => ev.hasta === ev.dia);
    const cierra = cerrado(dia);
    // Hueco para las barras de varios días, que se dibujan encima de la semana.
    const niveles = Math.max(0, ...tramos.filter(t => t.desde <= columna && t.hasta >= columna).map(t => t.nivel + 1));
    const avisa = cierra && (columna === 0 || !cerrado(semana[columna - 1]));
    const libres = porDia - niveles - (avisa ? 1 : 0);
    const barras = tramos.filter(t => t.desde <= columna && t.hasta >= columna).length;
    const ocultos = eventos.length - sueltos.length - barras;
    const fuera = !dia.startsWith(estado.mes);
    const clases = ['dia', fuera && 'fuera', dia === estado.hoy && 'hoy', dia < estado.hoy && 'pasado', (cierra || diaSemana(dia) > 4) && 'cerrado', cierra && 'festivo'];
    const corta = sueltos.length + ocultos > libres ? Math.max(0, libres - 1) : libres;
    const vistos = sueltos.slice(0, Math.max(0, corta));
    const resto = Math.max(0, sueltos.length - vistos.length) + ocultos;
    const descripcion = [nombreDia(dia), cierra && 'Facultad cerrada', eventos.length && cuantas(eventos.length)]
      .filter(Boolean).join(', ') + (eventos.length ? `: ${eventos.map(ev => `${horario(ev)} ${ev.titulo}`).join('; ')}` : '');
    const contenido = h('div', { class: 'contenido', 'aria-hidden': 'true' });
    contenido.style.setProperty('--niveles', niveles);
    const caja = h('div', { role: 'gridcell', 'aria-selected': String(dia === estado.dia) },
      h('button', {
        type: 'button', class: clases.filter(Boolean).join(' '), 'data-dia': dia, 'aria-label': descripcion,
        tabindex: dia === estado.dia ? '0' : '-1', 'aria-current': dia === estado.hoy && 'date',
      },
      h('span', { class: 'numero' }, String(numero(dia)))), contenido);
    // Lo que se ve dentro del día. El botón de debajo lo selecciona; pulsar una actividad la abre.
    contenido.append(...[
      // En un cierre de varios días se escribe una vez por semana.
      avisa && h('span', { class: 'motivo' }, h('span', {}, 'Facultad '), 'cerrada'),
      ...vistos.map(ev => pulsable(ev, h('span', { class: 'evento', title: `${horario(ev)}: ${ev.titulo}` }, ev.hora && h('b', {}, `${ev.hora} `), ev.titulo))),
      resto > 0 && h('span', { class: 'mas' }, `y ${resto} más`),
    ].filter(Boolean));
    caja.style.gridColumn = String(columna + 1);
    return caja;
  };

  // Las barras son solo visuales: cada día ya dice en su etiqueta lo que hay.
  const barra = ({ ev, desde, hasta, nivel, empieza, acaba }) => {
    const el = pulsable(ev, h('span', { class: ['franja', empieza && 'empieza', acaba && 'acaba'].filter(Boolean).join(' '), 'aria-hidden': 'true', title: ev.titulo },
      h('span', {}, empieza && ev.hora && h('b', {}, `${ev.hora} `), ev.titulo)));
    el.style.gridColumn = `${desde + 1} / ${hasta + 2}`;
    el.style.setProperty('--nivel', nivel);
    return el;
  };
  const fila = semana => {
    const tramos = tramosDeSemana(lista, semana).filter(t => t.nivel < maxTramos);
    return h('div', { role: 'row', class: 'fila' }, semana.map((dia, i) => celda(dia, i, tramos, semana)), tramos.map(barra));
  };

  caja.replaceChildren(
    h('div', { role: 'row', class: 'fila dias' }, semanas[0].map(d => h('div', { role: 'columnheader', 'aria-label': semanaLargo(d) }, mayuscula(semanaCorto(d).replace('.', ''))))),
    ...semanas.map(fila));
  if (teniaFoco) caja.querySelector('[tabindex="0"]')?.focus({ preventScroll: true });
}

/* ---------- Semana y día, por horas ---------- */

let primeraHora = 0, ultimaHora = 24;
function pintarHorario(lista) {
  const caja = $('horario');
  const foco = caja.contains(document.activeElement) && document.activeElement.matches('.jornada-alto');
  const dias = diasVisibles();
  const sitios = dias.map(dia => colocarPorHoras(lista.filter(ev => ev.dia === dia && ev.hasta === dia)));
  primeraHora = Math.min(HORAS[0], ...sitios.flat().map(s => Math.floor(s.inicio / 60)));
  ultimaHora = Math.max(HORAS[1], ...sitios.flat().map(s => Math.ceil(s.fin / 60)));
  const clases = dia => [dia === estado.hoy && 'hoy', (cerrado(dia) || diaSemana(dia) > 4) && 'cerrado', cerrado(dia) && 'festivo', dia === estado.dia && 'elegido'];
  const clase = (...c) => c.flat().filter(Boolean).join(' ');

  const alto = dia => h('button', {
    type: 'button', class: clase('jornada-alto', clases(dia)), 'data-dia': dia, 'aria-pressed': String(dia === estado.dia), 'aria-current': dia === estado.hoy && 'date',
    'aria-label': [nombreDia(dia), cerrado(dia) && 'Facultad cerrada', estado.cargado && (cuantas(delDia(lista, dia).length))].filter(Boolean).join(', '),
  }, h('span', {}, mayuscula(semanaCorto(dia).replace('.', ''))), h('span', { class: 'numero' }, String(numero(dia))));

  // Arriba, lo que no tiene una hora concreta: varios días, todo el día y cierres.
  const barras = tramosDeSemana([...periodosCerrados(dias).map(p => ({ ...p, cierre: true })), ...lista], dias, ev => ev.cierre || ev.hasta > ev.dia || !ev.hora)
    .map(({ ev, desde, hasta, nivel, empieza, acaba }) => {
      const forma = clase('barra-dia', empieza && 'empieza', acaba && 'acaba');
      const el = ev.cierre
        ? h('span', { class: clase(forma, 'motivo') }, h('span', {}, 'Facultad '), 'cerrada')
        : pulsable(ev, h('button', { type: 'button', class: forma, 'aria-haspopup': 'dialog', title: ev.titulo, 'aria-label': `${ev.titulo}, ${cuando(ev)}` }, ev.titulo));
      el.style.gridArea = `${nivel + 1} / ${desde + 2} / auto / ${hasta + 3}`;
      return el;
    });

  const niveles = Math.max(2, ...barras.map(el => parseInt(el.style.gridRowStart, 10)));

  const bloque = ({ ev, inicio, fin, columna, columnas }) => {
    const el = pulsable(ev, h('button', { type: 'button', class: clase('bloque', columnas > 1 && 'compartido'), 'aria-haspopup': 'dialog', title: `${horario(ev)}: ${ev.titulo}`, 'aria-label': [`${horario(ev)} ${ev.titulo}`, ev.lugar, nombreDia(ev.dia)].filter(Boolean).join(', ') },
      h('span', { class: 'texto' }, h('b', {}, dias.length > 1 ? ev.hora : horario(ev)), ' ', ev.titulo),
      ev.lugar && h('span', { class: 'sitio' }, ev.lugar)));
    const total = (ultimaHora - primeraHora) * 60;
    el.style.top = `${(inicio - primeraHora * 60) / total * 100}%`;
    el.style.height = `${(fin - inicio) / total * 100}%`;
    el.style.left = `${columna / columnas * 100}%`;
    el.style.width = `${100 / columnas}%`;
    return el;
  };

  const horas = Array.from({ length: ultimaHora - primeraHora }, (_, i) => primeraHora + i);
  caja.classList.toggle('semanal', dias.length > 1);
  caja.style.setProperty('--dias', dias.length);
  caja.style.setProperty('--horas', horas.length);
  caja.replaceChildren(
    h('div', { class: 'horario-alto' },
      h('div', { class: 'rejilla dias-alto' }, h('span'), dias.map(alto)),
      h('div', { class: 'rejilla todo-el-dia' }, dias.map((dia, i) => { const f = h('span', { class: clase('fondo', clases(dia)) }); f.style.gridArea = `1 / ${i + 2} / span ${niveles}`; return f; }), barras)),
    h('div', { class: 'rejilla horas' },
      h('div', { class: 'reloj', 'aria-hidden': 'true' }, horas.map(x => h('span', {}, `${x}:00`))),
      dias.map((dia, i) => h('div', { class: clase('columna', clases(dia)), 'data-dia': dia }, sitios[i].map(bloque), dia === estado.hoy && h('i', { class: 'ahora', 'aria-hidden': 'true' })))));
  ajustarBloques();
  marcarAhora();
  if (foco) enfocarDia();
}

// Cuántas líneas caben en cada bloque, para no cortar ninguna por la mitad, y si queda sitio para el lugar.
function ajustarBloques() {
  const bloques = [...$('horario').querySelectorAll('.bloque')];
  if (!bloques.length) return;
  const linea = parseFloat(getComputedStyle(bloques[0]).lineHeight);
  const altos = bloques.map(b => b.clientHeight);
  bloques.forEach((b, i) => {
    b.classList.remove('con-sitio');
    b.style.setProperty('--lineas', Math.max(1, Math.floor((altos[i] - 2) / linea)));
  });
  const caben = bloques.map((b, i) => b.firstChild.offsetHeight + linea <= altos[i] - 2);
  bloques.forEach((b, i) => b.classList.toggle('con-sitio', caben[i]));
}

function marcarAhora() {
  const raya = $('horario').querySelector('.ahora');
  if (!raya) return;
  const [x, min] = enGranada().hora.split(':').map(Number);
  const parte = (x + min / 60 - primeraHora) / (ultimaHora - primeraHora);
  raya.hidden = parte < 0 || parte > 1;
  raya.style.top = `${parte * 100}%`;
}
setInterval(() => { if (porHoras() && !document.hidden) marcarAhora(); }, 60000);

function sinActividades(texto) {
  const siguiente = visibles().find(ev => ev.dia > (estado.vista === 'lista' ? `${estado.mes}-31` : estado.hoy));
  return h('div', { class: 'vacio' }, h('p', {}, texto),
    estado.vista === 'lista' && siguiente && h('button', { type: 'button', class: 'boton', onclick: () => irA(siguiente.dia) },
      `Ir a ${mesLargo(siguiente.dia)}`));
}

function pintarPanel(lista) {
  const panel = $('panel');
  if (panel.dataset.dia !== estado.dia) panel.scrollTop = 0;
  panel.dataset.dia = estado.dia;
  if (!estado.cargado) {
    panel.replaceChildren(h('div', { class: 'panel-alto' }, h('h2', {}, nombreDia(estado.dia))),
      h('div', { class: 'esqueleto', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')));
    return;
  }
  const eventos = delDia(lista, estado.dia);
  const { hora } = enGranada();
  const proximas = lista.filter(ev => ev.dia !== estado.dia
    && (ev.dia > estado.hoy || (ev.dia === estado.hoy && (!ev.hora || (ev.fin || ev.hora) >= hora)))).slice(0, MAX_PROXIMAS);

  panel.replaceChildren(
    h('section', { 'aria-labelledby': 'panelDia' },
      h('div', { class: 'panel-alto' }, h('h2', { id: 'panelDia' }, nombreDia(estado.dia)), botonCompartir()),
      cerrado(estado.dia) && h('p', { class: 'no-lectivo' }, 'Facultad cerrada'),
      eventos.length ? eventos.map(ev => ficha(ev, 'h3'))
        : h('p', { class: 'nada' }, estado.categorias.size ? 'No hay actividades de esta selección.' : 'No hay actividades.')),
    proximas.length ? h('section', { class: 'proximas', 'aria-labelledby': 'panelProximas' },
      h('h2', { id: 'panelProximas' }, 'Próximas actividades'),
      h('ul', {}, proximas.map(ev => h('li', {},
        colorear(h('button', { type: 'button', 'aria-haspopup': 'dialog', onclick: e => { const y = e.clientY; irA(ev.dia); abrir(ev, { clientY: y }); } },
          h('span', { class: 'cuando' }, h('b', {}, String(numero(ev.dia))), ' ', formato({ month: 'short' })(ev.dia).replace('.', '')),
          h('span', { class: 'que' }, h('strong', {}, ev.titulo), ' ', h('span', {}, [mayuscula(semanaLargo(ev.dia)), ev.hora].filter(Boolean).join(', ')))), ev.categoria))))) : '');
}

// Días de cierre seguidos que tocan el mes, enteros aunque empiecen antes o acaben después.
function periodosCerrados(dias) {
  const periodos = [];
  for (const d of dias) {
    if (!cerrado(d) || d <= periodos.at(-1)?.hasta) continue;
    let dia = d, hasta = d;
    while (cerrado(sumarDias(dia, -1))) dia = sumarDias(dia, -1);
    while (cerrado(sumarDias(hasta, 1))) hasta = sumarDias(hasta, 1);
    periodos.push({ dia, hasta });
  }
  return periodos;
}

// Lista para el móvil: primero lo que viene y después lo ya celebrado. Cada fila abre su ventana.
function pintarBreve(caja, lista, dias) {
  const deMes = delMes(lista, estado.mes);
  const fecha = (dia, clase) => h('span', { class: clase }, h('span', {}, dia === estado.hoy ? 'hoy' : semanaCorto(dia).replace('.', '')), ' ', h('b', {}, String(numero(dia))));
  const fila = ev => {
    const varios = ev.hasta !== ev.dia;
    // De lo que ya ha empezado importa hoy, no el día en que empezó.
    const dia = varios && ev.dia < estado.hoy && ev.hasta >= estado.hoy ? estado.hoy : ev.dia;
    return h('li', {}, colorear(h('button', { type: 'button', 'aria-haspopup': 'dialog', 'data-desde': ev.dia, 'data-hasta': ev.hasta, onclick: e => abrir(ev, e) },
      fecha(dia, 'cuando'),
      h('span', { class: 'que' }, h('strong', {}, ev.titulo), ' ',
        h('span', {}, [varios ? tramo(ev) : horario(ev), ev.lugar].filter(Boolean).join(', ')))), ev.categoria));
  };
  const cierre = p => h('li', { class: 'cierre' }, fecha(p.dia < estado.hoy ? estado.hoy : p.dia, 'cuando'),
    h('span', { class: 'que' }, h('strong', {}, 'Facultad cerrada'), ' ', h('span', {}, p.dia === p.hasta ? nombreDia(p.dia) : tramo(p))));
  const bloque = (titulo, filas) => h('section', { class: 'breve proximas' }, titulo && h('h2', {}, titulo), h('ul', {}, filas));

  const vienen = deMes.filter(ev => ev.hasta >= estado.hoy), pasadas = deMes.filter(ev => ev.hasta < estado.hoy);
  const cierres = estado.categorias.size ? [] : periodosCerrados(dias).filter(p => p.hasta >= estado.hoy);
  const orden = x => x.dia;
  const filas = [...vienen.map(ev => [orden(ev), fila(ev)]), ...cierres.map(p => [orden(p), cierre(p)])]
    .sort((a, b) => a[0].localeCompare(b[0])).map(([, el]) => el);
  const esteMes = estado.hoy.startsWith(estado.mes);
  caja.replaceChildren(...[
    !vienen.length && (esteMes || !pasadas.length) && h('div', { class: 'jornada' }, sinActividades(esteMes && pasadas.length ? 'No quedan actividades este mes.' : `No hay actividades en ${mesLargo(`${estado.mes}-01`)} de ${estado.mes.slice(0, 4)}${estado.categorias.size ? ' de esta selección' : ''}.`)),
    filas.length && bloque(esteMes && 'Próximamente', filas),
    pasadas.length && bloque(esteMes && 'Ya celebradas', (esteMes ? pasadas.toReversed() : pasadas).map(fila)),
  ].filter(Boolean));
}

function pintarLista(lista) {
  const caja = $('lista');
  const dias = semanasDelMes(estado.mes).flat().filter(d => d.startsWith(estado.mes));
  const conAlgo = dias.map(d => [d, delDia(lista, d).filter(ev => ev.dia === d || d === `${estado.mes}-01`)]).filter(([, e]) => e.length);
  if (!estado.cargado) { caja.replaceChildren(h('div', { class: 'esqueleto', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'))); return; }
  if (estrecha.matches && !imprimiendo) { pintarBreve(caja, lista, dias); return; }
  caja.replaceChildren(...(conAlgo.length
    ? conAlgo.map(([dia, eventos]) => h('section', { class: ['jornada', dia === estado.hoy && 'hoy'].filter(Boolean).join(' '), 'aria-label': nombreDia(dia) },
      h('h2', {}, nombreDia(dia), dia === estado.hoy && h('span', { class: 'marca-hoy' }, 'Hoy')),
      h('div', {}, eventos.map(ev => ficha(ev, 'h3')))))
    : [h('div', { class: 'jornada' }, sinActividades(`No hay actividades en ${mesLargo(`${estado.mes}-01`)} de ${estado.mes.slice(0, 4)}${estado.categorias.size ? ' de esta selección' : ''}.`))]));
}

function pintar() {
  const lista = visibles();
  const titulo = nombrePeriodo();
  $('mes').textContent = titulo;
  document.title = `${titulo} | Agenda de la Facultad de Ciencias Políticas y Sociología (UGR)`;
  const dias = diasVisibles();
  const n = (porHoras() ? lista.filter(ev => ev.dia <= dias.at(-1) && ev.hasta >= dias[0]) : delMes(lista, estado.mes)).length;
  if (estado.cargado) anunciar(n ? cuantas(n) : 'Sin actividades');
  const enLista = estado.vista === 'lista';
  $('calendario').hidden = estado.vista !== 'mes';
  $('horario').hidden = !porHoras();
  $('panel').hidden = enLista;
  $('lista').hidden = !enLista;
  for (const [vista, id] of Object.entries(VISTAS)) $(id).setAttribute('aria-pressed', String(vista === estado.vista));
  const [antes, despues] = { dia: ['Día anterior', 'Día siguiente'], semana: ['Semana anterior', 'Semana siguiente'] }[estado.vista] ?? ['Mes anterior', 'Mes siguiente'];
  $('anterior').setAttribute('aria-label', antes);
  $('siguiente').setAttribute('aria-label', despues);
  pintarFiltros();
  if (enLista) pintarLista(lista);
  else { (porHoras() ? pintarHorario : pintarCalendario)(lista); pintarPanel(lista); }
  $('completa').href = direccion(new URL('./', location.href).href);
  guardarDireccion();
}

function guardarDireccion() {
  try { history.replaceState(null, '', direccion()); } catch { /* Algunos navegadores limitan los cambios seguidos. */ }
}

// Lo leen los lectores de pantalla; con `aLaVista` sale además unos segundos sobre la página.
let restaurar;
function anunciar(texto, aLaVista = false) {
  clearTimeout(restaurar);
  const p = $('estado');
  if (texto === 'Enlace copiado') {
    const previo = p.textContent;
    restaurar = setTimeout(() => { p.textContent = previo; }, 2000);
  }
  if (aLaVista) {
    p.classList.add('a-la-vista');
    setTimeout(() => p.classList.remove('a-la-vista'), 7000);
  }
  if (p.textContent !== texto) p.textContent = texto;
}

/* ---------- Navegación ---------- */

function irA(dia, enfocar = false) {
  estado.dia = dia;
  estado.mes = dia.slice(0, 7);
  pintar();
  if (enfocar) enfocarDia();
}

const enfocarDia = () => $(porHoras() ? 'horario' : 'calendario').querySelector(`button[data-dia="${estado.dia}"]`)?.focus({ preventScroll: true });

// Un paso de la vista abierta: un día, una semana o un mes. Si incluye hoy, se elige hoy.
function pasar(n) {
  if (estado.vista === 'dia') { irA(sumarDias(estado.dia, n)); return; }
  if (estado.vista === 'semana') {
    const semana = semanaDe(sumarDias(estado.dia, 7 * n));
    irA(semana.includes(estado.hoy) ? estado.hoy : semana[0]);
    return;
  }
  const mes = sumarMeses(`${estado.mes}-01`, n).slice(0, 7);
  irA(estado.hoy.startsWith(mes) ? estado.hoy : `${mes}-01`);
}

$('anterior').addEventListener('click', () => pasar(-1));
$('siguiente').addEventListener('click', () => pasar(1));
$('hoy').addEventListener('click', () => irA(estado.hoy));
for (const [vista, id] of Object.entries(VISTAS)) {
  $(id).addEventListener('click', () => { estado.vista = vista; vistaElegida = true; pintar(); });
}
estrecha.addEventListener('change', () => {
  if (!vistaElegida) estado.vista = vistaInicial();
  pintar();
});

$('filtros').addEventListener('click', ev => {
  const boton = ev.target.closest('button');
  if (!boton) return;
  const { clave, nombre } = boton.dataset;
  if (!clave) estado.categorias.clear();
  else if (!estado.categorias.delete(clave)) estado.categorias.set(clave, nombre);
  pintar();
});

$('calendario').addEventListener('click', ev => {
  const boton = document.elementsFromPoint(ev.clientX, ev.clientY).find(el => el.matches('.dia')) ?? ev.target.closest('.dia');
  if (!boton) return;
  const actividad = actividadDe.get(ev.target.closest('.evento, .franja'));
  if (actividad) {
    irA(boton.dataset.dia);
    abrir(actividad, ev);
    return;
  }
  irA(boton.dataset.dia);
  acercarPanel();
});

// En pantallas estrechas el detalle queda debajo: se acerca lo justo para verlo.
function acercarPanel() {
  if (incrustada || !matchMedia('(max-width: 60.99rem)').matches) return;
  $('panel').scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

$('horario').addEventListener('click', ev => {
  const actividad = actividadDe.get(ev.target.closest('.bloque, .barra-dia'));
  const dia = ev.target.closest('[data-dia]')?.dataset.dia;
  if (!actividad) {
    if (!dia || dia === estado.dia) return;
    irA(dia);
    if (estado.vista === 'semana') acercarPanel();
    return;
  }
  if (dia && dia !== estado.dia) irA(dia);
  // Al cerrar la ventana, el foco vuelve a la actividad.
  [...$('horario').querySelectorAll('.bloque, .barra-dia')].find(el => actividadDe.get(el) === actividad)?.focus({ preventScroll: true });
  abrir(actividad, ev);
});

for (const id of ['calendario', 'horario']) $(id).addEventListener('keydown', ev => {
  if (ev.altKey || ev.ctrlKey || ev.metaKey || !ev.target.closest('.dia, .jornada-alto')) return;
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

ventana.addEventListener('close', () => {
  estado.abierta = null;
  guardarDireccion();
  // Si la agenda se ha repintado mientras tanto, el foco vuelve al día elegido.
  if (document.activeElement?.matches('body, main')) enfocarDia();
});
ventana.addEventListener('click', ev => { if (ev.target === ev.currentTarget) ev.currentTarget.close(); });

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

  // Se abre junto al botón, sin salirse de la pantalla.
  const caja = $('suscripcion');
  const colocar = () => {
    const b = $('suscribir').getBoundingClientRect(), margen = 12;
    const izquierda = Math.min(b.left, document.documentElement.clientWidth - caja.offsetWidth - margen);
    caja.style.left = `${Math.max(margen, izquierda) + scrollX}px`;
    // Debajo del botón si cabe; si no, encima.
    const debajo = b.bottom + 8, alto = caja.offsetHeight;
    const arriba = debajo + alto + margen <= innerHeight ? debajo : Math.max(margen, Math.min(b.top - 8 - alto, innerHeight - alto - margen));
    caja.style.top = `${arriba + scrollY}px`;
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

async function descargarCierres() {
  const r = await fetch(CIERRES.url, { headers: { apikey: CIERRES.clave }, cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(5000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return leerCierres(await r.json());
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
    const [filas, cierres] = await Promise.all([
      descargar(direccionesCsv(HOJA)),
      descargarCierres().catch(() => null),
    ]);
    const { actividades, descartadas } = leerActividades(filas);
    for (const { fila, motivo } of descartadas) console.warn(`Agenda: la fila ${fila} de la hoja no se muestra: ${motivo}.`);
    estado.actividades = actividades;
    if (cierres) estado.cierres = cierres;
    estado.cargado = true;
    estado.ultima = Date.now();
    $('aviso').hidden = true;
    try {
      localStorage.setItem(COPIA, JSON.stringify({ hoja: HOJA, fecha: estado.ultima, actividades, cierres: estado.cierres }));
    } catch { /* Sin almacenamiento, la agenda funciona igual. */ }
    pintar();
    abrirPedida(true);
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

// Al cambiar el alto disponible (ventana, avisos) cambia cuánto cabe en cada día.
const reajustar = () => (estado.vista === 'lista' ? pintarLista : porHoras() ? pintarHorario : pintarCalendario)(visibles());
{
  new ResizeObserver(() => {
    if (estado.vista === 'mes' && !imprimiendo && $('calendario').clientHeight !== altoPintado) reajustar();
  }).observe($('calendario'));
  new ResizeObserver(() => { if (porHoras()) ajustarBloques(); }).observe($('horario'));
  addEventListener('beforeprint', () => { imprimiendo = true; reajustar(); });
  addEventListener('afterprint', () => { imprimiendo = false; reajustar(); });
}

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
  estado.cierres = copia.cierres ?? null;
  estado.cargado = true;
}
pintar();
abrirPedida(false);
const recordarDia = pedido && !pedida && estado.vista === 'lista' && estrecha.matches;
cargar().then(() => {
  // Enlace a un día: la lista empieza en él.
  if (recordarDia) [...document.querySelectorAll('.breve button')].find(b => b.dataset.desde <= pedido && b.dataset.hasta >= pedido)?.scrollIntoView({ block: 'center' });
});
if (!incrustada) initDecemberEasterEgg();
