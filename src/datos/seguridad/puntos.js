/**
 * Puntos de los hechos en el mapa: los estimados desde los mapas de las Mesas
 * (`0042`) más los casos con dirección. Filtro por tipo.
 *
 * Es el filtro de la maqueta: por modalidad (el color del punto en el mapa de
 * la mesa) y por carátula (el mapa donde aparece: automotor, motovehículo, vía
 * pública…). Un punto puede tener varias carátulas si salió en varios mapas, y
 * ninguna si solo salió en el mapa de una comisaría o localidad: para esos está
 * la opción «sin carátula», así no desaparecen al filtrar.
 *
 * Los EVENTOS por zona no se filtran por tipo: las mesas dan el tipo solo para
 * el partido entero. Ver `docs/decisiones/2026-12-16-mapa-seguridad.md`.
 */

export const MODALIDADES = Object.freeze(['Robo', 'Hurto', 'Tentativa']);

export const SIN_CARATULA = 'sin';
export const TODAS = 'todas';

/** Carátulas presentes en los puntos, en orden alfabético, más «sin carátula» si hay. */
export function caratulasDe(puntos) {
  const todas = new Set();
  let alguna = false;
  for (const p of puntos) {
    if (!p.caratulas?.length) alguna = true;
    for (const c of p.caratulas ?? []) todas.add(c);
  }
  const lista = [...todas].sort((a, b) => a.localeCompare(b, 'es'));
  return alguna ? [...lista, SIN_CARATULA] : lista;
}

/**
 * @param {object[]} puntos
 * @param {{ modalidades: Set<string>, caratula: string }} filtro
 */
export function filtrarPuntos(puntos, { modalidades, caratula = TODAS }) {
  return puntos.filter((p) => {
    if (!modalidades.has(p.modalidad)) return false;
    if (caratula === TODAS) return true;
    if (caratula === SIN_CARATULA) return !p.caratulas?.length;
    return (p.caratulas ?? []).includes(caratula);
  });
}

/** `{ Robo: n, Hurto: n, Tentativa: n }`. */
export function contarPorModalidad(puntos) {
  const cuenta = Object.fromEntries(MODALIDADES.map((m) => [m, 0]));
  for (const p of puntos) if (p.modalidad in cuenta) cuenta[p.modalidad] += 1;
  return cuenta;
}

/**
 * Los casos con dirección (fichas de la mesa, a nivel de cuadra) entran a la
 * misma capa que los puntos estimados, como robos con su carátula. Decisión de
 * Tomás del 17/12/2026: tener casos y puntos por separado confundía, y en la
 * semana del 27/07 los casos de finca no estaban en los puntos (el mapa de
 * fincas de esa mesa no se pudo ubicar).
 */
const CARATULA_DE_CATEGORIA = Object.freeze({
  'Robo en finca': 'Finca',
  'Robo automotor': 'Automotor',
  'Herido en ocasión de delito': 'Herido en ocasión de delito',
  Otro: 'Otro',
});

/** Distancia en metros entre dos `{lat,lng}` (plana: alcanza para el partido). */
const metros = (a, b) => Math.hypot((a.lat - b.lat) * 110950, (a.lng - b.lng) * 91672);

/** Un estimado a menos de esto de un caso del mismo tipo se toma como el mismo hecho. */
export const DISTANCIA_MISMO_HECHO = 60;

/** Casos ubicados → puntos de la capa (`origen: 'caso'`). Los sin ubicar no entran. */
export function puntosDeCasos(casos) {
  return (casos ?? [])
    .filter((c) => Number.isFinite(c.lat) && Number.isFinite(c.lng))
    .map((c) => ({
      id: `caso:${c.id}`,
      lat: c.lat,
      lng: c.lng,
      modalidad: 'Robo',
      detalle: c.cuadra,
      caratulas: [CARATULA_DE_CATEGORIA[c.categoria] ?? c.categoria].filter(Boolean),
      origen: 'caso',
    }));
}

/**
 * Casos más estimados, sin contar dos veces el mismo hecho: un estimado que cae
 * cerca de un caso del mismo tipo se descarta (el caso es más preciso) y sus
 * carátulas se suman a las del caso.
 */
export function unirCasosYPuntos(estimados, casos) {
  const deCasos = puntosDeCasos(casos);
  const quedan = [];
  for (const p of estimados ?? []) {
    const igual = deCasos.find((c) => c.modalidad === p.modalidad && metros(c, p) <= DISTANCIA_MISMO_HECHO);
    if (!igual) {
      quedan.push(p);
      continue;
    }
    for (const car of p.caratulas ?? []) if (!igual.caratulas.includes(car)) igual.caratulas.push(car);
  }
  return [...deCasos, ...quedan];
}

/**
 * Margen aproximado del punto, en metros: tres píxeles del mapa más preciso
 * donde salió (alineación más centro del punto), redondeado a 10 y nunca menos
 * de 30 m. Mapa del partido (15,7 m/píxel): 50 m.
 */
export const margenMetros = (p) => Math.max(30, Math.round(((p.m_por_pixel ?? 8) * 3) / 10) * 10);
