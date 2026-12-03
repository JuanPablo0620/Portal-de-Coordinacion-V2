/**
 * Trabajos de Bacheo → formas de `MapaLeaflet`.
 *
 * El color es el tipo de trabajo (clase `bacheo-<tipo>`, tokens en
 * `index.css`). El trazo punteado dice «ubicación sin revisar»; atenuado,
 * «no se trabaja el día (o la semana) elegido». Son tres variables visuales distintas a
 * propósito: color, trazo y opacidad no compiten entre sí.
 */
import { useEffect, useState } from 'react';
import { aFormaMapa, verticesDe } from '../../datos/bacheo/geometria.js';
import { limitePartido } from '../../datos/geoportal.js';
import { ETIQUETAS_TIPO } from '../../datos/bacheo/programacion.js';
import { enFoco, esProvisoria } from '../../datos/bacheo/semana.js';
import { diaYMes } from '../../datos/bacheo/semana.js';
import { ESTADOS_RECLAMO } from '../../datos/bacheo/reclamos.js';

export function formasDeTrabajos(trabajos, { fecha = '', foco = null, idClave = 'id' } = {}) {
  const formas = [];
  for (const t of trabajos) {
    const base = aFormaMapa(t.geometria);
    if (!base) continue;
    const fuera = (fecha && !t.fechas.includes(fecha)) || (foco && !enFoco(t, foco));
    const clases = [
      'bacheo-trabajo',
      `bacheo-${t.tipo}`,
      base.tipo === 'poligono' ? 'bacheo-area' : '',
      base.tipo === 'punto' ? 'bacheo-punto' : '',
      esProvisoria(t.ubicacion) ? 'bacheo-provisoria' : '',
      fuera ? 'bacheo-atenuado' : '',
    ];
    formas.push({
      ...base,
      id: String(t[idClave]),
      clase: clases.filter(Boolean).join(' '),
      titulo: `${t.descripcion} · ${ETIQUETAS_TIPO[t.tipo] ?? t.tipo}`,
      mostrarPuntas: false,
      grosor: base.tipo === 'linea' ? 6 : undefined,
    });
  }
  // Áreas abajo, tramos y esquinas arriba: si no, un cuadrante tapa el clic de
  // la esquina que tiene adentro.
  const peso = { poligono: 0, linea: 1, punto: 2 };
  return formas.sort((a, b) => peso[a.tipo] - peso[b.tipo]);
}

/** Prefijo del id de forma de un reclamo: el clic lo distingue de un trabajo. */
export const PREFIJO_RECLAMO = 'reclamo:';

const esAproximado = (r) => /aprox|sin altura|punto referencial/i.test(`${r.precision ?? ''} ${r.ubicacion}`);

/** Qué trabajo tiene cerca (tipo y distancia), o cuál tuvo y cuándo. */
export function detalleTrabajo(r) {
  if (r.trabajos?.length) {
    // Un renglón por tipo, con el más cercano: un reclamo entre tres cuadras de
    // asfalto no necesita decir «asfalto» tres veces.
    const porTipo = new Map();
    for (const t of r.trabajos) if (!porTipo.has(t.tipo)) porTipo.set(t.tipo, t.metros);
    const partes = [...porTipo].map(([tipo, m]) => `${ETIQUETAS_TIPO[tipo] ?? tipo} ${m === 0 ? 'en el lugar' : `a ${m} m`}`);
    return `: ${partes.join(', ')}`;
  }
  if (r.previo) return `: ${ETIQUETAS_TIPO[r.previo.tipo] ?? r.previo.tipo} el ${diaYMes(r.previo.fecha)} (${r.previo.descripcion})`;
  return '';
}

const ALTO_RECLAMO = { con_trabajo: 28, anterior: 24, sin_trabajo: 22 };

/**
 * Reclamos (sheet y My Maps) → formas. Pines, como los del My Maps (elección de
 * Tomás, 02/12/2026): la forma los separa de los trabajos. Azul y grande si tienen
 * trabajo; gris y chico si no, que son la mayoría y no tienen que tapar la
 * programación. El tamaño los distingue también sin color.
 */
export function formasDeReclamos(cruzados) {
  const orden = { sin_trabajo: 0, anterior: 1, con_trabajo: 2 };
  return [...cruzados]
    .sort((a, b) => orden[a.estado] - orden[b.estado])
    .map((r) => ({
      tipo: 'pin',
      id: `${PREFIJO_RECLAMO}${r.id}`,
      puntos: { lat: r.lat, lng: r.lng },
      alto: ALTO_RECLAMO[r.estado],
      encima: r.estado === 'con_trabajo',
      clase: `bacheo-reclamo bacheo-reclamo-${r.estado}`,
      titulo: `${r.ubicacion} · ${r.cantidad === 1 ? '1 reclamo' : `${r.cantidad} reclamos`} · ${ESTADOS_RECLAMO[r.estado]}${detalleTrabajo(r)}${esAproximado(r) ? ' · ubicación aproximada' : ''}`,
    }));
}

/** Puntos para encuadrar el mapa en un conjunto de trabajos. */
export const encuadreDe = (trabajos) => trabajos.flatMap((t) => verticesDe(t.geometria));

/**
 * El contorno oficial del partido (Geoportal), una vez por montaje. Mientras
 * no llega, o si el Geoportal no responde, el mapa se ve igual pero sin
 * cortina: no es un error que haya que mostrar.
 */
export function useLimitePartido() {
  const [limite, setLimite] = useState([]);
  useEffect(() => {
    let vigente = true;
    limitePartido().then((contornos) => vigente && setLimite(contornos));
    return () => {
      vigente = false;
    };
  }, []);
  return limite;
}

/**
 * Lo mismo que el mapa de cortes: una cortina blanca sobre todo lo que queda
 * fuera de Tres de Febrero y el borde del partido en navy. Va primero en la
 * lista para quedar debajo de los trabajos.
 */
export function formasDelPartido(limite) {
  if (!limite.length) return [];
  return [
    { id: null, tipo: 'mascara', puntos: limite, clase: 'corte-fuera-partido', interactiva: false },
    {
      id: null,
      tipo: 'linea',
      puntos: limite,
      clase: 'corte-limite-partido',
      grosor: 3,
      mostrarPuntas: false,
      interactiva: false,
    },
  ];
}
