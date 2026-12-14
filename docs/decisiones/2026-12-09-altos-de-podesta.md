# Bacheo: Altos de Podestá se marca en todo el barrio y cruza solo adentro

**Fecha:** 04/12 y 09/12/2026 · **Pidió:** Tomás · Completa `2026-12-02-todos-los-reclamos-bacheo.md`

## Qué se decidió

1. **Sin calles, todo el barrio** (04/12). La planilla de programación casi nunca dice en
   qué calles de Altos de Podestá se trabaja, y las internas («Calle D y Calle 8») no están
   en el callejero. Un renglón que solo nombra el barrio se ubica solo con el contorno del
   barrio; uno con calles que no se encuentran ofrece el botón «Todo Altos de Podestá».
2. **El contorno es uno solo** (09/12): el límite de barrio de OpenStreetMap
   (`ALTOS_DE_PODESTA` en `src/datos/bacheo/barrios.js`). Antes se dibujaba a mano en cada
   carga, y esos dibujos quedaron en `bacheo_trabajos` y `bacheo_lugares` con bordes que
   se pasaban a Pablo Podestá. Por eso:
   - al cargar, el barrio entero usa el contorno oficial aunque la memoria de lugares
     tenga un dibujo (`ubicarTrabajo`);
   - al cruzar, todo trabajo de Altos guardado como polígono se cruza con el contorno
     oficial (`geometriaParaCruce`). No hace falta corregir la base.
3. **Sin margen** (09/12): el barrio entero atiende solo a los reclamos de adentro. Con
   los 50 m de la regla general, un reclamo de Pablo Podestá frente al barrio quedaba «en
   curso» sin serlo.

## Qué cuidar

- Los trabajos de Altos con calles conocidas (punto o línea) siguen con la regla general
  de 50 m.
- Si el contorno de OpenStreetMap resulta mal en algún tramo, se corrige en `barrios.js`:
  la comparación con «todo el barrio» es por igualdad de coordenadas, así que cambiar el
  contorno alcanza para cargas nuevas y viejas.
- El sheet «Seguimiento Bacheo» (`seguimiento.py`) no tiene esta regla: en Altos puede
  contar reclamos que el portal no cuenta.
