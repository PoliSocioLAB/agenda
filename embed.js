/* Incrusta la agenda y ajusta su altura al contenido. Instrucciones en README.md.
   No cambies el nombre de este archivo: su dirección está pegada en otras webs. */
(() => {
  const script = document.currentScript;
  const url = new URL('embed.html', script.src);
  for (const opcion of ['vista', 'tema', 'categoria']) {
    if (script.dataset[opcion]) url.searchParams.set(opcion, script.dataset[opcion]);
  }

  const marco = document.createElement('iframe');
  marco.title = 'Agenda de la Facultad';
  marco.style.cssText = 'display:block;width:100%;height:900px;border:0';

  addEventListener('message', ev => {
    if (ev.source !== marco.contentWindow || ev.origin !== url.origin) return;
    if (ev.data?.tipo === 'agenda-altura' && ev.data.altura > 0) marco.style.height = ev.data.altura + 'px';
  });

  marco.src = url;
  script.after(marco);
})();
