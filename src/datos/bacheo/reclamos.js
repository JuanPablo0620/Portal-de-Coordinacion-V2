/**
 * Reclamos de bacheo: leerlos del My Maps del área y cruzarlos con la
 * programación.
 *
 * La fuente es el My Maps «Obras Públicas - Caseros y Ciudadela - solo baches»
 * que le pasaron a JP (20/11/2026), el mismo que usaba el mapa de bacheo de
 * afuera del portal. Se lee en vivo y no se copia a Supabase: el área lo sigue
 * editando y una copia quedaría vieja sin que nadie se entere. Google sirve el
 * KML con `Access-Control-Allow-Origin: *`, así que no hace falta proxy.
 *
 * El id del mapa va en `VITE_MYMAPS_RECLAMOS_BACHEO` y no en el código porque
 * el repositorio es público y el historial no se borra.
 *
 * Regla del cruce (Tomás, 09/12/2026): un reclamo está en curso si tiene a 50 m o
 * menos un trabajo programado, de cualquier tipo. Es la misma distancia del sheet
 * «Seguimiento Bacheo» (`RADIO_M` en `seguimiento.py`); si se cambia acá, hay que
 * cambiarla allá. El sheet no cuenta sellado, pintura ni viales: los totales pueden diferir.
 *
 * Este archivo es lógica pura (sin DOM): el KML se lee con expresiones
 * regulares y no con DOMParser para que las pruebas corran en Node.
 */
import { aFormaMapa, contiene } from './geometria.js';
import { esTodoAltosDePodesta, geometriaParaCruce } from './barrios.js';

/** Hasta cuántos metros un trabajo atiende un reclamo (200 m hasta el 09/12/2026). */
export const METROS_CON_TRABAJO = 50;

/** Lunes de la semana del primer reclamo con fecha (22/09/2026): piso para los que no la tienen. */
export const LUNES_PRIMER_RECLAMO = '2026-09-21';

export const ESTADOS_RECLAMO = Object.freeze({
  con_trabajo: 'En curso',
  anterior: 'Ya tuvo un trabajo programado',
  sin_trabajo: 'Sin trabajo en el período',
});

/**
 * Puntos del My Maps mal ubicados, corregidos acá porque el mapa es del área.
 * La corrección vale solo mientras el punto siga donde estaba (`lat`, `lng`): si
 * el área lo mueve, manda el My Maps. Coordenadas nuevas: esquina del Geoportal.
 */
const CORRECCIONES_MY_MAPS = [
  // Caía 845 m fuera del partido (02/12/2026).
  { ubicacion: 'Ricchieri y San Ignacio', lat: -34.63904, lng: -58.56412, a: { lat: -34.624545, lng: -58.539022 } },
];

function corregido(r) {
  const c = CORRECCIONES_MY_MAPS.find(
    (x) => x.ubicacion === r.ubicacion && Math.abs(x.lat - r.lat) < 1e-4 && Math.abs(x.lng - r.lng) < 1e-4,
  );
  return c ? { ...r, ...c.a, precision: 'Esquina', nota: 'Ubicación corregida en el portal.' } : r;
}

const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function texto(crudo = '') {
  const sinCdata = crudo.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  return sinCdata
    .replace(/&(amp|lt|gt|quot|apos);/g, (_, e) => ENTIDADES[e])
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .trim();
}

const etiqueta = (bloque, nombre) => {
  const m = bloque.match(new RegExp(`<${nombre}>([\\s\\S]*?)</${nombre}>`));
  return m ? texto(m[1]) : '';
};

/**
 * KML del My Maps → reclamos. Solo los puntos: si alguien dibuja una línea o
 * un área en el mapa, no es un reclamo y se descarta.
 *
 * Los campos son los de la tabla del My Maps («Reclamo», «Ubicación»,
 * «Localidad», «Precisión», «Reclamos en el mismo punto», «N° de reporte»,
 * «Nota»). Si una columna cambia de nombre, el reclamo igual aparece con lo
 * que haya: el nombre del punto hace de ubicación.
 */
