# Traspaso actual

**Este archivo es el estado vivo del proyecto.** Lo actualiza quien cierra una
sesión de trabajo y lo lee quien abre la siguiente, sea JP o Tomás. Reemplaza al
mecanismo de pedirle a la IA un resumen para pegárselo a la IA del otro: acá el
canal es git.

**Cómo se usa:**

1. Al abrir la sesión: `git pull` y leer este archivo.
2. Al cerrarla: reescribir las secciones 1 a 4 con el estado nuevo, commitear y
   pushear.
3. Cuando un traspaso queda históricamente interesante, se archiva como
   `docs/traspaso-DD-MM-tema.md` y acá queda solo lo vigente.

**Qué NO va acá:** el detalle de qué archivo se tocó (eso está en el diff), la
conversación con la IA, ni nada que ya diga el `README.md` o el `CLAUDE.md`. Va lo
que el otro no puede deducir leyendo el repo.

---

**Última actualización:** 02/12/2026 · Claude, por pedido de JP
**Traspasos que continúa:** `traspaso-07-09-autenticacion.md` (Tomás),
`traspaso-04-09-supabase-en-vivo.md` (JP)

---

## 1. Dónde está parado el portal

### Seguimiento: el acta de compromisos se crea desde el portal (02/12, rama `feat/acta-en-drive`, sin mergear)

El acta de compromisos que hoy se escribe a mano en Docs ahora puede salir del
portal, en dos lugares:

1. **«Guardar y descargar acta»** en Cargar nuevo seguimiento: guarda como
   siempre y baja el .docx, para revisarlo o compartirlo.
2. **«Preparar envío»** dentro de «Enviar compromisos» crea el acta si hace falta: si
   en la carpeta Compromisos de la secretaría NO hay un documento con la fecha de
   la reunión y el portal tiene un seguimiento realizado de esa área y fecha con
   compromisos, lo crea como **Google Doc** (nombre `Compromisos <Área> dd/mm`, sin
   extensión, como las que se escriben a mano), lo deja elegido y sigue con el PDF,
   los destinatarios del Calendar, la firma y el borrador de Gmail. En la revisión
   hay un enlace «Editar el acta en Google Docs»: para que el PDF tome los cambios
   se vuelve con «Editar reunión o materiales» y se toca «Preparar envío» otra vez
   (no crea una segunda acta: la que ya está en la lista queda elegida).

Lo que no se deduce del diff:

1. **Primero estuvo en la rama `feat/acta-compromisos` (ya en `main`)** un botón
   «Guardar y preparar mail» que abría Gmail por su cuenta. Se superponía con
   «Enviar compromisos», que ya hacía eso mejor, y se sacó en esta rama.
2. **El Word no se arma desde cero.** `src/assets/base-acta.docx` es un acta real
   del Drive con el cuerpo vaciado y un marcador `@@CUERPO@@`. Trae Montserrat
   incrustada y el membrete. Para cambiar membrete o tipografía hay que rehacer
   la base desde un acta nueva, no tocar el código. Dependencia: `jszip`.
3. **`crearActa` convierte y no duplica.** Manda el .docx pero pide `mimeType` de Google Docs en los metadatos, y Drive lo importa. Además reconsulta la carpeta antes de escribir y se niega si
   ya hay un documento de esa fecha (dos actas del mismo día harían que
   `compromisoDeLaReunion` no pueda proponer ninguna).
4. **Sin «Tema».** Las actas del Drive escriben `Tema | acción`; el portal no
   tiene ese campo y se decidió no agregarlo todavía (toca el esquema de
   Supabase). Si se retoma, el candidato es el nombre del proyecto vinculado.
5. **Permisos de Google:** no hace falta nada nuevo, el portal ya pide `auth/drive`.
6. **Cómo se elige el seguimiento del portal:** por área (comparada sin el prefijo
   «Secretaría de», sin tildes, y aceptando que una sea el comienzo de la otra) y
   por fecha EXACTA de la reunión del Calendar. Si el seguimiento se cargó en el
   portal con otra fecha, no se crea nada: el modal avisa que no hay compromisos de esa
   reunión y «Preparar envío» pide elegir un documento de Drive.

