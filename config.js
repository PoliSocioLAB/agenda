/* CONFIGURACIÓN DE LA AGENDA: lo único que hay que tocar para cambiar de hoja. */

// Enlace a la hoja de Google, copiado de la barra del navegador con la pestaña de
// actividades abierta. La hoja tiene que estar compartida como «Cualquier persona
// con el enlace: Lector». También vale un enlace de «Publicar en la Web».
export const HOJA = 'https://docs.google.com/spreadsheets/d/1zZVeGweexKYRFG7szEi3G7z0XXRGLNjSYb50ICkyX04/edit?gid=0#gid=0';

// Días no lectivos: nombre de la pestaña dentro de la misma hoja, o el enlace a otra.
// Columnas: Fecha, Motivo y, si dura varios días, Fecha fin. Si no existe, no pasa nada.
export const NO_LECTIVOS = 'No lectivos';

// Color de cada categoría: [tema claro, tema oscuro]. Una categoría de la hoja que no
// esté aquí también funciona: recibe un color propio automáticamente.
export const COLORES = {
  'Docencia': ['#1d4fc4', '#8fb2ff'],
  'Investigación': ['#6a35c9', '#c0a3ff'],
  'PoliSocioLAB': ['#a63c06', '#ffa06b'],
  'Institucional': ['#0b6059', '#63d3c5'],
  'Estudiantes': ['#a81a5b', '#ff9cc4'],
  'Biblioteca': ['#6b5600', '#e2c65a'],
};
