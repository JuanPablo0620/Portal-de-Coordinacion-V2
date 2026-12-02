/**
 * Arma el contenido del acta de compromisos de un seguimiento.
 *
 * Es el documento que hoy se redacta a mano en Docs al terminar la reunión y se
 * manda por mail a quienes asistieron (carpeta «01. Compromisos» de cada área en
 * el Drive). El formato sale de las actas reales de Ambiente, Capital Humano,
 * Salud, Seguridad y Trabajo y Producción:
 *
 *   COMPROMISOS 02/12
 *   SECRETARÍA DE ...
 *   DIRECCIÓN DE ...                      ← un bloque por unidad
 *     • Acción comprometida
 *
 * Esto es lógica pura (sin JSX ni librería de Word): decide QUÉ va en el acta. Cómo se
 * dibuja en Word está en `utilidades/actaDocx.js`. Separarlos permite testear
 * el agrupamiento sin generar un archivo.
 *
 * Decisiones:
 * - Sin «Tema». Las actas del Drive escriben `Tema | acción`, pero el compromiso
 *   no tiene campo de tema y JP resolvió el 02/12/2026 dejarlo afuera por ahora
 *   (agregarlo toca el esquema de Supabase). Si se retoma, el candidato natural
 *   es el nombre del proyecto vinculado (`id_proyecto`).
 * - El bloque es la dirección si hay, y si no la subsecretaría. Los compromisos
 *   sin unidad van primero, sin título, directo bajo la secretaría — como en las
 *   actas de Salud.
 * - Los bloques siguen el orden del organigrama (`orden`), no el de carga: es el
 *   orden de los «Template compromisos» del Drive.
 */

const dosDigitos = (n) => String(n).padStart(2, '0');

/** «2026-12-02» → «02/12». Es el formato de los títulos de las actas. */
export function diaMes(fechaISO) {
  const [, mes, dia] = String(fechaISO ?? '').split('-');
  return mes && dia ? `${dosDigitos(dia)}/${dosDigitos(mes)}` : '';
}

/**
 * Posición de cada unidad en el organigrama: cada subsecretaría seguida de sus
 * direcciones, y al final las direcciones que dependen directo de la secretaría.
 */
function posiciones(bd, area) {
  const porOrden = (a, b) => (a.orden ?? 0) - (b.orden ?? 0);
  const subs = (bd?.subsecretarias ?? []).filter((s) => s.area === area).sort(porOrden);
  const dirs = (bd?.direcciones ?? []).filter((d) => d.area === area).sort(porOrden);
  const rango = new Map();
  let n = 0;
  for (const s of subs) {
    rango.set(`s:${s.id}`, n++);
    for (const d of dirs.filter((x) => x.id_subsecretaria === s.id)) rango.set(`d:${d.id}`, n++);
  }
  for (const d of dirs) if (!rango.has(`d:${d.id}`)) rango.set(`d:${d.id}`, n++);
  return rango;
}

/**
 * @param {object} bd  base del portal (subsecretarias, direcciones)
 * @param {{area: string, fecha: string, compromisos: object[]}} datos
 * @returns {{titulo: string, secretaria: string, bloques: {unidad: string|null, items: {accion: string}[]}[]}}
 */
export function armarActa(bd, { area, fecha, compromisos }) {
  const rango = posiciones(bd, area);
  const grupos = new Map();
  for (const c of compromisos ?? []) {
    const accion = String(c.descripcion ?? '').trim();
    if (!accion) continue;

    const dir = (bd?.direcciones ?? []).find((d) => d.id === c.id_direccion);
    const sub = (bd?.subsecretarias ?? []).find((s) => s.id === c.id_subsecretaria);
    // Un id que ya no está en el organigrama se trata como «sin unidad»: mejor
    // un compromiso bajo la secretaría que uno perdido o con un bloque vacío.
    const unidad = dir ?? sub ?? null;
    const clave = dir ? `d:${dir.id}` : sub ? `s:${sub.id}` : '';

    if (!grupos.has(clave)) {
      grupos.set(clave, { unidad: unidad ? unidad.nombre : null, items: [] });
    }
    grupos.get(clave).items.push({ accion });
  }

  const bloques = [...grupos.entries()]
    .sort(([a], [b]) => (rango.get(a) ?? -1) - (rango.get(b) ?? -1))
    .map(([, bloque]) => bloque);

  return {
    titulo: `COMPROMISOS ${diaMes(fecha)}`.trim(),
    secretaria: String(area ?? '').toLocaleUpperCase('es-AR'),
    bloques,
  };
}

/** «Secretaría de Ambiente y Servicios Públicos» → «Ambiente y Servicios Públicos». */
export function nombreCortoArea(area) {
  return String(area ?? '').replace(/^Secretar[ií]a de /i, '').trim() || 'el área';
}

/**
 * Asunto y cuerpo del mail con los compromisos, para quienes asistieron.
 *
 * El cuerpo repite los compromisos numerados —se leen sin abrir el adjunto— y
 * remite al acta. Sin saludo de hora («buenas tardes») porque se escribe en
 * un momento y se envía en otro. El mail no se envía desde el portal: se abre
 * como borrador en Gmail (ver `urlBorradorGmail` en actaDocx.js).
 */
export function armarMail(acta, { area, fecha }) {
  const corto = nombreCortoArea(area);
  const dm = diaMes(fecha);
  const lineas = [
    'Hola a todos,',
    '',
    `Les comparto los compromisos acordados en el seguimiento de ${corto} del ${dm}. Los dejo también en el documento adjunto.`,
    '',
  ];
  let n = 0;
  for (const bloque of acta.bloques) {
    if (bloque.unidad) lineas.push(bloque.unidad.toLocaleUpperCase('es-AR'));
    for (const item of bloque.items) lineas.push(`${++n}. ${item.accion}`);
    lineas.push('');
  }
  lineas.push('Quedo atento a cualquier consulta.', '', 'Saludos,');
  return { asunto: `Compromisos del seguimiento de ${corto} - ${dm}`, cuerpo: lineas.join('\n') };
}
