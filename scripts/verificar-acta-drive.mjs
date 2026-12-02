/**
 * «Enviar compromisos» crea el acta como Google Doc al preparar el envío, en
 * Chrome, con Google y sesión ficticios. Nunca consulta cuentas reales ni
 * escribe en Drive de verdad.
 *
 * Recorre el flujo entero: el portal tiene un seguimiento realizado con
 * compromisos, la carpeta Compromisos del Drive (simulado) no tiene documento de
 * esa fecha, «Preparar envío» crea el acta, se decodifica el .docx que se habría
 * subido, se ofrece el enlace para editarla en Docs y se sigue hasta el borrador
 * de Gmail con el PDF adjunto. Después se vuelve a preparar el envío (como
 * después de editar el Doc) y se comprueba que NO se crea una segunda acta.
 *
 * Uso: node scripts/verificar-acta-drive.mjs [carpeta-para-las-capturas]
 */
import { build, mergeConfig, preview } from 'vite';
import { chromium } from 'playwright';
import JSZip from 'jszip';
import { mkdtemp, rm, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import configuracion from '../vite.config.js';

const carpeta = await mkdtemp(join(tmpdir(), 'portal-acta-drive-'));
const rutaDoble = (nombre) => fileURLToPath(new URL(`../pruebas/humo/${nombre}-doble.js`, import.meta.url));
const capturas = process.argv[2] ?? join(tmpdir(), 'portal-acta-qa');
const errores = [];
const consultasGoogle = [];
let servidor;
let navegador;

const AREA = 'Secretaría de Área de prueba';
const MIME_DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const MIME_DOC = 'application/vnd.google-apps.document';
const ENLACE_DOC = 'https://docs.google.com/document/d/acta-creada-123/edit';
const ACTA_CREADA = { id: 'acta-creada-123', name: 'Compromisos Área de prueba 14/10', mimeType: MIME_DOC, webViewLink: ENLACE_DOC };

try {
  await build(mergeConfig(configuracion, {
    configFile: false, logLevel: 'error',
    define: {
      'import.meta.env.VITE_GOOGLE_CLIENT_ID': JSON.stringify('cliente-ficticio.apps.googleusercontent.com'),
      'import.meta.env.VITE_GOOGLE_SEGUIMIENTO_FOLDER_ID': JSON.stringify('raiz-prueba-123'),
    },
    build: { outDir: carpeta, emptyOutDir: true },
    plugins: [{
      name: 'acta-dobles-solo-prueba', enforce: 'pre',
      resolveId(fuente) {
        for (const nombre of ['sesion', 'tienda']) if (fuente.endsWith(`/estado/${nombre}.js`)) return rutaDoble(nombre);
      },
      transform(codigo, id) {
        if (id === rutaDoble('tienda')) {
          return codigo + `
import { bdVacia } from "../../src/datos/esquema.js";
establecerBD({
  ...bdVacia(),
  direcciones: [{ id: 'dir-prueba', area: ${JSON.stringify(AREA)}, id_subsecretaria: null, nombre: 'Dirección de Prueba', orden: 1 }],
  seguimientos: [{ id: 'seg-prueba', area: ${JSON.stringify(AREA)}, fecha: '2026-10-14', tipo: 'realizado' }],
  compromisos: [
    { id: 'c1', origen_tipo: 'seguimiento', id_origen: 'seg-prueba', id_direccion: 'dir-prueba', descripcion: 'Relevar luminarias de prueba & <sobreencendidas>.' },
    { id: 'c2', origen_tipo: 'seguimiento', id_origen: 'seg-prueba', descripcion: 'Compromiso sin unidad.' },
  ],
});`;
        }
      },
    }],
  }));
  servidor = await preview({ configFile: false, build: { outDir: carpeta }, preview: { host: '127.0.0.1', port: 5188, strictPort: true } });
  navegador = await chromium.launch({ channel: 'chrome', headless: true });
  const pagina = await navegador.newPage({ viewport: { width: 1440, height: 1000 } });
  pagina.on('pageerror', (error) => errores.push(error.message));
  pagina.on('console', (mensaje) => { if (mensaje.type() === 'error') errores.push(mensaje.text()); });
  await pagina.route('https://accounts.google.com/gsi/client', (ruta) => ruta.fulfill({ contentType: 'application/javascript', body: `
    window.google = { accounts: { oauth2: {
      hasGrantedAllScopes: () => true,
      initTokenClient: (opciones) => ({requestAccessToken: () => opciones.callback({access_token: 'token-ficticio', expires_in: 3600})})
    } } };
  ` }));

  const evento = {
    id: 'reunion-prueba', summary: 'Seguimiento Área de prueba',
    start: { dateTime: '2026-10-14T14:30:00-03:00' }, location: 'Sala de prueba',
    attendees: [{ email: 'area@example.test' }, { email: 'equipo@example.test' }],
  };
  const anterior = { id: 'word-prueba-123', name: '04. Compromisos Área de prueba 14/09.docx', mimeType: MIME_DOCX };
  const fichero = (id, name) => ({ id, name, mimeType: 'application/vnd.google-apps.folder' });
  let subidaActa = null;
  let exportaciones = 0;
  let mailMime = '';

  const contestar = async (ruta) => {
    const peticion = ruta.request();
    const url = new URL(peticion.url());
    consultasGoogle.push({ url: url.pathname, metodo: peticion.method() });
    const p = url.pathname;
    if (p.endsWith('/profile')) return ruta.fulfill({ json: { emailAddress: 'equipo@example.test' } });
    if (p.endsWith('/settings/sendAs')) return ruta.fulfill({ json: { sendAs: [{ sendAsEmail: 'equipo@example.test', isPrimary: true, isDefault: true, signature: '<div>Firma de prueba</div>' }] } });
    if (p.endsWith('/calendarList')) return ruta.fulfill({ json: { items: [{ id: 'calendario-prueba', summary: 'Calendario de prueba', primary: true }] } });
    if (p.endsWith('/events')) return ruta.fulfill({ json: { items: [evento] } });
    if (p.endsWith('/events/reunion-prueba')) return ruta.fulfill({ json: evento });
    if (p.endsWith('/files/raiz-prueba-123')) return ruta.fulfill({ json: fichero('raiz-prueba-123', 'Secretarías') });
    // El acta que subió el portal: se la reconoce por su marca; se devuelve como archivo de Drive.
    if (p === '/upload/drive/v3/files' && peticion.method() === 'POST' && (peticion.postData() ?? '').includes('actaPortal')) {
      subidaActa = { url: peticion.url(), cuerpo: peticion.postData() };
      return ruta.fulfill({ json: ACTA_CREADA });
    }
    // Es un Google Doc: se exporta directo a PDF, sin copia temporal.
    if (p.endsWith('/files/acta-creada-123/export')) {
      exportaciones += 1;
      return ruta.fulfill({ contentType: 'application/pdf', body: '%PDF-1.4\nPDF ficticio para probar el flujo\n%%EOF' });
    }
    if (p.endsWith('/files/acta-creada-123')) return ruta.fulfill({ json: ACTA_CREADA });
    if (p.endsWith('/drive/v3/files')) {
      const q = url.searchParams.get('q') ?? '';
      const files = q.includes('raiz-prueba-123') ? [fichero('area-prueba-123', '03. Área de prueba')]
        : q.includes('area-prueba-123') ? [fichero('seguimiento-prueba-123', 'Seguimiento')]
          : q.includes('seguimiento-prueba-123') ? [fichero('ppts-prueba-123', 'PPTS'), fichero('compromisos-prueba-123', 'Compromisos')]
            : q.includes('compromisos-prueba-123') ? [anterior] : [];
      return ruta.fulfill({ json: { files } });
    }
    if (p.endsWith('/users/me/drafts')) {
      mailMime = peticion.postData();
      return ruta.fulfill({ json: { id: 'borrador-prueba', message: { id: 'mensaje-prueba' } } });
    }
    throw new Error('Consulta de Google inesperada: ' + p);
  };
  // El build toma el `.env.local` real: sin esto el portal consultaría Supabase de verdad.
  const consultasSupabase = [];
  await pagina.route('**/*.supabase.co/**', (ruta) => {
    consultasSupabase.push(ruta.request().url());
    return ruta.fulfill({ json: [] });
  });
  await pagina.route('https://www.googleapis.com/**', contestar);
  await pagina.route('https://gmail.googleapis.com/**', contestar);

  await pagina.goto('http://127.0.0.1:5188/seguimiento');
  await pagina.getByRole('button', { name: 'Enviar compromisos', exact: true }).click();
  const dialogo = pagina.getByRole('dialog', { name: 'Enviar compromisos', exact: true });
  await dialogo.getByRole('button', { name: 'Conectar mi cuenta de Google' }).click();
  await dialogo.getByRole('button', { name: 'Buscar reuniones' }).click();
  await dialogo.getByRole('button', { name: 'Buscar carpetas' }).click();
  await dialogo.getByLabel('Carpeta de la secretaría', { exact: true }).selectOption('area-prueba-123');

  // 1. No hay documento del 14/10 en Drive y el portal tiene 2 compromisos: se avisa que se va a crear.
  const preparar = dialogo.getByRole('button', { name: 'Preparar envío', exact: true });
  const aviso = dialogo.getByText(/el portal tiene 2 compromisos cargados/);
  await aviso.waitFor();
  assert.equal(await dialogo.getByLabel('Compromisos de esta reunión', { exact: true }).inputValue(), '', 'antes de preparar no debe haber acta elegida');
  assert.equal(subidaActa, null, 'no debe crear nada hasta preparar el envío');
  await mkdir(capturas, { recursive: true });
  await preparar.scrollIntoViewIfNeeded();
  await dialogo.screenshot({ path: join(capturas, 'antes-de-preparar.png') });

  // 2. «Preparar envío» la crea: sube UN archivo, a la carpeta Compromisos, como Google Doc.
  await preparar.click();
  const guardar = dialogo.getByRole('button', { name: 'Guardar borrador en Gmail' });
  await guardar.waitFor();
  assert.ok(subidaActa, 'no se subió el acta');
  const metadatos = JSON.parse(subidaActa.cuerpo.match(/Content-Type: application\/json; charset=UTF-8\r\n\r\n(\{.*\})\r\n/)[1]);
  assert.equal(metadatos.name, 'Compromisos Área de prueba 14/10');
  assert.equal(metadatos.mimeType, MIME_DOC, 'tiene que pedir la conversión a Google Docs');
  assert.deepEqual(metadatos.parents, ['compromisos-prueba-123']);
  assert.equal(metadatos.appProperties.actaPortal, 'compromisos-prueba-123:2026-10-14');
  assert.match(subidaActa.url, /supportsAllDrives=true/);
  assert.match(subidaActa.cuerpo, new RegExp(`Content-Type: ${MIME_DOCX.replaceAll('.', '\\.')}`));

  // 3. El .docx que viajó es un Word válido con el contenido y el formato esperados.
  const base64 = subidaActa.cuerpo.match(/Content-Transfer-Encoding: base64\r\n\r\n([\s\S]*?)\r\n--/)[1];
  const docx = await JSZip.loadAsync(Buffer.from(base64, 'base64'));
  const xml = await docx.file('word/document.xml').async('string');
  const texto = xml.replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, '');
  assert.match(texto, /COMPROMISOS 14\/10/);
  assert.match(texto, /SECRETARÍA DE ÁREA DE PRUEBA/);
  assert.match(texto, /DIRECCIÓN DE PRUEBA\nRelevar luminarias de prueba &amp; &lt;sobreencendidas&gt;\./);
  assert.ok(texto.indexOf('Compromiso sin unidad.') < texto.indexOf('DIRECCIÓN DE PRUEBA'), 'lo que no tiene unidad va primero');
  assert.ok(Object.keys(docx.files).some((n) => n.endsWith('Montserrat-regular.ttf')), 'falta Montserrat incrustada');
  assert.ok(Object.keys(docx.files).some((n) => n.startsWith('word/media/')), 'falta el membrete');
  assert.ok(!xml.includes('@@CUERPO@@'));

  // 4. Revisión: enlace para editar el acta en Docs, y el PDF sale del Doc (exportado directo).
  // El enlace va arriba de la revisión, junto al botón de volver: se ve sin desplazarse.
  const enlace = dialogo.getByRole('link', { name: 'Editar el acta en Google Docs' });
  assert.equal(await enlace.getAttribute('href'), ENLACE_DOC);
  await dialogo.getByText(/Si la editás, volvé acá/).waitFor();
  assert.equal(exportaciones, 1);
  await dialogo.screenshot({ path: join(capturas, 'borrador.png') });

  // 5. Como después de editar el Doc: se vuelve atrás y se prepara de nuevo. NO se crea otra acta
  //    (ya está en la lista y elegida) y el PDF se exporta otra vez, ahora con los cambios.
  await dialogo.getByRole('button', { name: 'Editar reunión o materiales' }).click();
  assert.equal(await dialogo.getByLabel('Compromisos de esta reunión', { exact: true }).inputValue(), 'acta-creada-123');
  assert.equal(await dialogo.getByText(/el portal tiene 2 compromisos cargados/).count(), 0, 'ya no corresponde el aviso de crear');
  await dialogo.getByRole('button', { name: 'Preparar envío', exact: true }).click();
  await guardar.waitFor();
  assert.equal(exportaciones, 2, 'el PDF se genera de nuevo');
  assert.equal(consultasGoogle.filter((r) => r.url === '/upload/drive/v3/files' && r.metodo === 'POST').length, 1, 'una sola subida: no se duplica el acta');

  // 6. Borrador de Gmail con el PDF adjunto.
  await dialogo.getByLabel('Revisé los destinatarios, el mensaje y el PDF de compromisos.', { exact: true }).check();
  await guardar.click();
  await dialogo.getByText('Compromisos guardados en Borradores', { exact: true }).waitFor();
  assert.match(mailMime, /To: area@example.test/);
  assert.match(mailMime, /Content-Type: application\/pdf/);
  assert.equal(consultasGoogle.some((r) => r.url.endsWith('/send')), false, 'no debe enviar nada');

  assert.deepEqual(errores, []);
  console.log('✓ Chrome: reunión → carpeta → «Preparar envío» crea el Google Doc (.docx válido) en Compromisos → enlace para editarlo → PDF → borrador Gmail.');
  console.log('✓ Volver a preparar el envío no duplica el acta y regenera el PDF.');
  console.log('✓ No hubo envíos de correos ni consultas a cuentas reales.');
  console.log('Capturas: ' + capturas);
} finally {
  await navegador?.close();
  await servidor?.httpServer?.close();
  if (dirname(carpeta) === tmpdir() && basename(carpeta).startsWith('portal-acta-drive-')) await rm(carpeta, { recursive: true, force: true });
}
