# Bacheo: todos los reclamos en el mapa, y cruce a 200 m

**Fecha:** 02/12/2026 · **Pidió:** Tomás · Completa `2026-11-20-reclamos-bacheo-my-maps.md`

## Qué se decidió

1. **El mapa muestra todos los reclamos**, con o sin trabajo y aunque el período no
   tenga programación. Al My Maps (solo Caseros y Ciudadela) se suman los del sheet
   Escucha Activa, en la tabla `bacheo_reclamos` (`0039`).
2. **Un trabajo atiende un reclamo a 200 m o menos**, igual que el sheet «Seguimiento
   Bacheo». Reemplaza 0/15/25 m y el estado «cerca».

## Qué cuidar

- **Los datos no van en este repo.** Los genera `exportar_portal.py` (en el otro repo)
  como `*.local.sql`, sin nombres, teléfonos ni texto del reclamo. Las direcciones que
  suelen ser la casa del vecino van por cuadra.
- **No es en vivo:** hay que regenerar y correr ese SQL cada vez que cambia el sheet. El
  mapa dice a qué fecha está.
- **El My Maps repite el total en cada renglón** del mismo punto. Se cuentan renglones
  (157), no la columna (daba 269).
- **Cuentan todos los tipos de trabajo, con dos distancias** (03/12/2026): 200 m los que
  arreglan la calzada (asfalto, hormigón, reconstrucción) y 100 m los demás (sellado,
  pintura, viales…). Los reclamos no tienen tipo: más de la mitad solo nombra el lugar, así
  que no se sabe si el trabajo los atiende. Por eso el pin dice qué trabajo tiene cerca. El
  sheet de seguimiento no cuenta el segundo grupo: los totales pueden diferir.
- **«Ya tuvo un trabajo programado»** (naranja): lo alcanzó un trabajo de antes del período
  y posterior al reclamo (`fecha`, migración `0040`; sin fecha, desde el 21/09/2026).
