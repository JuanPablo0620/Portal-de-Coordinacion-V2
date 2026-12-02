/**
 * Dibuja el acta de compromisos como .docx y arma el borrador del mail.
 *
 * No se construye el documento desde cero: se parte de `assets/base-acta.docx`,
 * que es un acta real del Drive vaciada. Eso trae gratis lo que una librería de
 * Word no puede darnos: Montserrat INCRUSTADA en sus cuatro variantes (así se
 * ve igual en una PC que no la tiene instalada), el membrete en el encabezado,
 * los estilos y la numeración de viñetas. Sólo se reemplaza el marcador
 * `@@CUERPO@@` de `word/document.xml`.
 *
 * Si hay que cambiar el membrete o la tipografía, no se toca este archivo:
 * se vuelve a armar la base a partir de un acta nueva (ver docs del traspaso).
 * El XML de cada párrafo copia el de las actas existentes a propósito; si se
 * "simplifica", Word lo abre igual pero el acta deja de parecerse a las demás.
 *
 * JSZip se importa dentro de la función: sólo hace falta cuando alguien pide el
 * acta, y no tiene sentido cargarlo con la pantalla de Seguimiento.
 */
import baseUrl from '../assets/base-acta.docx?url';
import { armarActa, armarMail, diaMes, nombreCortoArea } from '../datos/actaCompromisos.js';

const NAVY_ACTA = '094171'; // el azul de las actas existentes, no el navy del portal
const TIPO_DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

const escapar = (t) =>
  String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const fuente = (f) => `<w:rFonts w:ascii="${f}" w:cs="${f}" w:eastAsia="${f}" w:hAnsi="${f}"/>`;
const tamanio = (n) => `<w:sz w:val="${n}"/><w:szCs w:val="${n}"/>`;
const propsRun = (f, n, antes = '', despues = '') => `<w:rPr>${fuente(f)}${antes}${tamanio(n)}${despues}</w:rPr>`;
const texto = (t) => `<w:t xml:space="preserve">${escapar(t)}</w:t>`;

const parrafoVacio = (sangria = 0) =>
  `<w:p><w:pPr><w:ind w:left="${sangria}" w:firstLine="0"/>${propsRun('Montserrat', 20)}</w:pPr></w:p>`;

function cuerpoXml(acta) {
  const propsSubtitulo = propsRun('Montserrat', 26, `<w:b w:val="1"/><w:bCs w:val="1"/><w:color w:val="${NAVY_ACTA}"/>`);
  const partes = [
    `<w:p><w:pPr><w:pStyle w:val="Title"/><w:spacing w:after="0" w:line="240" w:lineRule="auto"/><w:ind w:left="0" w:firstLine="0"/><w:jc w:val="center"/>${propsRun('Montserrat ExtraBold', 40)}</w:pPr><w:r>${propsRun('Montserrat ExtraBold', 40)}${texto(acta.titulo)}</w:r></w:p>`,
    `<w:p><w:pPr><w:pStyle w:val="Subtitle"/><w:ind w:left="720" w:hanging="360"/><w:jc w:val="center"/>${propsRun('Montserrat', 20)}</w:pPr><w:r>${propsSubtitulo}${texto(acta.secretaria)}</w:r></w:p>`,
    parrafoVacio(),
  ];

  for (const bloque of acta.bloques) {
    if (bloque.unidad) {
      const subrayado = propsRun('Montserrat', 20, '<w:b w:val="1"/><w:bCs w:val="1"/>', '<w:u w:val="single"/>');
      partes.push(`<w:p><w:pPr>${subrayado}</w:pPr><w:r>${subrayado}${texto(bloque.unidad.toLocaleUpperCase('es-AR'))}</w:r></w:p>`);
    }
    for (const item of bloque.items) {
      partes.push(
        `<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr><w:ind w:left="720" w:hanging="360"/>${propsRun('Montserrat', 20)}</w:pPr><w:r>${propsRun('Montserrat', 20)}${texto(item.accion)}</w:r></w:p>`,
      );
    }
    partes.push(parrafoVacio(720));
  }
  return partes.join('');
}

/** Nombre de archivo sin caracteres que Windows no acepta. */
export function nombreArchivoActa(area, fecha) {
  return `Compromisos ${nombreCortoArea(area)} ${diaMes(fecha).replace('/', '-')}.docx`.replace(/[\\/:*?"<>|]/g, '-');
}

/**
 * Enlace que abre Gmail con un borrador ya redactado. Gmail no acepta adjuntos
 * por URL: el acta se descarga aparte y se adjunta a mano. El destinatario queda
 * vacío porque el portal guarda los participantes como nombres, no como mails.
 */
export function urlBorradorGmail({ asunto, cuerpo }) {
  const q = new URLSearchParams({ view: 'cm', fs: '1', su: asunto, body: cuerpo });
  return `https://mail.google.com/mail/?${q.toString()}`;
}

export async function generarActaDocx(bd, datos) {
  const [{ default: JSZip }, respuesta] = await Promise.all([import('jszip'), fetch(baseUrl)]);
  if (!respuesta.ok) throw new Error('No se pudo cargar la base del acta.');

  const zip = await JSZip.loadAsync(await respuesta.arrayBuffer());
  const acta = armarActa(bd, datos);
  const xml = await zip.file('word/document.xml').async('string');
  if (!xml.includes('@@CUERPO@@')) throw new Error('La base del acta no tiene el marcador del cuerpo.');
  // Función de reemplazo: con un string, `$&` o `$1` dentro de un compromiso
  // se interpretarían como patrones y corromperían el texto.
  zip.file('word/document.xml', xml.replace('@@CUERPO@@', () => cuerpoXml(acta)));

  return {
    blob: await zip.generateAsync({ type: 'blob', mimeType: TIPO_DOCX, compression: 'DEFLATE' }),
    nombre: nombreArchivoActa(datos.area, datos.fecha),
    acta,
    mail: armarMail(acta, datos),
  };
}

/** Dispara la descarga en el navegador. */
export function descargarArchivo(blob, nombre) {
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  // Revocar en el mismo tick puede cortar la descarga en algunos navegadores.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
