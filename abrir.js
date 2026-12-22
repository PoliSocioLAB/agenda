/* Lleva de la página de una actividad (/a/2026-12-23-juegos-de-mesa/) a la agenda con ella abierta.
   También lo usa 404.html: así funcionan los enlaces a actividades recién añadidas, cambiadas o borradas. */
(() => {
  const [, dia, actividad] = location.pathname.match(/\/a\/(\d{4}-\d{2}-\d{2})-([a-z\d-]+)\/?$/) ?? [];
  if (!dia) return;
  const agenda = new URL('./', document.currentScript.src);
  agenda.search = new URLSearchParams({ dia, actividad });
  location.replace(agenda);
})();