Prueba: `node scripts/verificar-acta-drive.mjs` corre el flujo en Chrome con
Google, Supabase y sesión ficticios (reunión → carpeta → «Preparar envío» crea el
Doc → decodifica el .docx subido y verifica contenido, Montserrat y membrete →
enlace de edición → PDF → volver a preparar sin duplicar → borrador de Gmail). Pasa.

Pendiente: probarlo UNA vez con Google real —lo ficticio no reemplaza que Drive
acepte la subida con los permisos de verdad, ni muestra cómo queda el Doc
convertido (si se pierde algo de formato: tipografía, viñetas, membrete)—. Con un seguimiento de prueba, y
borrando después el acta de la carpeta Compromisos.

### Eventos: calendario «estilo oficina» (30/11)

La vista Calendario de Eventos pasó a una grilla sobria tipo Outlook
(`src/modulos/eventos/CalendarioEventos.jsx`, lógica en `grillaMes.js`),
aprobada por JP sobre un boceto el 30/11:

- Cada día es un botón: abre su agenda en el panel derecho (lugar, área, tipo,
  estado y requerimientos). Sin día elegido, el panel muestra los próximos
  eventos, que es lo que había antes en esa columna.
- Barra lisa = confirmado, rayada = previsto (como «tentativo» en Outlook).
- El «Descargar PDF» de abajo quedó en la barra del calendario, junto al filtro.
- **No se tocó `componentes/Calendario.jsx`**: lo siguen usando Inicio y
  Seguimiento con su estilo de siempre. Si se quiere el mismo estilo ahí, es
  una decisión aparte.

### Eventos: «Descargar PDF» del calendario (30/11)

Botón en la barra del calendario de Eventos. Arma el mes visible (respeta el
filtro de área) en una hoja A4 apaisada y abre el diálogo de impresión para
guardarlo como PDF. Es el diseño que JP le pasó al jefe el 30/11: nombre, lugar,
hora, sigla del área y estado de cada evento, más los totales por estado.

- La hoja se imprime desde un iframe oculto, no desde la página: `impresion.css`
  fija A4 vertical y no queríamos tocar los reportes que dependen de eso.
- Feriados: sólo los nacionales inamovibles. Los trasladables cambian por
  decreto cada año; no están cargados en ningún lado del portal.
- Si un mes viene muy cargado, reduce la escala para no partir la hoja en dos.

### Seguimiento: «Actualizar desde Calendar» (26/11)

Botón en la tarjeta «Próximos seguimientos». Con la cuenta de Google de quien
lo toca (sólo permiso `calendar.readonly`), lee los eventos con «seguimiento»
en el título de los próximos 90 días del calendario principal y propone tres
tipos de corrección: reprogramar (fecha u hora), agendar lo que falta y dar de
baja lo agendado sin evento. Se aplica sólo lo tildado; las bajas vienen
destildadas. El portal nunca escribe en Google.

Como `seguimientos` no guarda el id del evento, el cruce es por secretaría
(deducida del título con `coincidenciaUnica`) y fecha, emparejando por
cercanía hasta 21 días. Lógica en `src/datos/sincronizarCalendar.js`; prueba en
Chrome con Google ficticio en `scripts/verificar-sincronizar-calendar.mjs`.

**Pendiente:**

- Es el disparo manual de la sincronización de los sábados que se decidió el
  16/11 para la previa del lunes. La automática (Edge Function + cuenta de
  servicio) sigue sin hacer. Guardar `id_evento` en `seguimientos` volvería
  exacto el cruce en las dos.
- Encontrado de paso, sin corregir: `ConvocarSeguimiento.jsx` busca las áreas
  en `bd.areas`, que no existe (están en `bd.catalogos.areas`). Por eso la
  convocatoria nunca propone la secretaría a partir del título.

### Bacheo: programación en el mapa, por semana, mes o trimestre (17-19/11)

