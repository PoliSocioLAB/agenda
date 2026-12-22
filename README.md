# Agenda de la Facultad

Agenda de la Facultad de Ciencias Políticas y Sociología (UGR): <https://polisociolab.github.io/agenda/>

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
| `vista` | `mes`, `lista` | `mes` |
| `tema` | `claro`, `oscuro`, `auto` (el del dispositivo) | `claro` |

- Con script: `<script src="https://polisociolab.github.io/agenda/embed.js" data-vista="lista" data-tema="auto"></script>`
- Con iframe: `https://polisociolab.github.io/agenda/embed.html?vista=lista&tema=auto`

## Al cambiar la agenda

- `index.html` se puede modificar o sustituir entero. `embed.html` lo carga tal cual y solo oculta la cabecera.
- `embed.html` y `embed.js` no deben cambiar de nombre ni de sitio: otras webs apuntan a ellos.
- Si cambian la clase `.top` (cabecera), la clase `.wrap` (márgenes) o el botón `#vLista`, hay que actualizarlos en `embed.html`. Mientras tanto, la agenda se sigue viendo, pero con la cabecera o los márgenes originales, o sin abrirse en vista de lista.