export function leerKmlReclamos(kml) {
  const reclamos = [];
  for (const [, bloque] of kml.matchAll(/<Placemark>([\s\S]*?)<\/Placemark>/g)) {
    const punto = bloque.match(/<Point>[\s\S]*?<coordinates>\s*([-\d.]+)\s*,\s*([-\d.]+)/);
    if (!punto) continue;
    const lng = Number(punto[1]);
    const lat = Number(punto[2]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const datos = {};
    for (const [, nombre, cuerpo] of bloque.matchAll(/<Data name="([^"]*)">([\s\S]*?)<\/Data>/g)) {
      datos[texto(nombre).normalize('NFC').toLowerCase()] = etiqueta(cuerpo, 'value');
    }
    const nombre = etiqueta(bloque, 'name');
    reclamos.push({
      id: `reclamo-${reclamos.length + 1}`,
      ubicacion: datos['ubicación'] || nombre,
      localidad: datos.localidad ?? '',
      reclamo: datos.reclamo ?? '',
      reporte: datos['n° de reporte'] ?? '',
      precision: datos['precisión'] ?? '',
      nota: datos.nota ?? '',
      cantidad: 1,
      lat,
      lng,
    });
  }
  return agruparMismoPunto(reclamos.map(corregido));
}

/**
 * En el My Maps cada renglón es UN reclamo, y «Reclamos en el mismo punto»
 * repite el total en todos los renglones de ese punto (Ángel Pini: cinco
 * renglones que dicen 5). Sumar esa columna contaba 269 donde hay 157: se
 * cuentan los renglones.
 */
function agruparMismoPunto(reclamos) {
  const porPunto = new Map();
  for (const r of reclamos) {
    const clave = `${r.lat},${r.lng}`;
    const previo = porPunto.get(clave);
    if (!previo) porPunto.set(clave, { ...r });
    else {
      previo.cantidad += r.cantidad;
      if (r.reclamo && !previo.reclamo.split(' / ').includes(r.reclamo)) {
        previo.reclamo = [previo.reclamo, r.reclamo].filter(Boolean).join(' / ');
      }
    }
  }
  return [...porPunto.values()];
}

/** Dos puntos a menos de esto son la misma esquina aunque vengan de dos fuentes. */
export const METROS_MISMO_PUNTO = 30;
/** Con el mismo nombre escrito se aceptan ubicaciones más separadas (cada fuente ubicó por su lado). */
export const METROS_MISMO_NOMBRE = 1000;

const nombreComparable = (s) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' y ').sort().join(' y ');

/**
 * Los reclamos del sheet más los del My Maps que el sheet no tiene. El mismo
 * reclamo suele estar en los dos: si hay un punto del sheet a 30 m o menos, o con
 * el mismo nombre en la zona, se queda uno solo, con la cantidad mayor (no la suma, que lo contaría dos veces).
 */
export function unirReclamos(delSheet, delMyMaps) {
  const unidos = delSheet.map((r) => ({ ...r, fuente: 'sheet' }));
  const base = unidos.map((r) => ({ r, p: aMetros(r), nombre: nombreComparable(r.ubicacion ?? '') }));
  const solapados = new Map();
  for (const m of delMyMaps) {
    const q = aMetros(m);
    const nombre = nombreComparable(m.ubicacion ?? '');
    let cerca = null;
    for (const b of base) {
      const metros = Math.hypot(b.p.x - q.x, b.p.y - q.y);
      const tope = nombre && nombre === b.nombre ? METROS_MISMO_NOMBRE : METROS_MISMO_PUNTO;
      if (metros <= tope && (!cerca || metros < cerca.metros)) cerca = { ...b, metros };
    }
    if (cerca) solapados.set(cerca.r, (solapados.get(cerca.r) ?? 0) + m.cantidad);
    else unidos.push({ ...m, fuente: 'mymaps' });
  }
  for (const [r, n] of solapados) r.cantidad = Math.max(r.cantidad, n);
  return unidos;
}

/* Grados → metros con una proyección plana centrada en el partido. A esta
   escala (10 km) el error es de centímetros; es la misma que usa el script de
   Python, para que los dos den igual. */
const KX = 111320 * Math.cos((-34.6 * Math.PI) / 180);
const KY = 110540;
const aMetros = ({ lat, lng }) => ({ x: lng * KX, y: lat * KY });

