/* Crea agenda.ics y la página de cada actividad (carpeta a/) a partir de la hoja de Google. Lo ejecuta .github/workflows/calendario.yml.
   Si la hoja no se puede leer, termina con error y no toca los archivos anteriores. */
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { HOJA } from '../config.js';
import { direccionesCsv, leerCsv, leerActividades, calendarioIcs, rutaActividad, paginaActividad } from '../datos.js';

const ARCHIVO = new URL('../agenda.ics', import.meta.url);
const NOMBRE = 'Agenda de la Facultad de Ciencias Políticas y Sociología (UGR)';
const INTENTOS = 3;

async function descargar() {
  let error;
  for (let i = 0; i < INTENTOS; i++) {
    if (i) await new Promise(r => setTimeout(r, i * 10000));
    for (const url of direccionesCsv(HOJA)) {
      try {
        const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const texto = await r.text();
        if (/^\s*</.test(texto)) throw new Error('la hoja no es pública');
        return leerCsv(texto);
      } catch (e) { error = e; }
    }
  }
  throw new Error(`No se ha podido leer la hoja: ${error.message}`);
}

const { actividades, descartadas } = leerActividades(await descargar());
for (const { fila, motivo } of descartadas) console.log(`::warning::La fila ${fila} de la hoja no se incluye: ${motivo}.`);
// Filas con datos pero ninguna válida: se ha roto un encabezado, no se ha vaciado la agenda.
if (!actividades.length && descartadas.length) throw new Error('Ninguna fila de la hoja es válida; se conserva el calendario anterior.');

// La marca DTSTAMP cambia siempre: no cuenta como diferencia.
const sinMarca = s => s.replace(/^DTSTAMP:.*\r\n/gm, '');
const nuevo = calendarioIcs(actividades, NOMBRE);
const anterior = await readFile(ARCHIVO, 'utf8').catch(() => '');
if (sinMarca(nuevo) === sinMarca(anterior)) console.log('Sin cambios.');
else {
  await writeFile(ARCHIVO, nuevo);
  console.log(`agenda.ics actualizado: ${actividades.length} actividades.`);
}

// Una página por actividad, para la vista previa al compartirla. Si dos coinciden en día y título, vale la primera.
const RAIZ = new URL('../', import.meta.url);
const base = (await readFile(new URL('index.html', RAIZ), 'utf8')).match(/rel="canonical" href="([^"]+)"/)[1];
const paginas = new Map();
for (const ev of actividades) if (!paginas.has(rutaActividad(ev))) paginas.set(rutaActividad(ev), paginaActividad(ev, base));
let cambios = 0;
for (const nombre of await readdir(new URL('a/', RAIZ)).catch(() => [])) {
  if (/^\d{4}-\d{2}-\d{2}-/.test(nombre) && !paginas.has(`a/${nombre}/`)) { await rm(new URL(`a/${nombre}/`, RAIZ), { recursive: true }); cambios++; }
}
for (const [ruta, html] of paginas) {
  const archivo = new URL(`${ruta}index.html`, RAIZ);
  if (await readFile(archivo, 'utf8').catch(() => '') === html) continue;
  await mkdir(new URL(ruta, RAIZ), { recursive: true });
  await writeFile(archivo, html);
  cambios++;
}
console.log(`Páginas de actividades: ${paginas.size}, ${cambios} con cambios.`);