Módulo `/bacheo` (Herramientas → Bacheo), a partir de las maquetas de Tomás.
Coordinación sube los dos PDF semanales del área (asfalto y hormigón), el portal
los lee en el navegador, ubica cada trabajo en el callejero oficial, se revisa lo
dudoso y se publica la semana. Lo ven todos; carga Coordinación. Panel por
localidad. Detalle en `docs/bacheo.md`; por qué vive fuera del store, en
`docs/decisiones/2026-11-17-bacheo-fuera-del-store.md`.

En producción desde el 17/11, con la migración corrida y las 36 semanas de enero
a noviembre cargadas (SQL generado desde `Trabajo/analisis/mapas-seguridad-bacheo/`).

**19/11:** el desplegable de semanas se reemplazó por un mini calendario
(`SelectorPeriodo.jsx`) que elige semana, mes o trimestre; la lógica está en
`src/datos/bacheo/periodo.js`. En un mes o trimestre cada lugar aparece una vez
(se consolida por lugar y tipo) y la tira de días pasa a ser una tira de semanas.
El período va en la URL (`?semana=`, `?mes=`, `?trimestre=`), así se puede pasar
el link.

**20/11 — capa de reclamos:** el mapa suma los reclamos del My Maps de bacheo del
área (Caseros y Ciudadela), leídos en vivo, y los cruza con los trabajos del
período: con trabajo programado, cerca (a verificar) o sin trabajo. Panel con la
lista de los alcanzados y, en cada trabajo, cuántos reclamos le caen encima. Por
qué en vivo y no en Supabase: `docs/decisiones/2026-11-20-reclamos-bacheo-my-maps.md`.

**Para que aparezca en producción:** cargar `VITE_MYMAPS_RECLAMOS_BACHEO` en Vercel
(el valor lo tiene JP) y redesplegar sin caché. Sin la variable, la capa no se
muestra y el resto anda igual.

**Deuda vista al pasar:** `node scripts/verificar-mapa.mjs` falla también en
`main` sin estos cambios («el mapa compilado está vacío»). No se investigó.


### Invitar a la reunión: sólo el mail (03/11)

El modal de «Invitar a la reunión» (Eventos y Mesas) suma la casilla «Ya está
agendada en Calendar: sólo preparar el mail»: esconde el paso de Calendar, el
título del evento y la duración. Antes el mail ya era independiente, pero con
los dos pasos a la vista parecía obligatorio agendar. El mail tampoco exige ya
el título de Calendar.

También suma «Restablecer textos»: vuelve título, asunto, mensaje, hora,
duración y lugar a la base de la mesa sin tocar los invitados. Hace falta
porque la plantilla se guarda sola al usarla (en `localStorage`): JP usó el
botón de Eventos para la reunión de Barrios Populares del 22/10 y su plantilla
de Eventos quedó con ese título (y quizás esos invitados).

### Modificar fecha de Seguimiento (20/10)

**Eliminar duplicados (20/10):** el diálogo también permite eliminar un
seguimiento agendado, con confirmación que identifica área, fecha y hora.
Reutiliza `eliminarSeguimiento`: baja lógica del registro elegido, sin borrar
las otras reuniones ni sus compromisos. No cancela eventos de Google Calendar.
La opción no se ofrece para seguimientos realizados. La prueba en Chrome
incluye dos reuniones ficticias de Seguridad del 04/11, cancelación, error y
reintento, y conservación de la otra reunión después de recargar.

Disponible desde la reunión en el calendario, «Modificar fecha» en la lista y
el historial por área, también para corregir reuniones pasadas. Guarda fecha y
hora mediante la actualización parcial existente; conserva el mismo registro,
sus compromisos y su contenido. No requiere migración.

El cambio alcanza al portal: el usuario debe modificar por separado el evento
de Google Calendar, como explica el formulario. No existe un identificador de
Calendar persistido en el seguimiento que permita sincronizar ambos.

Validado con `npm run verificar`: 441 pruebas, build, 132 comprobaciones de
render y 29 rutas auditadas. `node scripts/verificar-fecha-seguimiento.mjs`
prueba lista, calendario, historial, cancelación, validación, error y reintento,
persistencia al recargar, vínculos y bitácora en Chrome con datos ficticios.
Capturas de escritorio y móvil revisadas. No se modificaron reuniones reales
durante las pruebas.

