/**
 * Calendario mensual de eventos para descargar en PDF (una hoja A4 apaisada).
 *
 * Nació de un pedido del 30/11/2026: el jefe pidió "el calendario de eventos"
 * para circular, y el diseño que se aprobó es este, armado primero como PDF
 * aparte. Por eso no se reutiliza la grilla de `Calendario.jsx`: aquella es
 * interactiva y compacta para pantalla; ésta prioriza que se lea impresa
 * (nombre, lugar, hora, sigla del área y estado en cada evento).
 *
 * Cómo se genera el PDF: con el diálogo de impresión del navegador, igual que
 * Reportes y el tablero de secretarías — así no se suma una librería de PDF.
 * La hoja se imprime desde un iframe oculto y no desde la página, porque la
 * hoja de impresión del portal (`impresion.css`) fija A4 vertical y oculta
 * controles; mezclar las dos cosas rompía una o la otra.
 *
 * Los colores salen de los tokens del portal: el iframe copia las hojas de
 * estilo de la página, y como su `:root` no tiene `data-tema`, imprime siempre
 * con los valores claros aunque la persona use BlueNight.
 *
 * `armarHtmlCalendario` es pura (sin DOM) para poder probarla con node.
 */

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

/**
 * Solo los feriados nacionales inamovibles (Ley 27.399): caen siempre el mismo
 * día. Los trasladables y Carnaval cambian cada año por decreto; ponerlos fijos
 * acá marcaría feriados que no son.
 */
const FERIADOS_INAMOVIBLES = {
  '01-01': 'Año Nuevo',
  '03-24': 'Feriado',
  '04-02': 'Feriado',
  '05-01': 'Feriado',
  '05-25': 'Feriado',
  '06-20': 'Feriado',
  '07-09': 'Feriado',
  '12-08': 'Feriado',
  '12-25': 'Navidad',
};

const TEXTO_ESTADO = { previsto: 'Previsto', confirmado: 'Confirmado', realizado: 'Realizado', suspendido: 'Suspendido' };
const ORDEN_ESTADO = ['confirmado', 'previsto', 'realizado', 'suspendido'];

