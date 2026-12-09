/**
 * Bacheo: reclamos del My Maps y su cruce con la programación.
 *
 * El KML es sintético (el repo es público), pero tiene la forma exacta del que
 * exporta el My Maps del área: CDATA en la descripción, columnas con tilde y
 * «Reclamos en el mismo punto» como número decimal («3.0»).
 *
 * Estas pruebas fijan los bordes de la regla de metros.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  cruzarReclamos,
  distanciaATrabajo,
  leerKmlReclamos,
  reclamosPorTrabajo,
  resumenReclamos,
  unirReclamos,
} from '../src/datos/bacheo/reclamos.js';

const lugar = (nombre, lng, lat, datos) => `
      <Placemark>
        <name>${nombre}</name>
        <description><![CDATA[Categoría: Bacheo<br>Reclamo: algo]]></description>
        <styleUrl>#icon-1899-F57C00</styleUrl>
        <ExtendedData>
          ${Object.entries(datos)
            .map(([k, v]) => `<Data name="${k}"><value>${v}</value></Data>`)
            .join('\n          ')}
        </ExtendedData>
        <Point><coordinates>${lng},${lat},0</coordinates></Point>
      </Placemark>`;

const KML = `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>Prueba</name><Folder><name>Caseros y Ciudadela </name>
${lugar('Calle Uno y Calle Dos', -58.56, -34.6, {
  Categoría: 'Bacheo / calle en mal estado',
  Reclamo: 'Bache &amp; pozo',
  'N° de reporte': 'VP-1/1',
  Ubicación: 'Calle Uno y Calle Dos',
  Localidad: 'Caseros',
  Precisión: 'Esquina',
  'Reclamos en el mismo punto': '3.0',
})}
${lugar('Sin tabla', -58.55, -34.61, {})}
      <Placemark><name>Una línea</name><LineString><coordinates>-58.5,-34.6,0 -58.51,-34.6,0</coordinates></LineString></Placemark>
</Folder></Document></kml>`;

test('lee los puntos del My Maps con sus columnas y descarta lo que no es punto', () => {
  const r = leerKmlReclamos(KML);
  assert.equal(r.length, 2);
  assert.deepEqual(
    { ...r[0] },
    {
      id: 'reclamo-1',
      ubicacion: 'Calle Uno y Calle Dos',
      localidad: 'Caseros',
      reclamo: 'Bache & pozo',
      reporte: 'VP-1/1',
      precision: 'Esquina',
      nota: '',
      cantidad: 1,
      lat: -34.6,
      lng: -58.56,
    },
  );
  // Sin columnas: el nombre del punto hace de ubicación y cuenta como un reclamo.
  assert.equal(r[1].ubicacion, 'Sin tabla');
  assert.equal(r[1].cantidad, 1);
});

// A esta latitud, 0,0001° de longitud son unos 9,2 m y 0,0001° de latitud, 11 m.
const base = { lat: -34.6, lng: -58.56 };
const corrido = (metrosEste) => ({ ...base, lng: base.lng + metrosEste / (111320 * Math.cos((34.6 * Math.PI) / 180)) });
const esquina = { type: 'Point', coordinates: [base.lng, base.lat] };
const tramo = { type: 'LineString', coordinates: [[base.lng, base.lat - 0.001], [base.lng, base.lat + 0.001]] };
const cuadrante = {
  type: 'Polygon',
  coordinates: [[[-58.561, -34.601], [-58.559, -34.601], [-58.559, -34.599], [-58.561, -34.599], [-58.561, -34.601]]],
};

test('distancia en metros a esquina, tramo y cuadrante', () => {
  assert.equal(Math.round(distanciaATrabajo(corrido(20), esquina).metros), 20);
  assert.equal(Math.round(distanciaATrabajo(corrido(20), tramo).metros), 20);
  assert.equal(distanciaATrabajo(corrido(20), cuadrante).metros, 0);
  assert.equal(distanciaATrabajo(base, null), null);
});

test('los bordes de la regla: 50 m de la esquina, el tramo o el borde del cuadrante', () => {
  const estado = (punto, geometria) => cruzarReclamos([{ ...punto, cantidad: 1 }], [{ id: 't', tipo: 'caliente', geometria }])[0].estado;
  for (const geometria of [esquina, tramo]) {
    assert.equal(estado(corrido(49), geometria), 'con_trabajo');
    assert.equal(estado(corrido(51), geometria), 'sin_trabajo');
  }
  // El cuadrante llega a 0,001° (unos 92 m) al este del centro.
  assert.equal(estado(corrido(80), cuadrante), 'con_trabajo');
  assert.equal(estado(corrido(138), cuadrante), 'con_trabajo');
  assert.equal(estado(corrido(146), cuadrante), 'sin_trabajo');
});

test('un reclamo cuenta en cada trabajo que lo alcanza, del más cercano al más lejano', () => {
  const trabajos = [
    { id: 'lejos', tipo: 'hormigon', geometria: { type: 'Point', coordinates: [corrido(40).lng, base.lat] } },
    { id: 'area', tipo: 'frio', geometria: cuadrante },
    { id: 'sin-ubicar', tipo: 'caliente', geometria: null },
  ];
  const [r] = cruzarReclamos([{ ...base, cantidad: 3 }], trabajos);
  assert.equal(r.estado, 'con_trabajo');
  assert.deepEqual(
    r.trabajos.map((t) => [t.id, t.metros]),
    [['area', 0], ['lejos', 40]],
  );
  assert.deepEqual(resumenReclamos([r]), { total: 3, con_trabajo: 3, anterior: 0, sin_trabajo: 0 });
  const porTrabajo = reclamosPorTrabajo([r]);
  assert.deepEqual(porTrabajo.get('area'), { con_trabajo: 3 });
  assert.deepEqual(porTrabajo.get('lejos'), { con_trabajo: 3 });
});

test('renglones del My Maps en el mismo punto: un punto, y se cuentan los renglones', () => {
  const fila = lugar('Calle Tres', -58.55, -34.6, { 'Reclamos en el mismo punto': '2.0' });
  const r = leerKmlReclamos(`<kml>${fila}${fila}</kml>`);
  assert.equal(r.length, 1);
  assert.equal(r[0].cantidad, 2);
});

test('unir: lo repetido no se cuenta dos veces y lo que falta en el sheet se suma', () => {
  const sheet = [{ ...base, id: 's', cantidad: 2 }];
  const myMaps = [
    { ...corrido(20), id: 'a', cantidad: 1 },
    { ...corrido(-20), id: 'b', cantidad: 2 },
    { ...corrido(40), id: 'c', cantidad: 1 },
  ];
  const r = unirReclamos(sheet, myMaps);
  assert.deepEqual(
    r.map((x) => [x.id, x.fuente, x.cantidad]),
    [['s', 'sheet', 3], ['c', 'mymaps', 1]],
  );
  assert.deepEqual(unirReclamos([], myMaps).map((x) => x.id), ['a', 'b', 'c']);
  assert.equal(sheet[0].cantidad, 2);
  // Mismo lugar escrito igual, ubicado distinto por cada fuente: uno solo.
  const mismo = unirReclamos(
    [{ ...base, id: 's', ubicacion: 'Álzaga y Roca', cantidad: 1 }],
    [{ ...corrido(300), id: 'a', ubicacion: 'Roca y Alzaga', cantidad: 1 }],
  );
  assert.equal(mismo.length, 1);
});

test('un punto mal ubicado del My Maps se corrige, salvo que el área ya lo haya movido', () => {
  const punto = (lng, lat) => leerKmlReclamos(`<kml>${lugar('Ricchieri y San Ignacio', lng, lat, {})}</kml>`)[0];
  assert.equal(punto(-58.56412, -34.63904).lat, -34.624545);
  assert.equal(punto(-58.5391, -34.6246).lat, -34.6246);
});

test('todos los tipos de trabajo cuentan hasta 50 m', () => {
  const estado = (tipo, m) => cruzarReclamos([{ ...corrido(m), cantidad: 1 }], [{ id: 't', tipo, geometria: esquina }])[0].estado;
  for (const t of ['caliente', 'frio', 'hormigon', 'reconstruccion', 'sellado', 'pintura', 'viales', 'limpieza', 'mantenimiento']) {
    assert.equal(estado(t, 49), 'con_trabajo', t);
    assert.equal(estado(t, 51), 'sin_trabajo', t);
  }
});

test('«ya tuvo un trabajo»: antes del período, cerca y después del reclamo', () => {
  const estado = (fecha, t = {}, trabajos = []) => {
    const previo = { id: 'p', tipo: 'caliente', descripcion: 'X', fechas: ['2026-11-10'], geometria: cuadrante, ...t };
    return cruzarReclamos([{ ...base, cantidad: 1, fecha }], trabajos, { anteriores: [previo], desde: '2026-11-23' })[0].estado;
  };
  assert.equal(estado('2026-10-01'), 'anterior');
  assert.equal(estado('2026-11-15'), 'sin_trabajo', 'el reclamo es posterior al trabajo');
  assert.equal(estado(null), 'anterior', 'sin fecha');
  assert.equal(estado(null, { fechas: ['2026-03-10'] }), 'sin_trabajo', 'anterior a todos los reclamos');
  assert.equal(estado('2026-10-01', { fechas: ['2026-11-24'] }), 'sin_trabajo', 'no es anterior al período');
  assert.equal(estado('2026-10-01', { tipo: 'sellado' }), 'anterior');
  assert.equal(estado('2026-10-01', {}, [{ id: 't', tipo: 'frio', geometria: cuadrante }]), 'con_trabajo', 'manda el del período');
});

test('todo el barrio Altos de Podestá solo atiende a los reclamos de adentro, sin margen', async () => {
  const { ALTOS_DE_PODESTA } = await import('../src/datos/bacheo/barrios.js');
  const anillo = ALTOS_DE_PODESTA.geometria.coordinates[0];
  const [x0, y0] = anillo[0];
  const afuera = { ...base, lng: x0 - 0.0002, lat: y0 + 0.0002 }; // a unos 25 m del borde
  const [r] = cruzarReclamos([{ ...afuera, cantidad: 1 }], [{ id: 'b', tipo: 'caliente', geometria: ALTOS_DE_PODESTA.geometria }]);
  assert.equal(r.estado, 'sin_trabajo');
});

test('un área de Altos de Podestá dibujada a mano se cruza con el contorno oficial', async () => {
  const { ALTOS_DE_PODESTA } = await import('../src/datos/bacheo/barrios.js');
  const [x0, y0] = ALTOS_DE_PODESTA.geometria.coordinates[0][0];
  const aMano = { type: 'Polygon', coordinates: [[[x0 - 0.01, y0 + 0.01], [x0 + 0.01, y0 + 0.01], [x0 + 0.01, y0 - 0.01], [x0 - 0.01, y0 - 0.01], [x0 - 0.01, y0 + 0.01]]] };
  const afuera = { ...base, lng: x0 - 0.0002, lat: y0 + 0.0002, cantidad: 1 };
  const estado = (t) => cruzarReclamos([afuera], [t])[0].estado;
  assert.equal(estado({ id: 'a', tipo: 'caliente', descripcion: 'Altos de Podestá', geometria: aMano }), 'sin_trabajo');
  assert.equal(estado({ id: 'b', tipo: 'caliente', descripcion: 'Otro barrio', geometria: aMano }), 'con_trabajo');
});