### Convocatorias de Seguimiento (06/10, mergeado a `main` el 09/10)

«Enviar convocatoria» en Seguimiento prepara un borrador de Gmail con los invitados
de una reunión elegida en Calendar, los compromisos anteriores como PDF y el enlace
de la PPT que completará el área. Puede reutilizar una presentación o copiar su
template con el número siguiente. Una persona revisa y envía desde Gmail.
El mensaje sale en HTML: `**texto**` va en negrita y `[texto]` enlaza a la PPT
(sólo a la PPT, a propósito); la revisión muestra una vista previa.

**Cliente OAuth creado (09/10)** en el proyecto `bot-coordinacion` de Google Cloud,
con la cuenta del equipo: tres APIs habilitadas, audiencia Externa en modo
Prueba. JP lo probó en local con su cuenta: Calendar, Drive y preparación andan.

**Activo en producción desde el 09/10:** `VITE_GOOGLE_CLIENT_ID` y
`VITE_GOOGLE_SEGUIMIENTO_FOLDER_ID` cargadas en Vercel (tipo Config, Production)
y verificadas dentro del bundle publicado.

**Pendiente:**
1. Probar una convocatoria completa desde producción y mirar el borrador en Gmail
   (negrita y enlace a la PPT todavía no se vieron en un Gmail real).
2. ~~Usuarios de prueba~~ — hecho el 09/10: el equipo está cargado en Google Auth
   Platform → Público (cuenta del equipo). Quien se sume después va ahí; sin eso,
   Google le niega el acceso.
3. `node scripts/verificar-convocatoria.mjs` falla al final por un 400 de
   Supabase en `GET /rest/v1/eventos` (el script no simula Supabase y usa el
   `.env.local` real). No lo trae esta rama —no toca esa consulta—, pero hay que
   ver si producción devuelve lo mismo.

**Envío de compromisos (09/10):** botón «Enviar compromisos» en Seguimiento. Mismo
diálogo con `tipo="compromisos"`: toma la última reunión realizada, adjunta el
documento de Compromisos de esa fecha y arma «Compromisos | Seguimiento <Secretaría>
<dd/mm>». JP lo probó con su cuenta y quedó bien.

**Firma:** los dos mails llevan la firma predeterminada de Gmail de quien prepara el
borrador (permiso nuevo `gmail.settings.basic`, ya agregado en Google Auth Platform).
El portal no escribe firma propia; las palabras clave van en negrita. Quien ya se
había conectado tiene que volver a aceptar los permisos.

**Mesa de Eventos: agendar y convocar (09/10).** «Invitar a la reunión» ya no abre
links precargados: crea el evento «Reunión Mesa Eventos» en el Calendar de quien
convoca —Google avisa a los invitados al crearlo, con confirmación previa— y arma
la convocatoria «Mesa Eventos | dd/mm» como borrador de Gmail, con el texto que JP
manda a mano. Sin campo de presentación en Eventos. Las demás mesas usan el mismo
modal con su plantilla genérica. Permiso nuevo `calendar.events`: hay que sumarlo
en Google Auth Platform → Acceso a los datos, y el equipo vuelve a aceptar
permisos. La plantilla (invitados incluidos) sigue en el navegador de cada uno.
Prueba sin cuentas reales: `node scripts/verificar-invitacion.mjs`.

**Mesa de Eventos: enviar compromisos (09/10).** Botón «Enviar compromisos» en
Eventos: borrador para los invitados de la última reunión realizada, con el último
documento de Drive Eventos → Cultura → Compromisos en PDF y la última PPT de
Cultura → PPT en .pptx («último» = número más alto del nombre). Variable
`VITE_GOOGLE_EVENTOS_FOLDER_ID` ya cargada en Vercel (el ID está en
`contexto/drive/00-general.md`, no en el repo). Los borradores ahora suben por
`upload/gmail/.../drafts` (hasta 35 MB) para que entre el .pptx.
Prueba: `node scripts/verificar-compromisos-mesa.mjs`.
**Sigue:** barrios (invitación y compromisos con su carpeta y su texto).

