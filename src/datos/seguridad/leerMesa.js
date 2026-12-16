/**
 * Lee una Mesa Operativa (PDF) en el navegador y la devuelve interpretada.
 *
 * Mismo criterio que `bacheo/leerPdf.js`: pdf.js se importa adentro de la
 * función para que quede en un fragmento aparte que solo descarga quien carga
 * una mesa, y para que la prueba de humo no lo evalúe.
 *
 * A diferencia de la planilla de Bacheo, la mesa tiene treinta y pico de
 * páginas y la tabla de eventos no siempre está en la misma (la 4, o la 5 en
 * la del 9-6): se lee el texto de todas y `interpretarMesa` busca la que es.
 * El PDF no se sube a ningún lado.
 */
import { interpretarMesa } from './mesa.js';

let pdfjs = null;
async function cargarPdfjs() {
  if (pdfjs) return pdfjs;
  const [modulo, worker] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);
  modulo.GlobalWorkerOptions.workerSrc = worker.default;
  pdfjs = modulo;
  return pdfjs;
}

/**
 * @param {File} archivo
 * @returns {Promise<object>} lo que devuelve `interpretarMesa`, más `nombre`
 */
export async function leerMesa(archivo) {
  const { getDocument } = await cargarPdfjs();
  const documento = await getDocument({ data: new Uint8Array(await archivo.arrayBuffer()) }).promise;
  try {
    const paginas = [];
    for (let i = 1; i <= documento.numPages; i++) {
      const contenido = await (await documento.getPage(i)).getTextContent();
      paginas.push(contenido.items.map((x) => (typeof x.str === 'string' ? x.str : '')).join(' '));
    }
    return { nombre: archivo.name, ...interpretarMesa(archivo.name, paginas) };
  } finally {
    documento.destroy();
  }
}
