# Seguridad — mapa semanal de las Mesas Operativas

Ruta `/seguridad`. Lleva al portal la maqueta que se armó afuera
(`mapa-seguridad/` del repo de contexto, 04/11/2026), con los datos de las Mesas
Operativas que presenta la Secretaría de Seguridad cada semana.

## Qué muestra

1. Mapa coroplético por **localidad** o por **jurisdicción de comisaría**, en
   **eventos** de la semana o en **variación** contra la semana anterior.
2. Cuatro métricas de la semana: eventos (con variación), aprehendidos,
   vehículos recuperados y armas secuestradas (operatividad policial).
3. Panel lateral: ranking de zonas, detalle de una zona con su serie semanal y
   el resumen de los puntos.
4. Capas opcionales: puntos de los hechos y sedes de comisarías. Desde el
   17/12/2026 los casos con dirección no son una capa aparte: entran a la de
   puntos como **robos** con su carátula (Finca, Automotor, Herido en ocasión de
   delito, Otro), y un punto estimado a menos de 60 m de un caso del mismo tipo
   se toma como el mismo hecho (queda el caso, que es más preciso). Ver
   `unirCasosYPuntos()` en `src/datos/seguridad/puntos.js`.
5. Filtro de los puntos estimados por modalidad (robo, hurto, tentativa) y por
   carátula (automotor, motovehículo, vía pública, finca…), como en la maqueta.
6. Selector de semana que marca los huecos (semanas sin mesa).

## De dónde salen los datos

| Dato | Origen | Cómo |
|---|---|---|
| Eventos por localidad y comisaría | PDF, página de «Bitácora» (texto) | `src/datos/seguridad/mesa.js`, en el navegador |
| Operatividad | PDF, página «Operatividad policial» (texto) | ídem |
| Casos con dirección | PDF, fichas (imagen) | se tipean en la pantalla de carga |
| Puntos estimados | PDF, mapas (imagen) | `mapa-seguridad/puntos_aprox/procesar_mesas.py` (repo de contexto) |
| Localidades, jurisdicciones, sedes, callejero | Geoportal (`/geo`) | `src/datos/geoportal.js` |

El lector replica `mapa-seguridad/extraer_tablas.py` y la parte de texto de
`Mesas-Operativas-Seguridad/scripts/extraer_3t.py` (JP). Se validó el 16/12
contra las 29 mesas del 9-6 al 25-11: 34 semanas, 918 valores, sin diferencias
con los CSV del mapa, y la operatividad igual a `Datos_CSV_3T`. Si cambia una
regla, cambiarla en los dos lados.

## Cargar una mesa (Coordinación y admin)

«Cargar Mesa Operativa» → arrastrar el PDF. El nombre tiene que traer la fecha
(«Mesa Operativa 25-11-2026.pdf»). La pantalla muestra:

1. las dos semanas que trae la mesa, con sus totales y el control de que
   localidades y comisarías sumen el total del informe;
2. la operatividad leída;
3. qué semanas ya publicadas va a reemplazar.

Después, opcionalmente, los casos (se ven como puntos de robo; ver arriba): calle + altura o calle + cruce, localidad y
categoría. «Ubicar» los busca en el callejero oficial (mitad de cuadra o
esquina). Lo que no aparece se marca tocando el mapa o se publica sin punto.

Publicar llama a `publicar_mesa_seguridad()` (migración `0041`): todo o nada.

## Base

`0041_seguridad.sql`: `seguridad_semanas`, `seguridad_eventos`,
`seguridad_casos` y la función de publicación. Lectura: cualquiera con perfil.
Escritura: `es_admin()`.

Carga inicial (una vez, después de `0041`):
`supabase/datos/carga-inicial/07-seguridad.local.sql`. No está en el repo
(`*.local.sql`); lo genera `mapa-seguridad/carga_portal.py` en el repo de
contexto. Trae las 34 semanas del 23/03 al 22/11 y los 11 casos de la mesa del
4-8.

## Puntos estimados (desde el 17/12/2026)

Cada mesa trae mapas con un punto por hecho, de color según la modalidad. Son
capturas de Google Maps: un script de Python las alinea con el plano de calles,
detecta los puntos y une los que se repiten entre mapas (el mapa de una
comisaría y el de una carátula muestran el mismo hecho). Detalle y controles en
el encabezado de `procesar_mesas.py`.

- Son aproximados: el tooltip muestra el margen (30 m en mapas de zona, 50 m en
  los del partido entero). Pueden faltar hechos que en la imagen se superponían.
- Se excluyen los mapas de patrullaje sugerido y de hallazgos (no son hechos) y
  los que muestran otro período que la semana de la mesa.
- **Se cargan aparte**, porque el navegador no procesa las imágenes. Por cada
  mesa nueva, en el repo de contexto:
  1. `py -3.12 mapa-seguridad/puntos_aprox/procesar_mesas.py --solo <d-m-aaaa>`
  2. `py -3.12 mapa-seguridad/carga_portal.py --puntos`
  3. correr `supabase/datos/carga-inicial/08-seguridad-puntos.local.sql` en el
     editor SQL (después de `0042_seguridad_puntos.sql`, una sola vez).

## Reglas que no hay que deshacer

Ver `docs/decisiones/2026-12-16-mapa-seguridad.md`.
