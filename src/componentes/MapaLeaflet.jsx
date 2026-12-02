/**
 * ─────────────────────────────────────────────────────────────────────
 * MAPA CON CARTOGRAFÍA REAL — Leaflet sobre el callejero del municipio.
 *
 * Es el segundo mapa del sistema y tiene otro propósito que `MapaObras`. Aquel
 * dibuja obras sobre un plano de coordenadas SIN calles, y era la decisión
 * correcta cuando el portal no tenía backend ni podía pedir cartografía. Un
 * corte de calle no se puede mostrar así: "está cortada San Martín entre
 * Lavalle y Hornos" sólo se entiende sobre un mapa que tenga esas calles
 * dibujadas y con su nombre.
 *
 * La base predeterminada usa OpenFreeMap con el estilo vectorial Liberty. Da
 * una lectura familiar de calles, edificios, parques y etiquetas sin clave,
 * cuenta ni facturación. El callejero municipal sigue como alternativa y las
 * cuadras seleccionables siempre salen del Geoportal oficial.
 *
 * ── Leaflet se importa DENTRO del efecto, no arriba del archivo. Dos razones,
 * y la primera es dura: Leaflet toca `window` al evaluarse, así que un import
 * estático rompe la prueba de humo —que renderiza todas las rutas en Node— y
 * la rompe entera, no sólo esta ruta, porque `App.jsx` importa el módulo. La
 * segunda es que así la biblioteca y su hoja de estilos quedan en un fragmento
 * aparte, y quien nunca abre el mapa no las descarga.
 *
 * Leaflet es imperativo y React declarativo, así que el patrón acá es el
 * habitual: una instancia por montaje guardada en `useRef`, y efectos que
 * sincronizan capas cuando cambian las props. Los marcadores son vectoriales
 * (`circleMarker`), no los `Marker` con imagen de Leaflet: los íconos por
 * defecto se sirven desde rutas relativas al CSS y se rompen al empaquetar.
 *
 * El color NO se pasa por opciones de Leaflet —que lo escribiría como atributo
 * SVG— sino por `className`: así los cortes se pintan con los tokens del
 * sistema desde `index.css`, como el resto de la aplicación.
 * ─────────────────────────────────────────────────────────────────────
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { WMS_CAPA_BASE, WMS_OWS } from '../datos/geoportal.js';

/** Extremos de geonode:limites3f (Geoportal, 14/09/2026), en latitud/longitud.
 * Locales para que la restricción siga funcionando si el Geoportal no responde.
 */
const LIMITES_PARTIDO = [
  [-34.65462691, -58.64634474],
  [-34.545685, -58.52314397],
];

/** Anillo exterior de la cortina que apaga todo lo que no es Tres de Febrero.
 * No es el mundo entero a propósito: un anillo que llegue al antimeridiano se
 * dibuja mal al proyectarlo. Con `maxBounds` atado al partido, cubrir unos
 * grados alrededor alcanza y sobra.
 */
const ANILLO_EXTERIOR = [
  { lat: -38, lng: -62 },
  { lat: -38, lng: -55 },
  { lat: -31, lng: -55 },
  { lat: -31, lng: -62 },
];

export const CAPAS_BASE = Object.freeze([
  { valor: 'libre', titulo: 'Mapa claro' },
  { valor: 'municipal', titulo: 'Callejero municipal' },
]);

const ESTILO_MAPA_CLARO = 'https://tiles.openfreemap.org/styles/liberty';

function textoTooltip(texto) {
  const nodo = document.createElement('span');
  nodo.textContent = texto;
  return nodo;
}

/** Silueta del pin, con la punta en (12, 31). La comparten el mapa y las leyendas. */
export const TRAZO_PIN = 'M12 1C5.9 1 1 5.9 1 12c0 7.6 11 19 11 19s11-11.4 11-19C23 5.9 18.1 1 12 1z';

/* Pin dibujado acá (`divIcon`), no el `Marker` con imagen: ese es el que se
   rompe al empaquetar. El alto es el de la forma y la punta cae en el punto. */
function iconoPin(L, alto, clase) {
  const ancho = Math.round((alto * 24) / 32);
  return L.divIcon({
    className: clase,
    iconSize: [ancho, alto],
    iconAnchor: [ancho / 2, (alto * 31) / 32],
    tooltipAnchor: [0, -alto],
    html: `<svg width="${ancho}" height="${alto}" viewBox="0 0 24 32" aria-hidden="true"><path d="${TRAZO_PIN}"/><circle cx="12" cy="12" r="4"/></svg>`,
  });
}

