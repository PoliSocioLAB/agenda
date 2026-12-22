import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  direccionesCsv, leerCsv, leerFecha, leerHoras, leerEnlace, leerActividades, leerCierres,
  sumarMeses, semanaDe, colocarPorHoras, semanasDelMes, tramosDeSemana, estaCerrado, clave, buscarActividad, rutaActividad, paginaActividad, enGranada, enlaceGoogle, archivoIcs, calendarioIcs,
} from '../datos.js';

const ID = '1zZVeGweexKYRFG7szEi3G7z0XXRGLNjSYb50ICkyX04';
const hoja = `https://docs.google.com/spreadsheets/d/${ID}/edit?gid=7#gid=7`;
const una = (cabecera, fila) => leerActividades(leerCsv(`${cabecera}\n${fila}`)).actividades[0];

test('enlaces de Google Sheets', () => {
  assert.deepEqual(direccionesCsv(hoja), [
    `https://docs.google.com/spreadsheets/d/${ID}/export?format=csv&gid=7`,
    `https://docs.google.com/spreadsheets/d/${ID}/gviz/tq?tqx=out:csv&headers=1&gid=7`,
  ]);
  assert.match(direccionesCsv(`https://docs.google.com/spreadsheets/d/${ID}/edit?usp=sharing`)[0], /gid=0$/);
  assert.equal(direccionesCsv('https://docs.google.com/spreadsheets/d/e/2PACX-abc/pubhtml?gid=3&single=true')[0],
    'https://docs.google.com/spreadsheets/d/e/2PACX-abc/pub?gid=3&single=true&output=csv');
});

test('fechas', () => {
  for (const v of ['18/12/2026', '18-12-26', '18.12.2026', '2026-12-18', '18 de diciembre de 2026', 'viernes, 18/12/2026']) assert.equal(leerFecha(v), '2026-12-18', v);
  for (const v of ['', '31/02/2026', '12/18/2026', 'pendiente']) assert.equal(leerFecha(v), null, v);
});

test('horas', () => {
  assert.deepEqual(leerHoras('9:30'), ['09:30', '']);
  assert.deepEqual(leerHoras('12:00:00'), ['12:00', '']);
  assert.deepEqual(leerHoras('09.30 - 11:00'), ['09:30', '11:00']);
  assert.deepEqual(leerHoras('de 9 h a 11 h'), ['09:00', '11:00']);
  assert.deepEqual(leerHoras('Todo el día'), ['', '']);
});

test('solo se aceptan enlaces web', () => {
  assert.equal(leerEnlace('polisocio.ugr.es'), 'https://polisocio.ugr.es/');
  assert.equal(leerEnlace('javascript:alert(1)'), '');
});

test('la hoja actual, con una categoría nueva', () => {
  const { actividades, descartadas } = leerActividades(leerCsv(
    'Fecha,Hora,Título,Lugar,Categoría,Descripción\r\n23/12/2026,12:00,Juegos de mesa,Hall ,Biblioteca,"Uno, dos y ""tres"""\r\n18/12/2026,14:00,Copa,Aula,Institucional,\r\n,,,,,\r\nmal,1:00,X,,,'));
  assert.deepEqual(actividades.map(a => a.titulo), ['Copa', 'Juegos de mesa']);
  assert.equal(actividades[1].categoria, 'Biblioteca');
  assert.equal(actividades[1].lugar, 'Hall');
  assert.equal(actividades[1].descripcion, 'Uno, dos y "tres"');
  assert.deepEqual(descartadas.map(d => d.fila), [5]);
});

test('columnas opcionales y reordenadas', () => {
  const ev = una('Título,Fecha,Fecha fin,Hora,Hora fin,Enlace', 'Congreso,01/02/2027,03/02/2027,9:00,14:00,ugr.es');
  assert.deepEqual([ev.dia, ev.hasta, ev.hora, ev.fin, ev.enlace], ['2027-02-01', '2027-02-03', '09:00', '14:00', 'https://ugr.es/']);
});

test('días no lectivos', () => {
});

