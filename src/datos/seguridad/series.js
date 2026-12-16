/**
 * Series semanales de las Mesas Operativas: lo que el mapa y el panel necesitan
 * calcular a partir de lo publicado (semanas + eventos).
 *
 * La variación se calcula solo contra la semana INMEDIATA anterior. Si falta
 * una mesa (pasa: del 05/10 al 18/10 no hubo), comparar contra la última
 * disponible mezclaría dos semanas de distancia con una: se muestra «sin
 * semana anterior».
 */

const sinTildes = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '');
const normal = (s) => sinTildes(s).toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * Nombre de localidad de la mesa → nombre de la capa `geonode:localidades`.
 * La mesa abrevia tres (mismas equivalencias que `mapa-seguridad/armar_maqueta.py`).
 */
const EQUIVALENCIAS = Object.freeze({
  'once de septiembre': '11 de septiembre',
  'ciudad jardin': 'ciudad jardin lomas del palomar',
  'remedios de escalada': 'remedios de escalada de san martin',
});

export const claveLocalidad = (nombre) => {
  const n = normal(nombre);
  return EQUIVALENCIAS[n] ?? n;
};

const DIA = 864e5;
const fecha = (iso) => new Date(`${iso}T12:00:00Z`).getTime();

/**
 * `{ semanas, valores }`: las semanas en orden y, por tipo, un `Map` de clave
 * → `Map` de lunes → eventos. Las claves de localidad van normalizadas con
 * `claveLocalidad` y los nombres para mostrar quedan en `nombres`.
 */
export function armarSeries(semanas = [], eventos = []) {
  const valores = { localidad: new Map(), comisaria: new Map() };
  const nombres = new Map();
  for (const e of eventos) {
    const clave = e.tipo === 'localidad' ? claveLocalidad(e.clave) : String(e.clave);
    if (e.tipo === 'localidad') nombres.set(clave, e.clave);
    if (!valores[e.tipo]) continue;
    if (!valores[e.tipo].has(clave)) valores[e.tipo].set(clave, new Map());
    valores[e.tipo].get(clave).set(e.lunes, e.eventos);
  }
  const ordenadas = [...semanas].sort((a, b) => a.lunes.localeCompare(b.lunes));
  return { semanas: ordenadas, valores, nombres };
}

/** Lunes de la semana inmediata anterior, si está publicada; si no, null. */
export function semanaAnterior(series, lunes) {
  const previo = new Date(fecha(lunes) - 7 * DIA).toISOString().slice(0, 10);
  return series.semanas.some((s) => s.lunes === previo) ? previo : null;
}

/** Huecos entre semanas publicadas: `[{ desde, hasta }]` (lunes de cada semana faltante). */
export function semanasFaltantes(series) {
  const huecos = [];
  const s = series.semanas;
  for (let i = 1; i < s.length; i++) {
    const salto = Math.round((fecha(s[i].lunes) - fecha(s[i - 1].lunes)) / DIA);
    if (salto > 7) {
      huecos.push({
        desde: new Date(fecha(s[i - 1].lunes) + 7 * DIA).toISOString().slice(0, 10),
        hasta: new Date(fecha(s[i].lunes) - 7 * DIA).toISOString().slice(0, 10),
      });
    }
  }
  return huecos;
}

export const valorDe = (series, tipo, clave, lunes) => series.valores[tipo]?.get(clave)?.get(lunes) ?? null;

/** Total de la semana (suma de localidades), o null si no hay datos. */
export function totalSemana(series, lunes) {
  let total = null;
  for (const porSemana of series.valores.localidad.values()) {
    const v = porSemana.get(lunes);
    if (v != null) total = (total ?? 0) + v;
  }
  return total;
}

/** Variación porcentual entera de `antes` a `ahora`; null si no se puede calcular. */
export function variacion(antes, ahora) {
  if (antes == null || ahora == null) return null;
  if (antes === 0) return ahora === 0 ? 0 : null;
  return Math.round(((ahora - antes) / antes) * 100);
}

/**
 * Filas de la semana para el panel y el mapa: `[{ clave, nombre, eventos,
 * anterior, variacion }]`, de mayor a menor.
 */
export function filasDeSemana(series, tipo, lunes) {
  const previo = semanaAnterior(series, lunes);
  const filas = [];
  for (const [clave, porSemana] of series.valores[tipo]) {
    const eventos = porSemana.get(lunes);
    if (eventos == null) continue;
    const anterior = previo ? (porSemana.get(previo) ?? null) : null;
    filas.push({
      clave,
      nombre: tipo === 'comisaria' ? `Comisaría ${clave}°` : (series.nombres.get(clave) ?? clave),
      eventos,
      anterior,
      variacion: variacion(anterior, eventos),
    });
  }
  return filas.sort((a, b) => b.eventos - a.eventos || a.nombre.localeCompare(b.nombre, 'es', { numeric: true }));
}

/** Serie de una zona para el gráfico: `[{ lunes, eventos }]` en orden. */
export const serieDeZona = (series, tipo, clave) =>
  series.semanas.map((s) => ({ lunes: s.lunes, eventos: valorDe(series, tipo, clave, s.lunes) }));

/**
 * Nivel de color secuencial, 0 a 4, en cinco tramos iguales hasta el máximo de
 * la semana. Tramos iguales y no cuantiles: con 12 o 15 zonas los cuantiles
 * pintan distinto dos valores casi iguales.
 */
export function nivelSecuencial(valor, maximo) {
  if (valor == null || !maximo) return null;
  return Math.min(4, Math.floor((valor / maximo) * 5));
}

/** Nivel divergente de una variación: −2 (baja 30% o más) a +2 (sube 30% o más). */
export function nivelVariacion(p) {
  if (p == null) return null;
  if (p <= -30) return -2;
  if (p <= -10) return -1;
  if (p < 10) return 0;
  if (p < 30) return 1;
  return 2;
}

const DIA_MES = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
/** «16/11 al 22/11». */
export const rotuloSemana = (s) => `${DIA_MES(s.lunes)} al ${DIA_MES(s.domingo)}`;