function distanciaASegmento(p, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const largo2 = dx * dx + dy * dy;
  const t = largo2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / largo2)) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function distanciaALineas(p, lineas) {
  let minima = Infinity;
  for (const linea of lineas) {
    const m = linea.map(aMetros);
    if (m.length === 1) minima = Math.min(minima, Math.hypot(p.x - m[0].x, p.y - m[0].y));
    for (let i = 1; i < m.length; i++) minima = Math.min(minima, distanciaASegmento(p, m[i - 1], m[i]));
  }
  return minima;
}

/** Distancia en metros del reclamo a la forma del trabajo (0 si cae adentro de un área). */
export function distanciaATrabajo(reclamo, geometria) {
  const forma = aFormaMapa(geometria);
  if (!forma) return null;
  const p = aMetros(reclamo);
  if (forma.tipo === 'punto') {
    const q = aMetros(forma.puntos);
    return { forma: 'punto', metros: Math.hypot(p.x - q.x, p.y - q.y) };
  }
  if (forma.tipo === 'poligono') {
    if (contiene(forma.puntos, reclamo)) return { forma: 'poligono', metros: 0 };
    // Todo el barrio Altos de Podestá: solo cuentan los reclamos de adentro. Un reclamo
    // a 50 m del borde ya es de Pablo Podestá (09/12/2026).
    if (esTodoAltosDePodesta(geometria)) return { forma: 'poligono', metros: Infinity };
    return { forma: 'poligono', metros: distanciaALineas(p, forma.puntos) };
  }
  return { forma: 'linea', metros: distanciaALineas(p, forma.puntos) };
}

/**
 * El último trabajo que alcanzó al reclamo antes del período. Tiene que ser
 * posterior al reclamo: uno de marzo no atiende un bache avisado en octubre.
 */
function trabajoAnterior(r, anteriores, desde) {
  const piso = r.fecha ?? LUNES_PRIMER_RECLAMO;
  let ultimo = null;
  for (const t of anteriores) {
    const fecha = t.fechas.filter((f) => f < desde && f >= piso).sort().pop();
    if (!fecha || (ultimo && fecha <= ultimo.fecha)) continue;
    const d = distanciaATrabajo(r, geometriaParaCruce(t));
    if (d && d.metros <= METROS_CON_TRABAJO) ultimo = { tipo: t.tipo, descripcion: t.descripcion, fecha };
  }
  return ultimo;
}

/**
 * Cada reclamo con su estado y los trabajos que lo alcanzan, del más cercano
 * al más lejano. Los trabajos sin ubicar no cruzan con nada.
 *
 * @returns {Array<object & { estado: string, trabajos: Array<{ id, estado, metros }> }>}
 */
export function cruzarReclamos(reclamos, trabajos, { anteriores = [], desde = '' } = {}) {
  return reclamos.map((r) => {
    const alcanzan = [];
    for (const t of trabajos) {
      const d = distanciaATrabajo(r, geometriaParaCruce(t));
      if (!d) continue;
      if (d.metros <= METROS_CON_TRABAJO) alcanzan.push({ id: t.id, tipo: t.tipo, estado: 'con_trabajo', metros: Math.round(d.metros) });
    }
    alcanzan.sort((a, b) => a.metros - b.metros);
    const previo = alcanzan.length ? null : trabajoAnterior(r, anteriores, desde);
    return { ...r, estado: alcanzan[0]?.estado ?? (previo ? 'anterior' : 'sin_trabajo'), trabajos: alcanzan, previo };
  });
}

/** Cuántos reclamos (sumando los que comparten punto) hay en cada estado. */
export function resumenReclamos(cruzados) {
  const resumen = { total: 0, con_trabajo: 0, anterior: 0, sin_trabajo: 0 };
  for (const r of cruzados) {
    resumen.total += r.cantidad;
    resumen[r.estado] += r.cantidad;
  }
  return resumen;
}

/**
 * Por trabajo: cuántos reclamos atiende. Un reclamo que
 * alcanza a dos trabajos (una esquina dentro de un cuadrante) cuenta en los dos:
 * la pregunta del panel es «¿este trabajo atiende reclamos?».
 */
export function reclamosPorTrabajo(cruzados) {
  const porTrabajo = new Map();
  for (const r of cruzados) {
    for (const t of r.trabajos) {
      const cuenta = porTrabajo.get(t.id) ?? { con_trabajo: 0 };
      cuenta[t.estado] += r.cantidad;
      porTrabajo.set(t.id, cuenta);
    }
  }
  return porTrabajo;
}
