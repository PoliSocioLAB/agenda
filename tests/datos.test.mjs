import test from 'node:test';
import assert from 'node:assert/strict';
import {
  direccionesCsv, direccionesNoLectivos, leerCsv, leerFecha, leerHoras, leerEnlace, leerActividades, leerNoLectivos,
  sumarMeses, semanasDelMes, enGranada, enlaceGoogle, archivoIcs, calendarioIcs,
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
  assert.match(direccionesNoLectivos('No lectivos', hoja)[0], /sheet=No%20lectivos$/);
  assert.deepEqual(direccionesNoLectivos('', hoja), []);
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
  assert.deepEqual(leerNoLectivos(leerCsv('Fecha,Fecha fin,Motivo\n24/12/2026,25/12/2026,Navidad')), { '2026-12-24': 'Navidad', '2026-12-25': 'Navidad' });
  assert.deepEqual(leerNoLectivos(leerCsv('Fecha,Hora,Título\n24/12/2026,,X')), {}, 'la pestaña no existe');
});

test('calendario', () => {
  assert.equal(sumarMeses('2027-01-31', 1), '2027-02-28');
  assert.equal(sumarMeses('2026-12-15', 1), '2027-01-15');
  assert.equal(semanasDelMes('2026-12')[0][0], '2026-11-30');
  assert.equal(semanasDelMes('2027-02').length, 4);
  assert.equal(enGranada(new Date('2026-12-22T23:30:00Z')).dia, '2026-12-23');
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
