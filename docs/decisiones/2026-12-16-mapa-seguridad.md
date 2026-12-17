# Mapa de seguridad en el portal (16/12/2026)

Decisiones de Tomás al pasar la maqueta de `mapa-seguridad/` al portal.

1. **Los datos viven solo en Supabase, detrás de RLS.** Este repo es público y el
   JavaScript se descarga sin login: nada de seguridad va en el código, en
   fixtures ni en CSV del repo. Las pruebas usan texto sintético. La carga
   inicial es un `*.local.sql` que no se versiona.
2. **Casos a nivel de cuadra.** Se guarda «Suipacha al 2100» o «Yrigoyen y
   Chubut», nunca la altura exacta (se redondea antes de publicar). No hay
   campos para nombres, número de causa ni relato: solo categoría y localidad.
   La categoría usa las de la propia mesa (robo en finca, robo automotor,
   herido en ocasión de delito, otro).
3. **El PDF se sube en el portal y se lee en el navegador**, como la
   programación de Bacheo. El archivo no se guarda en ningún lado.
4. **Si una semana vino en dos mesas, manda la más nueva.** Es la regla del mapa
   desde noviembre. El informe trimestral de JP (`Datos_CSV_3T`) usa la mesa
   donde la semana es principal; al 16/12 eso da una sola diferencia en 594
   valores (semana del 06/07, Ciudadela 25 contra 24).
5. **La variación es solo contra la semana inmediata anterior.** Si falta una
   mesa, se muestra «sin semana anterior» en vez de comparar contra dos semanas
   atrás.
6. **Una mesa que no se puede leer no publica.** Si el formato cambia y no sale
   ninguna fila, la carga da error. Así no se pisan semanas buenas con ceros
   (pasó en el script con la mesa del 22-9). Si la fuente no cierra (las
   comisarías suman 167 y el total dice 166), se publican las filas y queda un
   aviso visible.
7. **La idea 8 de la maqueta (puntos estimados desde los mapas) entró el 17/12**,
   en una tabla propia (`0042`) y no como casos: son aproximados y vienen de otro
   proceso. Se generan en Python, fuera del portal, porque hay que procesar
   imágenes. La escala se busca solo entre los niveles de zoom de Google (15,7 /
   7,9 / 3,9 / 2,0 m por píxel): buscarla libre dejaba calzar la trama de
   manzanas en escalas falsas.
8. **El filtro por tipo es solo para los puntos.** Las mesas dan los eventos por
   tipo de delito solo para el partido entero, no por localidad ni comisaría:
   las zonas del mapa no se pueden filtrar por tipo.
