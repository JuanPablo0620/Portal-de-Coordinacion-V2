/**
 * Mesas Operativas → formas de `MapaLeaflet`.
 *
 * La coropleta va por clase (`seg-n0`…`seg-n4` para eventos, `seg-v-2`…`seg-v2`
 * para la variación): los colores salen de los tokens en `index.css`, como el
 * resto del portal. Zonas abajo, sedes y casos arriba.
 */
import { useEffect, useState } from 'react';
import { jurisdiccionesComisarias, localidadesDelPartido, sedesComisarias } from '../../datos/geoportal.js';
import { claveLocalidad, nivelSecuencial, nivelVariacion } from '../../datos/seguridad/series.js';
import { margenMetros } from '../../datos/seguridad/puntos.js';

export const PREFIJO_ZONA = 'zona:';
export const PREFIJO_CASO = 'caso:';

/**
 * Cartografía del módulo, una vez por montaje: localidades, jurisdicciones de
 * comisaría y sedes. Si el Geoportal no responde quedan vacías: el panel con
 * los números se ve igual.
 */
export function useCapasSeguridad() {
  const [capas, setCapas] = useState({ localidad: [], comisaria: [], sedes: [] });
  useEffect(() => {
    let vigente = true;
    Promise.all([localidadesDelPartido(), jurisdiccionesComisarias(), sedesComisarias()]).then(([loc, jur, sedes]) => {
      if (!vigente) return;
      setCapas({
        localidad: loc.map((l) => ({ clave: claveLocalidad(l.nombre), nombre: l.nombre, contornos: l.contornos })),
        comisaria: jur.map((j) => ({ clave: j.numero, nombre: `Comisaría ${j.numero}° (${j.nombre})`, contornos: j.contornos })),
        sedes,
      });
    });
    return () => {
      vigente = false;
    };
  }, []);
  return capas;
}

const formatoVariacion = (p) => (p == null ? 'sin semana anterior' : p === 0 ? 'igual que la semana anterior' : `${p > 0 ? '+' : ''}${p}% contra la semana anterior`);

/**
 * Zonas coloreadas. `filas` es lo de `filasDeSemana`; una zona sin fila esa
 * semana se dibuja con contorno cortado y sin relleno.
 */
export function formasDeZonas(zonas, filas, medida) {
  const porClave = new Map(filas.map((f) => [f.clave, f]));
  const maximo = Math.max(0, ...filas.map((f) => f.eventos));
  return zonas.map((z) => {
    const f = porClave.get(z.clave);
    const nivel = !f ? null : medida === 'variacion' ? nivelVariacion(f.variacion) : nivelSecuencial(f.eventos, maximo);
    const clase =
      nivel == null ? 'seg-zona seg-sin-dato' : `seg-zona ${medida === 'variacion' ? `seg-v${nivel}` : `seg-n${nivel}`}`;
    return {
      id: `${PREFIJO_ZONA}${z.clave}`,
      tipo: 'poligono',
      puntos: z.contornos,
      clase,
      titulo: f ? `${f.nombre}: ${f.eventos} eventos · ${formatoVariacion(f.variacion)}` : `${z.nombre}: sin dato esa semana`,
    };
  });
}

export function formasDeSedes(sedes) {
  return sedes.map((s, i) => ({
    id: null,
    tipo: 'punto',
    puntos: s.punto,
    radio: 5,
    clase: 'seg-sede',
    interactiva: false,
    titulo: /^\d/.test(s.nombre) ? `Comisaría ${s.nombre}` : s.nombre || `Sede ${i + 1}`,
  }));
}

/**
 * Puntos estimados desde los mapas de la mesa: círculos chicos, color por
 * modalidad. Debajo de los casos (que son más precisos) y sin foco propio: son
 * cientos; el panel los resume.
 */
export function formasDePuntos(puntos) {
  return puntos.map((p) => ({
    id: null,
    tipo: 'punto',
    puntos: { lat: p.lat, lng: p.lng },
    radio: 5,
    clase: `seg-punto seg-punto-${p.modalidad.toLowerCase()}`,
    interactiva: false,
    titulo:
      p.origen === 'caso'
        ? `${p.modalidad}${p.caratulas?.length ? ` · ${p.caratulas.join(', ')}` : ''} · ${p.detalle} (ficha de la mesa, a nivel de cuadra)`
        : `${p.detalle || p.modalidad}${p.caratulas?.length ? ` · ${p.caratulas.join(', ')}` : ''} · ubicación estimada desde el mapa de la mesa (±${margenMetros(p)} m)`,
  }));
}

/** Casos con dirección, a nivel de cuadra. Los sin ubicar no se dibujan. */
export function formasDeCasos(casos) {
  return casos
    .filter((c) => Number.isFinite(c.lat) && Number.isFinite(c.lng))
    .map((c) => ({
      id: `${PREFIJO_CASO}${c.id}`,
      tipo: 'pin',
      puntos: { lat: c.lat, lng: c.lng },
      alto: 24,
      encima: true,
      clase: 'seg-caso',
      titulo: `${c.cuadra}${c.localidad ? `, ${c.localidad}` : ''}${c.categoria ? ` · ${c.categoria}` : ''}${
        c.ubicacion === 'manual' ? ' · ubicación marcada a mano' : ''
      }`,
    }));
}
