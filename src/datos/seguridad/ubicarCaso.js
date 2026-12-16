/**
 * Ubica un caso de la Mesa Operativa a nivel de cuadra contra el callejero
 * oficial.
 *
 * Las fichas de la mesa traen la dirección como imagen («QTH: Suipacha 2149»):
 * quien carga la tipea en dos campos, calle y altura, o calle y cruce. Acá se
 * reconoce el nombre oficial de la calle (con la misma lógica que Bacheo, que
 * ya resuelve abreviaturas y errores de tipeo) y se ubica:
 *
 *   - con altura: en la mitad de la cuadra que la contiene, nunca en la puerta;
 *   - con cruce: en la esquina oficial.
 *
 * Lo que no se encuentra queda `sin_ubicar` y se marca a mano en el mapa.
 */
import { cuadraDeAltura, esquinaDeCruce } from '../geoportal.js';
import { nombreOficial } from '../bacheo/ubicar.js';
import { alturaDeCuadra, textoCuadra } from './mesa.js';

/**
 * @param {{ calle: string, altura?: string, cruce?: string, localidad?: string }} caso
 * @returns {Promise<{ cuadra, lat, lng, ubicacion, localidad, nota }>}
 */
export async function ubicarCaso({ calle, altura = '', cruce = '', localidad = '' }) {
  const sinUbicar = (nota) => ({
    cuadra: textoCuadra({ calle, altura, cruce }),
    lat: null,
    lng: null,
    ubicacion: 'sin_ubicar',
    localidad,
    nota,
  });
  if (!String(calle).trim()) return sinUbicar('Falta la calle.');

  const oficial = await nombreOficial(calle, localidad);
  if (!oficial) return sinUbicar(`No se encontró «${calle}» en el callejero oficial.`);

  if (String(cruce).trim()) {
    const otra = await nombreOficial(cruce, localidad);
    const esquina = otra ? await esquinaDeCruce(oficial, otra) : null;
    if (!esquina) return sinUbicar(`No se encontró la esquina de ${oficial} y ${otra ?? cruce}.`);
    return {
      cuadra: textoCuadra({ calle: oficial, cruce: otra }),
      ...esquina.punto,
      ubicacion: 'automatica',
      localidad,
      nota: '',
    };
  }

  const a = alturaDeCuadra(altura);
  if (a == null) return sinUbicar('Falta la altura o el cruce.');
  const cuadra = await cuadraDeAltura(oficial, a);
  if (!cuadra?.punto) return sinUbicar(`${oficial} no tiene la altura ${a} en el callejero.`);
  return {
    cuadra: textoCuadra({ calle: oficial, altura: a }),
    ...cuadra.punto,
    ubicacion: 'automatica',
    localidad: localidad || cuadra.localidad,
    nota: '',
  };
}