**Rediseño estilo flota (en `main` desde el 16/10).** Barra superior navy con la
marca y la sesión; lateral gris con los módulos agrupados («Seguimiento de
gestión», «Proyectos», «Herramientas») que en escritorio queda como riel de
íconos y se despliega al pasar el cursor, por encima del contenido. Tokens
`--color-superior-*` y `--color-lateral-*` con su versión BlueNight. Se tomó el
estilo de flota, no su navegación. Los botones siguen con el azul `#1D5FA8`.

**Rama sin mergear:** `feat/barrios-invitaciones-compromisos` (barrios, invitados
predeterminados y calendario general, 14/10): falta revisarla.

Circuito, configuración y límites en `docs/convocatorias-seguimiento.md`.
La rama también trajo las invitaciones manuales de Mesas y Eventos.

### Inicio: acceso al organigrama (29/09)

JP facilitó el enlace al archivo municipal de Drive para abrirlo desde Inicio.
La implementación y el build están verificados; el acceso al archivo con las
cuentas de los usuarios del portal no se pudo comprobar desde este entorno.
Si alguien recibe un error de permisos, revisar el uso compartido del archivo.

### Reportes: plantilla «Informe de Dirección» (22/09)

Primera vez que el informe del lunes se arma desde el portal y no desde los
Sheets. Reportes ofrece la plantilla fija **Informe de Dirección**, con tres
bloques —eventos de la semana en curso y la siguiente, compromisos vigentes por
secretaría, y compromisos vigentes de las mesas— y diseño institucional al
imprimir: navy `#0f3d6e` y naranja `#ea8b2d` como tokens propios, activos sólo
bajo la clase `informe-institucional`. JP aprobó ese diseño el 21/09 sobre un
PDF armado aparte.

No recorta por proyecto ni por período: muestra todo lo vigente, porque un
compromiso abierto no deja de importar porque nadie lo haya tocado esa semana.
Sólo los eventos tienen ventana.

**Pendiente:** abrirlo en el navegador con sesión real y la base completa, para
ver varias mesas con compromisos a la vez. Lo verificado hasta ahora es render
estático y captura headless.

**El «Informe de Secretaría» quedó fuera** por decisión de JP del 22/09: se
había construido en la misma rama, pero no va al portal. La maquinaria genérica
de plantillas (`plantillasReportes.js` y sus helpers) sigue en pie porque es por
donde pasa el Informe de Dirección; lo que se sacó es esa plantilla, su lista de
proyectos y su cargador de altas.

**Senado de la Nación** se registra en Posicionamiento, sin estado ni novedad
agregados por inferencia. Es un alta que pidió JP el 18/09, independiente del
informe.

### Apariencia: modo BlueNight (21/09)

La barra lateral incorpora un switch **BlueNight**. Activa un tema oscuro azul
aplicado mediante los mismos tokens semánticos del portal, por lo que alcanza
superficies, tablas, formularios, gráficos y estados sin estilos particulares
por pantalla. La preferencia queda guardada por navegador y no se sincroniza
con Supabase ni afecta a los demás usuarios.

La variante elegida es **Grafito frío**: fondo `#101419`, tarjetas `#1A2027`
y barra lateral `#151A20`. El azul queda reservado para acciones, selección y
series de datos, en vez de teñir todas las superficies.

- El control es alcanzable por teclado, anuncia su estado como switch y tiene
  objetivo táctil de 44 px.
- Validación: 402 pruebas y build aprobados. El chequeo de contraste lee
  también la paleta BlueNight. `npm run verificar` llega a humo y encuentra
  cuatro expectativas antiguas de `/mesas` (textos previos al rediseño), sin
  relación con este cambio.

### Monitoreo: las actualizaciones de compromisos se guardan al finalizar (21/09)

