/**
 * Barrios que la programación de Bacheo nombra sin decir la calle.
 *
 * «Altos de Podestá» llega en la planilla como lugar o como localidad, casi siempre
 * sin calles, o con calles internas que no están en el callejero («Calle D y Calle 8»).
 * Tomás pidió (04/12/2026) que esos trabajos se marquen en todo el barrio sin tener que
 * dibujarlo cada vez. El contorno es el límite de barrio de OpenStreetMap (osm_id
 * 20141811),
 * el mismo que se usó en la maqueta del 02/11: 66 ha.
 */
import { clave } from './tablaProgramacion.js';

/**
 * La geometría con la que se cruza un trabajo. Los de Altos de Podestá que se marcaron
 * como un área (todo el barrio) usan siempre el contorno oficial: antes de que lo
 * trajera el portal, el barrio se dibujaba a mano en cada carga y esos dibujos quedaron
 * guardados, con bordes que se pasaban a Pablo Podestá (09/12/2026). Los trabajos con
 * calles (punto o línea) no se tocan.
 */
export const geometriaParaCruce = (trabajo) =>
  trabajo.geometria?.type === 'Polygon' && enAltosDePodesta(trabajo) ? ALTOS_DE_PODESTA.geometria : trabajo.geometria;

/** ¿Es la geometría de todo el barrio? (la misma que guardó la carga). */
export const esTodoAltosDePodesta = (geometria) =>
  !!geometria && JSON.stringify(geometria.coordinates) === JSON.stringify(ALTOS_DE_PODESTA.geometria.coordinates);

export const ALTOS_DE_PODESTA = Object.freeze({
  nombre: 'Altos de Podestá',
  geometria: { type: 'Polygon', coordinates: [[[-58.620544,-34.578043],[-58.619463,-34.579069],[-58.619789,-34.579333],[-58.619789,-34.57942],[-58.618743,-34.580394],[-58.619533,-34.580961],[-58.618401,-34.582019],[-58.618313,-34.582057],[-58.618219,-34.582062],[-58.617288,-34.582926],[-58.616905,-34.582662],[-58.613602,-34.585745],[-58.614755,-34.586584],[-58.613597,-34.587655],[-58.61303,-34.587831],[-58.612657,-34.587587],[-58.612304,-34.587888],[-58.611909,-34.587611],[-58.611589,-34.587907],[-58.611514,-34.587838],[-58.610768,-34.587322],[-58.611087,-34.587019],[-58.610617,-34.586681],[-58.610583,-34.586595],[-58.610897,-34.58631],[-58.610349,-34.585926],[-58.609574,-34.586423],[-58.609188,-34.586624],[-58.608029,-34.587083],[-58.606624,-34.586028],[-58.616323,-34.57685],[-58.617446,-34.577641],[-58.618581,-34.576565],[-58.620544,-34.578043]]] },
});

/** ¿El trabajo es en Altos de Podestá? Lo dice la localidad de la planilla o la descripción. */
export const enAltosDePodesta = (trabajo) =>
  [trabajo.localidad_planilla, trabajo.descripcion].some((t) => clave(t ?? '').includes('ALTOS DE PODESTA'));