function crearCapaBase(L, cual, maplibreGL) {
  if (cual === 'municipal') {
    // La capa oficial del municipio. Es el respaldo natural si el servicio de
    // teselas público no está disponible desde la red del municipio.
    return L.tileLayer.wms(WMS_OWS, {
      layers: WMS_CAPA_BASE,
      format: 'image/png',
      transparent: false,
      version: '1.3.0',
      attribution: 'Geoportal Municipalidad de Tres de Febrero',
    });
  }
  /*
   * OpenFreeMap sirve datos abiertos de OpenStreetMap. El adaptador conserva a
   * Leaflet a cargo de los clics y las formas, por lo que el cambio de fondo
   * no modifica la carga de cortes. La rama también acepta el valor viejo
   * `osm` para no romper enlaces que ya lo tengan en la URL.
   */
  return maplibreGL({
    style: ESTILO_MAPA_CLARO,
    interactive: false,
    attributionControl: {
      customAttribution:
        '<a href="https://openfreemap.org">OpenFreeMap</a> &middot; ' +
        '<a href="https://openmaptiles.org">&copy; OpenMapTiles</a> &middot; datos ' +
        '<a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    },
  });
}

/**
 * @param {object[]} formas  `{ id, tipo: 'linea'|'punto'|'pin'|'poligono'|'mascara', puntos, clase, titulo }`
 *   — `mascara` recibe anillos cerrados y pinta todo lo que queda AFUERA de ellos.
 *   — `poligono` recibe anillos cerrados y pinta lo que queda ADENTRO.
 *   — `pin` es un `punto` dibujado como marcador; `alto` en píxeles (26 si no se da).
 *   — `puntos` es un array de polilíneas para `linea` y un `{lat,lng}` para `punto`.
 *   Opcionales: `grosor` (ancho del trazo), `radio` (de un punto; 8 si no se da), `interactiva: false` (no responde al
 *   clic) y `mostrarPuntas: false` (sin los círculos de los extremos).
 * @param {function} alClicMapa  recibe `{lat,lng}`. Su presencia activa el modo dibujo.
 * @param {function} alMoverse   recibe `{norte, sur, este, oeste, zoom}` al mover el mapa.
 * @param {number}   zoomMinimo  si el mapa está más lejos que esto, se acerca solo.
 */
export function MapaLeaflet({
  formas = [],
  seleccionada = null,
  alSeleccionar,
  alClicMapa,
  alMoverse,
  zoomMinimo = null,
  capaBase = 'libre',
  encuadrar = null,
  alto = 520,
  className = '',
  etiqueta = 'Mapa de cortes de calle',
}) {
  const contenedor = useRef(null);
  const leaflet = useRef(null);
  const mapa = useRef(null);
  const capaFormas = useRef(null);
  const capaTeselas = useRef(null);
  const [listo, setListo] = useState(false);
  // Los callbacks entran por ref y no por dependencia del efecto: si el efecto
  // se rehiciera en cada render por una función nueva, el mapa se desmontaría y
  // volvería a montarse en cada tecla del formulario.
  const enClic = useRef(alClicMapa);
  const enSeleccion = useRef(alSeleccionar);
  const enMovimiento = useRef(alMoverse);
  enClic.current = alClicMapa;
  enSeleccion.current = alSeleccionar;
  enMovimiento.current = alMoverse;

  /* Montaje. Una sola vez por vida del componente. */
  useEffect(() => {
    let vivo = true;
    let instancia = null;
    let reloj = null;
    let observador = null;

    (async () => {
      const [modulo, adaptador, maplibre, worker] = await Promise.all([
        import('leaflet'),
        import('@maplibre/maplibre-gl-leaflet'),
        import('maplibre-gl'),
        // `?url` solo copia el archivo y pierde su import de shared.mjs en
        // producción. El pipeline de workers incluye todas sus dependencias.
        import('maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'),
        import('leaflet/dist/leaflet.css'),
        import('maplibre-gl/dist/maplibre-gl.css'),
      ]);
      // Desmontado mientras se descargaba la biblioteca.
      if (!vivo || !contenedor.current) return;
      const L = modulo.default ?? modulo;
      maplibre.setWorkerUrl(worker.default);
      leaflet.current = L;
      leaflet.current.maplibreGL = adaptador.maplibreGL;

      const limites = L.latLngBounds(LIMITES_PARTIDO).pad(0.06);
      instancia = L.map(contenedor.current, {
        center: limites.getCenter(),
        zoom: 13,
        minZoom: 11,
        maxZoom: 20,
        zoomSnap: 0.25,
        maxBounds: limites,
        maxBoundsViscosity: 1,
        bounceAtZoomLimits: false,
        zoomControl: true,
        // El mapa es la superficie principal del módulo: la rueda acerca y
        // aleja directamente cuando el cursor está sobre él.
        scrollWheelZoom: true,
        attributionControl: true,
      });
      // El alejamiento máximo es la vista del partido, adaptada al tamaño
      // disponible. Restringir sólo el arrastre aún permitiría ver el mundo
      // usando la rueda o el botón menos.
      const limitarAlejamiento = () => {
        instancia.setMinZoom(Math.max(11, instancia.getBoundsZoom(limites)));
        instancia.panInsideBounds(limites, { animate: false });
      };
      limitarAlejamiento();
      instancia.fitBounds(limites, { animate: false });
      instancia.on('resize', limitarAlejamiento);
      observador = new ResizeObserver(() => instancia.invalidateSize({ pan: false }));
      observador.observe(contenedor.current);
      L.control.scale({ imperial: false, position: 'bottomleft' }).addTo(instancia);
      capaFormas.current = L.layerGroup().addTo(instancia);
      instancia.on('click', (e) => {
        enClic.current?.({ lat: e.latlng.lat, lng: e.latlng.lng });
      });

      // Qué área está mirando el usuario. Lo consume el modo de selección de
      // cuadras, que pide al geoportal sólo lo que entra en pantalla.
      const avisarArea = () => {
        if (!enMovimiento.current) return;
        const limites = instancia.getBounds();
        enMovimiento.current({
          norte: limites.getNorth(),
          sur: limites.getSouth(),
          este: limites.getEast(),
          oeste: limites.getWest(),
          zoom: instancia.getZoom(),
        });
      };
      instancia.on('moveend zoomend', avisarArea);
      mapa.current = instancia;

      // El contenedor suele montarse con alto todavía sin resolver (paneles con
      // grid): sin esto el mapa calcula mal su tamaño y deja una franja gris.
      reloj = setTimeout(() => {
        instancia.invalidateSize();
        // Después de `invalidateSize`, porque antes los límites son los de un
        // contenedor sin alto resuelto y el área reportada sería falsa.
        avisarArea();
      }, 60);
      setListo(true);
    })();

    return () => {
      vivo = false;
      clearTimeout(reloj);
      observador?.disconnect();
      instancia?.remove();
      mapa.current = null;
      capaFormas.current = null;
      capaTeselas.current = null;
      setListo(false);
    };
  }, []);

  /* Un modo nuevo (entrar a seleccionar cuadras) necesita saber el área ya
     visible, sin esperar a que el usuario mueva el mapa. */
  useEffect(() => {
    if (!listo || !mapa.current || !alMoverse) return;
    const limites = mapa.current.getBounds();
    alMoverse({
      norte: limites.getNorth(),
      sur: limites.getSouth(),
      este: limites.getEast(),
      oeste: limites.getWest(),
      zoom: mapa.current.getZoom(),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listo, Boolean(alMoverse)]);

  /* Capa base. */
  useEffect(() => {
    const L = leaflet.current;
    if (!listo || !L || !mapa.current) return;
    capaTeselas.current?.remove();
    capaTeselas.current = crearCapaBase(L, capaBase, L.maplibreGL).addTo(mapa.current);
    // Las teselas van SIEMPRE por debajo de los cortes.
    capaTeselas.current.bringToBack?.();
  }, [capaBase, listo]);

  /* Zoom mínimo. Entrar a elegir cuadras con el partido entero en pantalla no
     sirve: no se puede acertar un clic en una cuadra de veinte metros. */
  useEffect(() => {
    if (!listo || !mapa.current || !zoomMinimo) return;
    // Sin animación: los movimientos de vista que dispara un cambio de props
    // pueden quedar a mitad de camino si el componente se desmonta —abrir o
    // cerrar el modal desmonta uno de los dos mapas— y Leaflet revienta
    // buscando la posición de un pane que ya no está («_leaflet_pos»).
    if (mapa.current.getZoom() < zoomMinimo) mapa.current.setZoom(zoomMinimo, { animate: false });
  }, [zoomMinimo, listo]);

  /* Formas. Se redibujan enteras: son pocas y comparar una por una costaría
     más código que rehacerlas. */
  // Firma barata en lugar de serializar la geometría entera: con doscientas
  // cuadras dibujadas, un `JSON.stringify` completo por render se nota. La
  // geometría de una forma no cambia sin que cambie su id, su cantidad de
  // puntos o su primer vértice.
  const firma = useMemo(
    () =>
      formas
        .map((f) => {
          const unico = f.tipo === 'punto' || f.tipo === 'pin';
          const primero = unico ? f.puntos : f.puntos?.[0]?.[0];
          const cuantos = unico ? 1 : (f.puntos ?? []).reduce((n, l) => n + l.length, 0);
          return `${f.id}|${f.clase}|${f.grosor ?? ''}|${cuantos}|${primero?.lat ?? ''}`;
        })
        .join(','),
    [formas],
  );
  useEffect(() => {
    const L = leaflet.current;
    const grupo = capaFormas.current;
    if (!listo || !L || !grupo) return;
    grupo.clearLayers();

    for (const forma of formas) {
      const seleccion = forma.id && forma.id === seleccionada;
      const clase = `corte-forma ${forma.clase ?? ''} ${seleccion ? 'corte-sel' : ''}`.trim();
      const capas = [];

      if (forma.tipo === 'mascara') {
        /* Cortina con agujero: un polígono que cubre los alrededores y deja
           calado el contorno del partido. `fillRule: evenodd` —el que Leaflet
           usa por defecto— es lo que convierte los anillos siguientes al
           primero en huecos, sin importar en qué sentido estén dibujados. */
        const anillos = (forma.puntos ?? []).filter((anillo) => anillo?.length >= 3);
        if (anillos.length) {
          capas.push(
            L.polygon([ANILLO_EXTERIOR, ...anillos], { className: clase, stroke: false, interactive: false }),
          );
        }
      } else if (forma.tipo === 'punto') {
        const radio = forma.radio ?? 8;
        if (forma.puntos) capas.push(L.circleMarker(forma.puntos, { radius: seleccion ? radio + 3 : radio, className: clase }));
      } else if (forma.tipo === 'pin') {
        // Sin foco de teclado: son cientos. Quien los use con teclado los
        // recorre en la lista de la pantalla, como el resto del mapa.
        if (forma.puntos) {
          capas.push(
            L.marker(forma.puntos, {
              icon: iconoPin(L, forma.alto ?? 26, clase),
              keyboard: false,
              zIndexOffset: forma.encima ? 1000 : 0,
            }),
          );
        }
      } else if (forma.tipo === 'poligono') {
        // Un área entera (los cuadrantes de bacheo): relleno tenue y borde pleno,
        // para que las calles de abajo se sigan leyendo.
        const anillos = (forma.puntos ?? []).filter((anillo) => anillo?.length >= 3);
        if (anillos.length) capas.push(L.polygon(anillos, { weight: seleccion ? 4 : 2.5, className: clase }));
      } else {
        const grosor = forma.grosor ?? (seleccion ? 9 : 6);
        for (const linea of forma.puntos ?? []) {
          if (linea?.length >= 2) capas.push(L.polyline(linea, { weight: grosor, className: clase }));
        }
        // Las puntas del tramo, que son las esquinas: sin ellas un tramo corto
        // se lee como una mancha y no se ve dónde empieza y dónde termina.
        const vertices = (forma.puntos ?? []).flat();
        if (vertices.length && forma.mostrarPuntas !== false) {
          for (const punta of [vertices[0], vertices.at(-1)]) {
            capas.push(L.circleMarker(punta, { radius: 4, className: `corte-punta ${forma.clase ?? ''}` }));
          }
        }
      }

      for (const capa of capas) {
        // Como texto y no como string: Leaflet mete un string con innerHTML, y
        // los títulos de los reclamos de Bacheo vienen de un My Maps que edita
        // gente de afuera del portal.
        if (forma.titulo) capa.bindTooltip(() => textoTooltip(forma.titulo), { direction: 'top', sticky: true });
        if (forma.id && forma.interactiva !== false) {
          capa.on('click', (e) => {
            // Sin esto el clic también cae en el mapa y, en modo dibujo,
            // seleccionar un corte existente movería el punto que se está
            // cargando.
            L.DomEvent.stopPropagation(e);
            enSeleccion.current?.(forma.id);
          });
        }
        capa.addTo(grupo);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firma, seleccionada, listo]);

  /* Encuadre. */
  useEffect(() => {
    const L = leaflet.current;
    if (!listo || !L || !mapa.current || !encuadrar?.length) return;
    const puntos = encuadrar.filter((p) => Number.isFinite(p?.lat) && Number.isFinite(p?.lng));
    if (!puntos.length) return;
    if (puntos.length === 1) {
      mapa.current.setView([puntos[0].lat, puntos[0].lng], Math.max(mapa.current.getZoom(), 16), {
        animate: false,
      });
      return;
    }
    mapa.current.fitBounds(L.latLngBounds(puntos.map((p) => [p.lat, p.lng])).pad(0.25), {
      maxZoom: 17,
      animate: false,
    });
  }, [encuadrar, listo]);

  return (
    <div
      ref={contenedor}
      style={{ height: alto }}
      className={`mapa-leaflet w-full overflow-hidden rounded-chip border border-borde ${
        alClicMapa ? 'mapa-dibujando' : ''
      } ${className}`}
      // El mapa es una imagen operable con mouse y dedo; el recorrido por
      // teclado del módulo pasa por la lista de cortes y por los desplegables
      // de esquina, que son controles reales.
      role="application"
      aria-label={etiqueta}
    >
      {!listo && <p className="p-3 text-sm text-tenue">Cargando el mapa…</p>}
    </div>
  );
}