Pasaba que una actualización de compromiso se escribía al apretar «Guardar
cambios», y volver sobre el mismo compromiso 15 minutos después dejaba dos
actualizaciones en el mismo monitoreo (Trabajo y Producción). Ahora, con el
monitoreo abierto, lo que se edita queda como **borrador en localStorage**
(clave aparte, por id de monitoreo, vía `repositorio.js`) y recién
«Finalizar monitoreo» lo aplica: una actualización por compromiso.

- Borrador **vacío** (sin texto, sin cambio de estado, fecha ni unidad) = no hay
  actualización. Criterio en `src/datos/borradoresCompromisos.js`, con test.
- **Decidir:** un cambio de estado *sin texto* hoy SÍ cuenta como actualización
  (así se comportaba antes). Si JP quiere que sin texto no cuente, es un cambio
  de una línea en `esBorradorVacio`.
- Alcance: solo compromisos existentes. Guardar el **proyecto** y **crear** un
  compromiso nuevo siguen escribiendo al instante.
- Limitación conocida: los borradores viven en el navegador donde se cargaron;
  no se retoman desde otra compu.
- Sin definir: reabrir un monitoreo ya finalizado para corregir. Queda cerrado.

### Estado de producción documentado al 15/09

**La persistencia está cerrada.** No queda nada de gestión viviendo en el
navegador. Verificado el 14/09 recorriendo el repo y consultando la base, no de
memoria.

| Qué | Estado |
|---|---|
| Migraciones `0001` a `0031` | **Aplicadas en la base real.** `0027` a `0030` verificadas por REST el 14/09; `0031` verificada llamando a su RPC, que responde |
| Migraciones `0032` a `0036` | **Escritas, sin aplicar.** `0032` limpia los saltos de línea que dejó `0031`; `0033`-`0035` son notas de proyecto y el programa de estratégicos; `0036` suma la reunión de agenda de eventos como cuarto origen de compromisos |
| `0001_esquema.sql` | Describe el esquema **tal como está corrido**, y no se edita. Lo nuevo va siempre en una migración propia — el 14/09 se revirtió un cambio que se le había hecho encima y pasó a `0036` |
| Colecciones | Las 18 del esquema leen de Supabase. `actualizaciones_compromisos` es la excepción deliberada: se pide por compromiso, no se hidrata entera |
| Catálogos | Los 12 administrables se guardan en la base. Lo que agrega una persona lo ven todas |
| Escrituras | Ninguna operación del repositorio se saltea Supabase |
| RLS | Las 47 tablas con política. Las 9 que todavía no usa nadie niegan todo hasta que alguien defina su acceso (`0026`) |
| Concurrencia | El Layout refresca al cambiar de ruta, con piso de 30 s. Antes sólo Proyectos y Eventos lo hacían, así que lo que cargaba un compañero no aparecía hasta recargar la página |
| Errores de guardado | Barrido completo: queda un solo `try` sin `catch` en el repo, en `enLote`, y ahí es correcto |
| Organigrama | Subsecretaría y dirección en cada compromiso, en cascada (`0027`) |
| Mesas | Agendar y editar reuniones, carpeta de Drive por mesa y por reunión, color por mesa |
| Base cartográfica del Mapa | OpenFreeMap con estilo Liberty queda como base predeterminada; el Geoportal conserva el callejero municipal alternativo y sigue aportando límites y cuadras oficiales |
| Posicionamiento | Ficha propia por programa, con su carpeta de Drive |
| Compromisos | La novedad va a `actualizaciones_compromisos`, ya no se concatena a `descripcion`. En Seguimiento, el detalle desplegable usa un panel operativo compacto: última novedad e historial a la izquierda, carga de estado/comentario a la derecha, edición de unidad responsable plegada y metadatos al pie |
| Eventos | Rediseñado como agenda ejecutiva y, desde el 14/09, ya no es un módulo propio: es una pestaña de Mesas de trabajo. `/eventos` redirige conservando sus parámetros |
| Cobertura de Monitoreo | Gráfico apilado semana a semana del mes en curso, por secretaría. Coordinación y Secretaría General quedan afuera: no tienen Monitoreo propio |
| Cierre de Monitoreo | «Finalizar monitoreo» cuenta también las actualizaciones de compromiso, no sólo las de proyecto — un área sin proyectos cargados no podía cerrar nunca su monitoreo |
| Mis áreas | «Compromisos pendientes» dejó de ser tabla: agrupado por vencimiento, con los días que faltan. El CSV sigue siendo el mismo |
| Filtros de Monitoreo | Arrancan plegados (`desplegable` en `TarjetaFiltros`, opt-in). Plegados siguen diciendo cuántos hay aplicados |
| `npm run verificar` | Pasa: 396 tests, build, humo y accesibilidad |

