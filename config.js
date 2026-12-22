/* CONFIGURACIÓN DE LA AGENDA: lo único que hay que tocar para cambiar de hoja. */

// Enlace a la hoja de Google, copiado de la barra del navegador con la pestaña de
// actividades abierta. La hoja tiene que estar compartida como «Cualquier persona
// con el enlace: Lector». También vale un enlace de «Publicar en la Web».
export const HOJA = 'https://docs.google.com/spreadsheets/d/1zZVeGweexKYRFG7szEi3G7z0XXRGLNjSYb50ICkyX04/edit?gid=0#gid=0';

// Días de cierre: se gestionan en /reservas y aquí solo se leen sus fechas. La clave es la
// pública de esa web, pensada para el navegador. Si no responde, la agenda los calcula.
export const CIERRES = {
  url: 'https://hccmcdqimgyylwcrcaeo.supabase.co/rest/v1/rpc/get_public_closure_dates',
  clave: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImhjY21jZHFpbWd5eWx3Y3JjYWVvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTUxMDE4NDYsImV4cCI6MjExMDY3Nzg0Nn0.ZqSuGm5eSKPHxEkHFghLJwFftDZPe3Oba2ZZxvxegC4',
};

// Color de cada categoría, el mismo tono que en el desplegable de la hoja: [fondo, punto del
// filtro en modo oscuro]. La letra sale blanca u oscura según lo que se lea mejor. Una categoría
// de la hoja que no esté aquí también funciona: recibe un color propio automáticamente.
export const COLORES = {
  'Docencia': ['#2563EB', '#8FB5FF'],
  'Investigación': ['#0B8043', '#5FDB98'],
  'PoliSocioLAB': ['#DC1F3C', '#FF9494'],
  'Institucional': ['#FFA033', '#FFB05C'],
  'Estudiantes': ['#D61F84', '#FF8CC8'],
  'Biblioteca': ['#7C3AED', '#C3A6FF'],
};