test('calendario', () => {
  assert.equal(sumarMeses('2027-01-31', 1), '2027-02-28');
  assert.equal(sumarMeses('2026-12-15', 1), '2027-01-15');
  assert.equal(semanasDelMes('2026-12')[0][0], '2026-11-30');
  for (const mes of ['2027-02', '2026-08', '2026-12']) assert.equal(semanasDelMes(mes).length, 6, mes);
  assert.equal(semanasDelMes('2026-08')[5][0], '2026-08-31');
  assert.equal(enGranada(new Date('2026-12-22T23:30:00Z')).dia, '2026-12-23');
});

test('semana y rejilla de horas', () => {
  assert.deepEqual([semanaDe('2026-12-27')[0], semanaDe('2026-12-28')[6]], ['2026-12-21', '2027-01-03']);
  const sitios = horas => colocarPorHoras(horas.map(([hora, fin = '']) => ({ hora, fin }))).map(s => [s.inicio, s.fin, s.columna, s.columnas]);
  // Sin hora de fin, una hora. Las seguidas no se estorban; las que coinciden se reparten el ancho.
  assert.deepEqual(sitios([['12:00'], ['11:00']]), [[660, 720, 0, 1], [720, 780, 0, 1]]);
  assert.deepEqual(sitios([['10:00', '12:00'], ['10:30'], ['11:30'], ['12:30']]), [[600, 720, 0, 2], [630, 690, 1, 2], [690, 750, 1, 2], [750, 810, 0, 1]]);
  assert.deepEqual(sitios([['22:00', '01:00'], ['']]), [[1320, 1440, 0, 1]]);
  const barras = tramosDeSemana([{ dia: '2026-12-22', hasta: '2026-12-22', hora: '' }, { dia: '2026-12-20', hasta: '2026-12-24', hora: '' }], ['2026-12-22'], () => true);
  assert.deepEqual(barras.map(b => [b.desde, b.hasta, b.nivel, b.empieza, b.acaba]), [[0, 0, 0, false, false], [0, 0, 1, true, true]]);
});

test('exportación a calendarios', () => {
  const cab = 'Fecha,Hora,Título,Lugar,Categoría,Descripción';
  const invierno = una(cab, `18/12/2026,12:00-13:30,"Junta, ordinaria",Salón de Grados,,${'ñ'.repeat(80)}`);
  const ics = archivoIcs(invierno, new Date('2026-12-01T00:00:00Z'));
  assert.match(ics, /DTSTART:20261218T110000Z\r\nDTEND:20261218T123000Z/);
  assert.match(ics, /SUMMARY:Junta\\, ordinaria/);
  assert.ok(ics.split('\r\n').every(l => Buffer.byteLength(l) <= 75));
  assert.match(archivoIcs(una(cab, '18/06/2026,12:00,A,,,')), /DTSTART:20260618T100000Z\r\nSUMMARY/, 'horario de verano y sin fin inventado');
  assert.match(archivoIcs(una(cab, '18/12/2026,,A,,,')), /DTSTART;VALUE=DATE:20261218\r\nDTEND;VALUE=DATE:20261219/);
  assert.match(archivoIcs(una(cab, '18/12/2026,22:00-01:00,A,,,')), /DTEND:20261219T000000Z/);
  assert.match(enlaceGoogle(invierno), /dates=20261218T120000%2F20261218T133000&ctz=Europe%2FMadrid/);
});

test('suscripción', () => {
  const de = filas => leerActividades(leerCsv(`Fecha,Hora,Título,Lugar,Categoría\n${filas}`)).actividades;
  const uids = ics => [...ics.matchAll(/UID:(.*)\r/g)].map(x => x[1]);
  const ics = calendarioIcs(de('18/12/2026,12:00,Junta,A,Institucional\n18/12/2026,14:00,Junta,B,\n19/12/2026,,Junta,,'), 'Agenda, UGR');
  assert.equal(ics.match(/BEGIN:VCALENDAR/g).length, 1);
  assert.equal(ics.match(/BEGIN:VEVENT/g).length, 3);
  assert.equal(new Set(uids(ics)).size, 3, 'sin identificadores repetidos');
  assert.match(ics, /X-WR-CALNAME:Agenda\\, UGR\r\n/);
  const antes = calendarioIcs(de('18/12/2026,12:00,Junta,A,'), 'x'), despues = calendarioIcs(de('18/12/2026,13:00,Junta,B,'), 'x');
  assert.deepEqual(uids(antes), uids(despues), 'cambiar hora o lugar conserva la actividad');
});