## 2. Lo próximo, en orden de lo que más desbloquea

**Nota de cartografía (JP, 14/09):** el mapa vacío en producción se debía a
importar el worker de MapLibre con `?url`: Vite omitía `maplibre-gl-shared.mjs`.
Debe usarse `?worker&url`. Probar en desarrollo o comprobar que existe un canvas
no detecta esta regresión. `node scripts/verificar-mapa.mjs` compila el portal,
usa los dobles de sesión/datos de humo y comprueba el callejero en Chrome; requiere
conexión a OpenFreeMap. No accede a datos de gestión reales.

**Navegación del mapa:** restringida al rectángulo del límite oficial de Tres de
Febrero con 6 % de margen para calles limítrofes; el alejamiento máximo se adapta
al tamaño del panel. Se aplica también al formulario y al callejero municipal.

1. **Aplicar las migraciones pendientes desde el SQL Editor**, en orden. Ninguna
   se puede correr por REST: la red del municipio bloquea Postgres directo.

   - `0032_limpiar_novedades_rescatadas.sql` — cosmética, no bloquea nada: una
     de las tres novedades rescatadas quedó con dos saltos de línea al final,
     porque el `trim()` de Postgres saca espacios pero no saltos. En pantalla
     son dos renglones vacíos colgando del comentario.
   - `0033` a `0035` — notas de proyecto y el programa de proyectos
     estratégicos.
   - `0036_compromisos_de_evento.sql` — la reunión de agenda de eventos como
     cuarto origen de compromisos. Decisión de JP del 14/09: el diseño va como
     está. Si el editor se queja del `alter type ... add value`, correr la
     sección 1 sola y después el resto. Después conviene verificar por REST que
     `reuniones_evento` responde y que `compromisos?origen_tipo=eq.evento` deja
     de dar 400.

   El front todavía no usa nada de `0036`: la migración habilita el esquema, las
   pantallas de la reunión de eventos están por hacerse.

2. **Probar contra datos reales lo que entró entre el 11 y el 14/09.** Es
   bastante y casi nada se usó todavía: el alta de un compromiso con
   subsecretaría y dirección, agendar y editar una reunión de mesa, la ficha de
   un programa de posicionamiento, la agenda de Eventos, y guardar una novedad
   ahora que la RPC existe.

3. **Actualizar `README.md` y la sección de persistencia de `CLAUDE.md`.**
   Los dos describen un portal que todavía guardaba en el navegador.

## 3. Decisiones pendientes (necesitan que alguien defina, no que alguien programe)

1. **Si el repositorio debería seguir siendo público.** Es un sistema de gestión
   municipal: no hay nada que ganar con que sea abierto, y sí bastante que
   perder. Hoy los mails del equipo se mantienen fuera del repo a mano
   (`supabase/datos/usuarios-autorizados.local.sql`, excluido por `.gitignore`),
   que es una defensa que depende de que nadie se olvide.
2. **El `tipo_id` de 8 proyectos de Obras** que quedaron con `tipo_id = 'Obra'` y
   `es_obra = false`: Cartelería, Cuadrilla Municipal, Intervenciones
   Contratadas, Obras Particulares, Restauración casona Bosch, OC, Licencias de
   conducir, Obras de mantenimiento. ¿Servicio? ¿Gestión interna? Es una
   decisión por proyecto.
3. **De qué programa cuelgan los 15 proyectos sin cargar** (`02b` y `02c` en
   `supabase/datos/carga-inicial/`). Los tres de Salud —Presentismo, Turnos
   efectivos, Uso de Agenda— parecen colgar de un programa real, no de "Agenda".
