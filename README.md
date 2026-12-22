# Agenda de la Facultad

Agenda de la Facultad de Ciencias Políticas y Sociología (UGR): <https://polisociolab.github.io/agenda/>

Las actividades se leen de una hoja de Google cada vez que alguien abre la página. Para añadir, cambiar o quitar una actividad basta con editar la hoja.

## La hoja de Google

Tiene que estar compartida como **Cualquier persona con el enlace: Lector**.

| Columna | Obligatoria | Ejemplos |
| --- | --- | --- |
| Fecha | Sí | `18/12/2026`, `18 de diciembre de 2026` |
| Título | Sí | `Junta de Facultad` |
| Hora | No (vacía: «Todo el día») | `12:00`, `12:00 - 13:30` |
| Lugar | No | `Salón de Grados` |
| Categoría | No | `Docencia`, `Investigación`, `PoliSocioLAB`, `Institucional`, `Estudiantes`, `Biblioteca` |
| Descripción | No | Las direcciones web se convierten en enlaces |
| Fecha fin | No | Último día, si dura varios |
| Hora fin | No | `13:30` |
| Enlace | No | `https://…`, se muestra como «Más información» |

- El orden de las columnas da igual; el encabezado, no.
- **Añadir sin bajar hasta el final:** en la hoja, abre *Datos > Cambiar vista > Próximas*. Oculta lo pasado y deja filas vacías justo debajo de lo que está por venir. La web ordena sola las actividades.
- Una fila sin título o con una fecha que no se entiende no se muestra. La consola del navegador indica qué fila es y por qué.
- **Categorías:** los filtros muestran solo las que tienen actividades en el mes que se está viendo. Una categoría nueva funciona sin tocar la web; para elegir su color, añádela en `config.js`.
- **Desplegable de categorías:** en la hoja, selecciona la columna Categoría desde la fila 2 y edítalo en *Datos > Validación de datos*.
- **Varios días:** con `Fecha fin`, la actividad se ve como una sola barra continua.
- **Días de cierre:** se gestionan en el panel de `/reservas`, no en la hoja. La agenda lee sus fechas al abrirse, sin el motivo, y muestra «Facultad cerrada». No cuentan como actividades ni entran en `agenda.ics`. Si `/reservas` no responde, los calcula con las reglas generales (`cierraPorRegla`, en `datos.js`).

### Usar otra hoja

Abre la pestaña de actividades, copia la dirección del navegador y pégala en `HOJA`, dentro de `config.js`.

## Enlaces directos

Cada actividad tiene su enlace, por ejemplo `a/2026-12-23-juegos-de-mesa/`; se copia desde su ventana. Al compartirlo, WhatsApp y otras aplicaciones muestran su título, fecha, lugar y descripción. Esas páginas las crea la misma tarea que `agenda.ics`: una actividad nueva se abre bien desde el primer momento, pero su vista previa tarda unos minutos. Si después cambian el título o la fecha en la hoja, el enlace antiguo lleva solo al día.

`?dia=2026-12-18`, `?vista=lista` y `?categoria=PoliSocioLAB` se pueden combinar. La dirección del navegador ya los incluye al moverse por la agenda.

El calendario tiene siempre seis semanas y celdas iguales, así que no cambia de tamaño al pasar de mes. En ordenador ocupa justo la pantalla. Cada actividad es una línea y, si no caben todas, «y N más» lleva al panel del día. En el móvil la agenda empieza en la lista: primero lo que viene y después lo ya celebrado.

Al imprimir la página sale la vista abierta: el mes, la semana o el día en un A4 horizontal, o la lista.

Las vistas de semana y día colocan las actividades por horas, de 8:00 a 21:00; si alguna queda fuera, se amplían. Sin «Hora fin» en la hoja, la actividad ocupa una hora y solo se escribe la de inicio.

## Suscripción desde el calendario

El botón «Suscribirse» usa <https://polisociolab.github.io/agenda/agenda.ics>. Esa dirección no debe cambiar: es la que tienen guardada los calendarios suscritos.

La tarea `.github/workflows/calendario.yml` lee la hoja cada 15 minutos (GitHub puede retrasarla) y, solo si hay cambios, guarda un `agenda.ics` nuevo y lo publica. Después, cada aplicación decide cuándo consultarlo: Google Calendar y Outlook pueden tardar un día.

- **Actualizarlo ya:** pestaña *Actions > Calendario de suscripción > Run workflow*.
- **Si deja de actualizarse:** GitHub desactiva las tareas programadas tras 60 días sin cambios en el repositorio, algo posible en verano. Se reactiva en esa misma pantalla con *Enable workflow*.
- **Si la hoja no se puede leer:** la tarea falla y se conserva el último calendario.

## Incrustar la agenda en otra web

Los cambios en la agenda llegan solos a todas las webs que la incrustan: no hay que volver a pegar el código.

### Opción 1: altura automática (recomendada)

```html
<script src="https://polisociolab.github.io/agenda/embed.js"></script>
```

La agenda aparece donde se pega el código y crece o encoge según su contenido.

### Opción 2: solo iframe

Para gestores de contenidos que no permiten `<script>`. La altura es fija y, si el contenido no cabe, se desplaza por dentro.

```html
<iframe src="https://polisociolab.github.io/agenda/embed.html"
        title="Agenda de la Facultad" loading="lazy"
        style="width:100%;height:900px;border:0"></iframe>
```

### Opciones

| Opción | Valores | Por defecto |
| --- | --- | --- |
| `vista` | `dia`, `semana`, `mes`, `lista` | `mes`; en pantallas estrechas, `lista` |
| `tema` | `claro`, `oscuro`, `auto` (el del dispositivo) | `claro` |
| `categoria` | Una categoría de la hoja: solo se muestran sus actividades | todas |

- Con script: `<script src="https://polisociolab.github.io/agenda/embed.js" data-vista="lista" data-categoria="PoliSocioLAB"></script>`
- Con iframe: `https://polisociolab.github.io/agenda/embed.html?vista=lista&categoria=PoliSocioLAB`

## Archivos

Al cambiar un `.js` o `styles.css`, sube el número de `?v=` en `index.html` y al principio de `agenda.js` (el mismo en todos). Así ningún navegador mezcla archivos viejos y nuevos; las pruebas comprueban que coinciden.

| Archivo | Qué hace |
| --- | --- |
| `config.js` | Enlace a la hoja y colores de las categorías |
| `datos.js` | Lee la hoja e interpreta fechas, horas y columnas |
| `agenda.js` | Dibuja la agenda |
| `scripts/generar-ics.mjs` | Crea `agenda.ics` a partir de la hoja. `agenda.ics` no se edita a mano |
| `a/` | Una página por actividad, para la vista previa al compartirla. La crea `generar-ics.mjs`; no se edita a mano |
| `abrir.js`, `404.html` | Llevan de esas páginas a la agenda, también si la actividad es nueva o ha cambiado |
| `styles.css` | Diseño, con los mismos colores y letra que `/reservas/` |
| `theme.js` | Tema claro u oscuro, compartido con la portada y `/reservas/` |
| `nevada.js` | Nieve de la cabecera en diciembre, igual que en `/reservas/` |
| `embed.html`, `embed.js` | Versión incrustable. No deben cambiar de nombre ni de sitio: otras webs apuntan a ellos |

Probar en local (abrir `index.html` con doble clic no funciona):

```bash
python3 -m http.server 8080
```

Pasar las pruebas:

```bash
node --test tests/*.test.mjs
```