test('una actividad de varios días es un solo tramo por semana y no pisa a otra', () => {
  const semana = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'];
  const ev = (dia, hasta) => ({ dia, hasta });
  const t = tramosDeSemana([ev('2026-11-23', '2026-12-09'), ev('2026-12-08', '2026-12-15'), ev('2026-12-10', '2026-12-11'), ev('2026-12-10', '2026-12-10')], semana)
    .map(({ desde, hasta, nivel, empieza, acaba }) => [desde, hasta, nivel, empieza, acaba]);
  assert.deepEqual(t, [[0, 2, 0, false, true], [1, 6, 1, true, false], [3, 4, 0, true, true]]);
});

test('sin respuesta de /reservas, los cierres siguen sus reglas generales', () => {
  for (const dia of ['2026-12-24', '2026-12-25', '2027-01-02', '2027-01-06', '2026-12-07', '2026-12-08', '2026-03-30', '2026-04-06', '2027-03-22', '2027-03-29', '2026-06-04', '2027-08-31']) assert.ok(estaCerrado(dia, null), dia);
  for (const dia of ['2026-12-23', '2027-01-07', '2026-03-29', '2026-04-07', '2027-09-01']) assert.ok(!estaCerrado(dia, null), dia);
});

test('los cierres de /reservas mandan en los años que cubre', () => {
  const cierres = leerCierres({ from: '2026-01-01', to: '2026-12-31', dates: ['2026-11-17', '2028-02-10'] });
  assert.ok(estaCerrado('2026-11-17', cierres), 'añadido a mano');
  assert.ok(!estaCerrado('2026-12-24', cierres), 'quitado en /reservas');
  assert.ok(estaCerrado('2028-02-10', cierres), 'añadido fuera del periodo');
  assert.ok(estaCerrado('2027-12-24', cierres), 'fuera del periodo valen las reglas');
  assert.ok(estaCerrado('2026-12-24', leerCierres({ from: null, to: null, dates: [] })));
  const aMedias = leerCierres({ from: '2026-01-01', to: '2028-12-31', dates: ['2028-04-10'] }, 2026);
  assert.ok(estaCerrado('2028-10-12', aMedias), 'año cargado a medias: valen las reglas');
  assert.ok(estaCerrado('2028-04-10', aMedias));
  assert.ok(!estaCerrado('2027-12-24', aMedias));
  assert.throws(() => leerCierres({ message: 'error' }));
});

test('cada actividad se encuentra por su día y su título', () => {
  assert.equal(clave('Encuentro «Sures que se encuentran», edición 2'), 'encuentro-sures-que-se-encuentran-edicion-2');
  const lista = [{ dia: '2026-12-11', titulo: 'Taller' }, { dia: '2026-12-18', titulo: 'Taller' }];
  assert.equal(buscarActividad(lista, '2026-12-18', 'taller'), lista[1]);
  assert.equal(buscarActividad(lista, '2026-12-19', 'taller'), undefined);
});

test('todos los archivos llevan la misma versión, para que el navegador no mezcle viejos y nuevos', () => {
  const versiones = ['index.html', 'agenda.js'].flatMap(f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').match(/\.(?:js|css)\?v=\d+/g).map(v => v.split('=')[1]));
  assert.equal(versiones.length, 7);
  assert.equal(new Set(versiones).size, 1);
});

test('la página de una actividad lleva su propia vista previa', () => {
  const ev = { dia: '2026-12-23', hasta: '2026-12-23', hora: '12:00', fin: '', titulo: 'Juegos "de" <mesa>', lugar: 'Hall', descripcion: 'Trae\ntu juego', enlace: '' };
  const html = paginaActividad(ev, 'https://x.es/agenda/');
  assert.equal(rutaActividad(ev), 'a/2026-12-23-juegos-de-mesa/');
  assert.ok(html.includes('og:title" content="Juegos &#34;de&#34; &#60;mesa&#62;"'));
  assert.ok(html.includes('og:description" content="Miércoles 23 de diciembre de 2026, 12:00 · Hall · Trae tu juego"'));
  assert.ok(html.includes('og:url" content="https://x.es/agenda/a/2026-12-23-juegos-de-mesa/"'));
});