4. **Dónde entran los contenedores sin lugar en el modelo**: `Reportes MI3F`,
   `Agenda Roco`, `Informe de Estadísticas Generales`.

## 4. Deudas anotadas, ninguna urgente

1. **79 de los 99 compromisos no tienen fecha límite.** Como la alerta por
   vencimiento se deduce de esa fecha, el motor de alertas no opera sobre el 80%
   de los datos. Quedan sin fecha Seguridad (37 de 37), Ambiente (33 de 45) y
   Salud (9 de 9); Obras, Capital Humano y Trabajo y Producción ya no tienen
   ninguno.

   El 13/09/2026, por decisión de JP, se **borraron definitivamente** los 46
   compromisos sin fecha límite de **Obras (13), Capital Humano (24) y Trabajo y
   Producción (9)** — todos del histórico cargado el 04/09 desde los `_db`, sin
   proyecto asociado y mudos para el motor de alertas. El borrado arrastró en
   cascada sus 46 filas de `actualizaciones_compromisos`; ningún
   `temas_monitoreo` los referenciaba. Backup previo en el repo de trabajo de JP:
   `archivos_varios/backup_compromisos_sin_fecha_obras_th_cap-humano_2026-09-13.csv`
   (y el `.json` con las actualizaciones). Trabajo y Producción quedó sin ningún
   compromiso cargado.
2. **Los 130 compromisos están sin responsable.** El `_db` de origen no lo registra.
3. **Un proyecto tiene comillas dobles espurias en el nombre**, arrastradas del
   CSV: `"Plan Estratégico de los Espacios de Primera Infancia (EPIs)"`.
4. **La rama `feat/autenticacion` en GitHub** ya está fusionada en `main`. Se
   puede borrar.
5. **El remoto `origin` (`Sr4312/Coordinacion3F2.0`) quedó abandonado** en el
   commit del 19/08. O se lo actualiza, o se lo saca de la copia local para que
   nadie pushee ahí por reflejo. Ver `CLAUDE.md`.
6. **Compatibilidad temporal de rangos de evento:** se puede retirar la marca
   `[[portal_fecha_hasta:...]]` de `supabaseEventos.js`, ahora que `0011` está
   aplicada, cuando se confirme que no quedan clientes con el build anterior.
7. **Los catálogos los edita sólo `admin`** (`0025`). Es lo correcto —renombrar
   una secretaría se propaga a todos los informes— pero significa que jefatura
   de gabinete e intendencia no pueden corregir un nombre sin pedirlo.

### Deudas que se saldaron y por qué se sacan de la lista

- *"`marcarEstrategico()` escribe dos campos que no existen"* — `0024` agregó
  `id_origen_estrategico` y extendió la RPC. El front los manda y los lee.
- *"El front manda `origen_estrategico: 'base'` y el enum no lo acepta"* — el
  traductor ahora manda `null`, que es lo que significa "base maestra". El enum
  no necesita un tercer miembro para decir "ninguno de los dos".

---

## Plantilla, para la próxima vez

```markdown
**Última actualización:** DD/MM/AAAA · quién
**Traspasos que continúa:** archivo(s)

## 1. Dónde está parado el portal
Tabla de estado verificado — no "debería andar", comprobado.

## 2. Lo próximo, en orden de lo que más desbloquea
Numerado. Cada punto dice qué desbloquea, no solo qué es.

## 3. Decisiones pendientes
Lo que necesita criterio humano, no programación. Con las opciones sobre la mesa.

## 4. Deudas anotadas
Lo encontrado de paso que no se arregló, para no perderlo.
```

Dos reglas que hacen que esto funcione:

- **Estado verificado, no supuesto.** Si decís que una migración está aplicada,
  comprobalo contra la base antes de escribirlo. Media hora de la sesión del 07/09
  se fue en descubrir que tres cosas del traspaso anterior no coincidían con la
  realidad.
- **No dupliques el diff.** Si se entiende leyendo el código, no va acá.