/** Lo que viene de la base es texto libre cargado por personas: se escapa siempre. */
function escapar(texto) {
  return String(texto ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const dosDigitos = (n) => String(n).padStart(2, '0');
const iso = (anio, mes, dia) => `${anio}-${dosDigitos(mes + 1)}-${dosDigitos(dia)}`;

/** `18:00` → `18 h`; `10:30` → `10.30 h`. */
export function textoHora(hora) {
  const [h, m] = String(hora ?? '').split(':');
  if (!h) return '';
  return m && m !== '00' ? `${Number(h)}.${m} h` : `${Number(h)} h`;
}

/** `5 y 6/12`, `5 al 7/12` o `28/11 al 2/12`, según el rango. */
export function textoRango(desde, hasta) {
  const [, md, dd] = desde.split('-').map(Number);
  const [, mh, dh] = hasta.split('-').map(Number);
  if (md !== mh) return `${dd}/${md} al ${dh}/${mh}`;
  return dh - dd === 1 ? `${dd} y ${dh}/${mh}` : `${dd} al ${dh}/${mh}`;
}

function sumarDias(fechaIso, dias) {
  const d = new Date(`${fechaIso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/**
 * @param {object} p
 * @param {number} p.anio
 * @param {number} p.mes            0 = enero, como en `useMesVisible`
 * @param {Array}  p.eventos        los del mes, ya filtrados; cada uno con
 *                                  `identidad` = resultado de `identidadArea()`
 * @param {string} p.hoy            ISO, para la fecha de corte
 * @param {string} [p.filtroArea]   si el calendario estaba filtrado, se aclara
 */
export function armarHtmlCalendario({ anio, mes, eventos, hoy, filtroArea = '' }) {
  const primerDia = iso(anio, mes, 1);
  const diasEnMes = new Date(Date.UTC(anio, mes + 1, 0)).getUTCDate();
  const ultimoDia = iso(anio, mes, diasEnMes);

  // Cada evento se reparte en los días que dura, dentro del mes.
  const porDia = new Map();
  for (const evento of eventos) {
    const inicio = String(evento.fecha ?? '').slice(0, 10);
    if (!inicio) continue;
    const hastaCargado = String(evento.fecha_hasta ?? '').slice(0, 10);
    const fin = hastaCargado && hastaCargado > inicio ? hastaCargado : inicio;
    for (let dia = inicio; dia <= fin; dia = sumarDias(dia, 1)) {
      if (dia < primerDia || dia > ultimoDia) continue;
      if (!porDia.has(dia)) porDia.set(dia, []);
      porDia.get(dia).push({ evento, continuacion: dia !== inicio, rango: fin !== inicio ? textoRango(inicio, fin) : '' });
    }
  }

  // La grilla arranca el lunes de la semana del día 1 y termina el domingo de la del último.
  const desplazamiento = (new Date(`${primerDia}T00:00:00Z`).getUTCDay() + 6) % 7;
  const totalCeldas = Math.ceil((desplazamiento + diasEnMes) / 7) * 7;
  const inicioGrilla = sumarDias(primerDia, -desplazamiento);

  let celdas = DIAS.map((d) => `<div class="dow">${d}</div>`).join('');
  for (let i = 0; i < totalCeldas; i++) {
    const dia = sumarDias(inicioGrilla, i);
    const fuera = dia < primerDia || dia > ultimoDia;
    const feriado = !fuera && FERIADOS_INAMOVIBLES[dia.slice(5)];
    const lista = fuera ? [] : porDia.get(dia) ?? [];
    celdas +=
      `<div class="day${fuera ? ' out' : ''}${feriado ? ' fer' : ''}">` +
      `<div class="n">${Number(dia.slice(8))}${feriado ? `<em>${feriado}</em>` : ''}</div>` +
      lista.map(htmlEvento).join('') +
      '</div>';
  }

  const conteo = Object.fromEntries(ORDEN_ESTADO.map((e) => [e, eventos.filter((ev) => (ev.estado || 'previsto') === e).length]));
  const kpis =
    `<div class="kpi"><b>${eventos.length}</b><small>Eventos</small></div>` +
    ORDEN_ESTADO.filter((e) => conteo[e] > 0)
      .map((e) => `<div class="kpi ${e}"><b>${conteo[e]}</b><small>${TEXTO_ESTADO[e]}s</small></div>`)
      .join('');

  const areas = new Map();
  for (const evento of eventos) areas.set(evento.identidad.sigla, evento.identidad);
  const leyenda = [...areas.values()]
    .sort((a, b) => a.sigla.localeCompare(b.sigla))
    .map((a) => `<span><i style="background:${a.borde}"></i>${escapar(a.sigla)} · ${escapar(a.nombreArea)}</span>`)
    .join('');

  const corte = `${hoy.slice(8, 10)}/${hoy.slice(5, 7)}/${hoy.slice(0, 4)}`;
  const titulo = `Calendario de eventos · ${MESES[mes]} ${anio}`;

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<title>${escapar(titulo)}</title>
<style>${ESTILOS}</style>
</head>
<body class="calendario-pdf">
<header>
  <div>
    <h1>Calendario de eventos · <span>${MESES[mes]} ${anio}</span></h1>
    <div class="sub">Eventos cargados en el Portal de Coordinación${filtroArea ? ` · Área: ${escapar(filtroArea)}` : ''} · Corte al ${corte}</div>
  </div>
  <div class="kpis">${kpis}</div>
</header>
<div class="cal">${celdas}</div>
<footer>
  <div class="leg">${leyenda}<span><i class="fer-muestra"></i>Feriado nacional</span></div>
  <div class="notes">Estado según el portal: <b class="est confirmado">Confirmado</b> o <b class="est previsto">Previsto</b>.</div>
</footer>
${eventos.length === 0 ? '<p class="vacio">No hay eventos cargados en el portal para este mes.</p>' : ''}
</body>
</html>`;
}

function htmlEvento({ evento, continuacion, rango }) {
  const { identidad } = evento;
  const estado = evento.estado || 'previsto';
  const nombre = escapar(evento.nombre) + (rango && !continuacion ? ` (${rango})` : '');
  const detalle = [escapar(evento.lugar), continuacion ? '' : textoHora(evento.hora)].filter(Boolean).join(' · ');
  return (
    `<div class="ev${continuacion ? ' cont' : ''}" style="border-color:${identidad.borde};background:${identidad.fondo}">` +
    `<div class="t">${nombre}</div>` +
    (detalle ? `<div class="m">${detalle}</div>` : '') +
    `<div class="f"><span class="sig" style="color:${identidad.color}">${escapar(identidad.sigla)}</span>` +
    `<span class="est ${estado}">${TEXTO_ESTADO[estado] ?? escapar(estado)}</span></div>` +
    '</div>'
  );
}

/* Todo por token: las variables las aporta la hoja del portal copiada al iframe. */
const ESTILOS = `
@page { size: A4 landscape; margin: 8mm 10mm; }
html, body { height: auto !important; overflow: visible !important; background: #fff !important; }
body.calendario-pdf { width: 277mm; margin: 0; font-family: var(--font-sans); color: var(--color-tinta);
  -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.calendario-pdf * { box-sizing: border-box; }
.calendario-pdf header { display: flex; justify-content: space-between; align-items: flex-end; gap: 6mm;
  border-bottom: 2.2px solid var(--color-institucional-navy); padding-bottom: 2.4mm; margin-bottom: 3mm; }
.calendario-pdf h1 { margin: 0; font-size: 18pt; color: var(--color-institucional-navy); font-weight: 700; letter-spacing: -.2px; }
.calendario-pdf h1 span { color: var(--color-institucional-naranja); }
.calendario-pdf .sub { font-size: 8pt; color: var(--color-gris); margin-top: .8mm; }
.calendario-pdf .kpis { display: flex; gap: 6mm; text-align: right; }
.calendario-pdf .kpi b { display: block; font-size: 17pt; color: var(--color-institucional-navy); line-height: 1; }
.calendario-pdf .kpi.previsto b { color: var(--color-institucional-naranja); }
.calendario-pdf .kpi small { font-size: 6.8pt; color: var(--color-gris); text-transform: uppercase; letter-spacing: .3px; }
.calendario-pdf .cal { display: grid; grid-template-columns: repeat(5, 1fr) 1.9fr 1.1fr;
  border-top: 1px solid var(--color-borde); border-left: 1px solid var(--color-borde); }
.calendario-pdf .dow { background: var(--color-institucional-navy); color: #fff; font-size: 7.6pt; font-weight: 600;
  text-transform: uppercase; letter-spacing: .5px; padding: 1.3mm 2mm; }
.calendario-pdf .day { border-right: 1px solid var(--color-borde); border-bottom: 1px solid var(--color-borde);
  padding: 1.3mm 1.6mm; min-height: 14mm; break-inside: avoid; }
.calendario-pdf .day.out { background: var(--color-sindato-suave); }
.calendario-pdf .day.out .n { color: var(--color-sindato); }
.calendario-pdf .day.fer, .calendario-pdf .fer-muestra { background: var(--color-acento-suave); }
.calendario-pdf .n { font-size: 10.5pt; font-weight: 700; color: var(--color-institucional-navy); display: flex;
  justify-content: space-between; align-items: baseline; margin-bottom: 1mm; }
.calendario-pdf .n em { font-style: normal; font-size: 6.4pt; font-weight: 600; color: var(--color-institucional-naranja);
  text-transform: uppercase; letter-spacing: .3px; }
.calendario-pdf .ev { font-size: 7.4pt; line-height: 1.25; padding: .7mm 1.3mm .8mm 1.8mm; border-left: 2.5px solid;
  margin-bottom: .8mm; border-radius: 0 1.5px 1.5px 0; break-inside: avoid; }
.calendario-pdf .ev .t { font-weight: 600; color: var(--color-tinta); }
.calendario-pdf .ev .m { color: var(--color-gris); font-size: 6.8pt; }
.calendario-pdf .ev .f { display: flex; justify-content: space-between; align-items: center; margin-top: .2mm; font-size: 6.2pt; }
.calendario-pdf .ev.cont { opacity: .7; }
.calendario-pdf .sig { font-weight: 700; letter-spacing: .4px; }
.calendario-pdf .est { font-weight: 600; text-transform: uppercase; letter-spacing: .3px; color: var(--color-gris); }
.calendario-pdf .est.confirmado { color: var(--color-institucional-navy); }
.calendario-pdf .est.suspendido { color: var(--color-vencido-texto); }
.calendario-pdf .notes .est { text-transform: none; letter-spacing: 0; }
.calendario-pdf footer { display: flex; justify-content: space-between; gap: 6mm; margin-top: 2.6mm; font-size: 6.8pt;
  color: var(--color-gris); line-height: 1.35; }
.calendario-pdf .leg { display: flex; flex-wrap: wrap; gap: 1.5mm 4.5mm; align-items: center; }
.calendario-pdf .leg i { display: inline-block; width: 2.6mm; height: 2.6mm; margin-right: 1mm; vertical-align: -.3mm; }
.calendario-pdf .fer-muestra { border: 1px solid var(--color-institucional-naranja); }
.calendario-pdf .notes { text-align: right; white-space: nowrap; }
.calendario-pdf .vacio { margin-top: 4mm; font-size: 9pt; color: var(--color-gris); text-align: center; }
`;

/** Alto útil de A4 apaisada con los márgenes de `@page`, en px CSS (96 dpi). */
const ALTO_UTIL_PX = ((210 - 16) / 25.4) * 96;

/**
 * Imprime el HTML desde un iframe oculto. El navegador ofrece "Guardar como
 * PDF". Si un mes viene muy cargado, se reduce la escala para que siga
 * entrando en una sola hoja en vez de partir el calendario en dos.
 */
export function imprimirCalendario(html) {
  const marco = document.createElement('iframe');
  marco.setAttribute('aria-hidden', 'true');
  marco.tabIndex = -1;
  // Fuera de pantalla pero con tamaño real: con `display:none` no se diagrama.
  Object.assign(marco.style, { position: 'fixed', left: '-10000px', top: '0', width: '277mm', height: '194mm', border: '0' });

  const hojas = [...document.querySelectorAll('link[rel="stylesheet"], style')].map((n) => n.outerHTML).join('');
  marco.srcdoc = html.replace('<style>', `${hojas}<style>`);

  marco.onload = () => {
    const ventana = marco.contentWindow;
    const cuerpo = marco.contentDocument.body;
    const alto = cuerpo.scrollHeight;
    if (alto > ALTO_UTIL_PX) cuerpo.style.zoom = String(Math.floor((ALTO_UTIL_PX / alto) * 100) / 100);
    const quitar = () => setTimeout(() => marco.remove(), 0);
    ventana.addEventListener('afterprint', quitar, { once: true });
    ventana.focus();
    ventana.print();
  };
  document.body.appendChild(marco);
}
