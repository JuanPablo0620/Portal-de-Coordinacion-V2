/**
 * Seguridad: lectura de la Mesa Operativa y series semanales del mapa.
 *
 * El texto de la mesa es sintético (el repo es público y los datos de seguridad
 * viven solo en Supabase), pero tiene la forma exacta de lo que devuelve pdf.js
 * de la página de eventos: el rótulo «9 al 15 16 al 22», localidades en tipo
 * oración desde la mesa del 22-9 y comisarías con «°». El lector real se validó
 * contra las 29 mesas del 9-6 al 25-11 sin diferencias con los CSV del mapa.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  alturaDeCuadra,
  fechaMesa,
  interpretarMesa,
  leerOperatividad,
  semanasDeMesa,
  textoCuadra,
} from '../src/datos/seguridad/mesa.js';
import {
  armarSeries,
  claveLocalidad,
  filasDeSemana,
  nivelSecuencial,
  nivelVariacion,
  semanaAnterior,
  semanasFaltantes,
  totalSemana,
  variacion,
} from '../src/datos/seguridad/series.js';

const PAGINA_EVENTOS = [
  'BITÁCORA DE EVENTOS',
  'LOCALIDAD EVENTOS 9 al 15 16 al 22',
  'Caseros 5 7 Once de Septiembre 3 1 Ciudad Jardin 2 2',
  'TOTAL 10 10',
  'COMISARÍA EVENTOS 9 al 15 16 al 22',
  '1° 6 4 2° 4 6',
  'TOTAL 10 10',
].join(' ');
const PAGINA_OPERATIVIDAD = 'OPERATIVIDAD POLICIAL 12 APREHENDIDOS 3 AUTOS RECUPERADOS 2 MOTOS RECUPERADOS 1 ARMAS SECUESTRADAS';

test('mesa: la fecha sale del nombre del archivo', () => {
  assert.equal(fechaMesa('Mesa Operativa 25-11-2026.pdf'), '2026-11-25');
  assert.equal(fechaMesa('Mesa Operativa 8-9-2026.pdf'), '2026-09-08');
  assert.equal(fechaMesa('mesa.pdf'), null);
});

test('mesa: las dos semanas se deducen del último día del rótulo', () => {
  assert.deepEqual(semanasDeMesa('2026-11-25', 22), [
    { lunes: '2026-11-09', domingo: '2026-11-15', rol: 'comparacion' },
    { lunes: '2026-11-16', domingo: '2026-11-22', rol: 'principal' },
  ]);
  // Rótulo que cruza de mes: «24 al 30 31 al 6» en una mesa del 9-9.
  assert.equal(semanasDeMesa('2026-09-09', 6)[1].lunes, '2026-08-31');
});

test('mesa: interpreta eventos, operatividad y control de totales', () => {
  const r = interpretarMesa('Mesa Operativa 25-11-2026.pdf', ['portada', PAGINA_EVENTOS, PAGINA_OPERATIVIDAD]);
  assert.equal(r.pagina, 2);
  assert.deepEqual(r.avisos, []);
  const [comparacion, principal] = r.semanas;
  assert.equal(principal.lunes, '2026-11-16');
  assert.equal(comparacion.operatividad, null);
  assert.deepEqual(principal.operatividad, {
    aprehendidos: 12,
    autos_recuperados: 3,
    motos_recuperadas: 2,
    armas_secuestradas: 1,
  });
  const caseros = (s) => s.eventos.find((e) => e.tipo === 'localidad' && e.clave === 'Caseros').eventos;
  assert.equal(caseros(comparacion), 5);
  assert.equal(caseros(principal), 7);
  assert.deepEqual(
    principal.eventos.filter((e) => e.tipo === 'comisaria').map((e) => [e.clave, e.eventos]),
    [['1', 4], ['2', 6]],
  );
});

test('mesa: acepta localidades en mayúsculas (formato hasta el 15-9)', () => {
  const r = interpretarMesa('Mesa Operativa 25-11-2026.pdf', [PAGINA_EVENTOS.replace('Caseros', 'CASEROS')]);
  assert.ok(r.semanas[1].eventos.some((e) => e.clave === 'Caseros'));
});

test('mesa: si la fuente no cierra avisa, pero publica las filas', () => {
  const r = interpretarMesa('Mesa Operativa 25-11-2026.pdf', [PAGINA_EVENTOS.replace('1° 6 4', '1° 6 5')]);
  assert.equal(r.avisos.length, 1);
  assert.match(r.avisos[0], /comisarías suman 11/);
});

test('mesa: sin fecha, sin página o sin filas es error, nunca ceros', () => {
  assert.ok(interpretarMesa('mesa.pdf', [PAGINA_EVENTOS]).error);
  assert.ok(interpretarMesa('Mesa 25-11-2026.pdf', ['otra cosa']).error);
  const sinFilas = PAGINA_EVENTOS.replace('Caseros 5 7 Once de Septiembre 3 1 Ciudad Jardin 2 2', '');
  assert.ok(interpretarMesa('Mesa 25-11-2026.pdf', [sinFilas]).error);
  assert.equal(leerOperatividad(['nada']), null);
});

test('casos: la altura exacta se redondea a la cuadra', () => {
  assert.equal(alturaDeCuadra('2149'), 2100);
  assert.equal(alturaDeCuadra(''), null);
  assert.equal(textoCuadra({ calle: 'Suipacha', altura: '2149' }), 'Suipacha al 2100');
  assert.equal(textoCuadra({ calle: 'Suipacha', altura: '2149', cruce: 'Lisandro de la Torre' }), 'Suipacha y Lisandro de la Torre');
  assert.equal(textoCuadra({ calle: '' }), '');
});

const SEMANAS = ['2026-09-28', '2026-10-19', '2026-10-26'].map((lunes) => ({ lunes, domingo: lunes }));
const EVENTOS = [
  { lunes: '2026-09-28', tipo: 'localidad', clave: 'Caseros', eventos: 4 },
  { lunes: '2026-10-19', tipo: 'localidad', clave: 'Caseros', eventos: 10 },
  { lunes: '2026-10-26', tipo: 'localidad', clave: 'Caseros', eventos: 13 },
  { lunes: '2026-10-19', tipo: 'localidad', clave: 'Once de Septiembre', eventos: 5 },
  { lunes: '2026-10-26', tipo: 'localidad', clave: 'Once de Septiembre', eventos: 5 },
  { lunes: '2026-10-26', tipo: 'comisaria', clave: '3', eventos: 18 },
];

test('series: las localidades abreviadas de la mesa van con el nombre de la capa', () => {
  assert.equal(claveLocalidad('Once de Septiembre'), '11 de septiembre');
  assert.equal(claveLocalidad('Ciudad Jardín'), 'ciudad jardin lomas del palomar');
  assert.equal(claveLocalidad('CASEROS'), 'caseros');
});

test('series: la variación es solo contra la semana inmediata anterior', () => {
  const s = armarSeries(SEMANAS, EVENTOS);
  assert.equal(semanaAnterior(s, '2026-10-26'), '2026-10-19');
  assert.equal(semanaAnterior(s, '2026-10-19'), null); // faltan dos mesas en el medio
  assert.deepEqual(semanasFaltantes(s), [{ desde: '2026-10-05', hasta: '2026-10-12' }]);

  const filas = filasDeSemana(s, 'localidad', '2026-10-26');
  assert.deepEqual(
    filas.map((f) => [f.nombre, f.eventos, f.anterior, f.variacion]),
    [
      ['Caseros', 13, 10, 30],
      ['Once de Septiembre', 5, 5, 0],
    ],
  );
  assert.equal(filasDeSemana(s, 'localidad', '2026-10-19')[0].variacion, null);
  assert.equal(filasDeSemana(s, 'comisaria', '2026-10-26')[0].nombre, 'Comisaría 3°');
  assert.equal(totalSemana(s, '2026-10-26'), 18);
  assert.equal(totalSemana(s, '2026-11-02'), null);
});

test('series: niveles de color', () => {
  assert.equal(variacion(0, 0), 0);
  assert.equal(variacion(0, 3), null);
  assert.deepEqual([-30, -10, -9, 9, 10, 30].map(nivelVariacion), [-2, -1, 0, 0, 1, 2]);
  assert.deepEqual([0, 3, 10, 20].map((v) => nivelSecuencial(v, 20)), [0, 0, 2, 4]);
  assert.equal(nivelSecuencial(5, 0), null);
});

import {
  SIN_CARATULA,
  TODAS,
  caratulasDe,
  contarPorModalidad,
  filtrarPuntos,
  margenMetros,
  unirCasosYPuntos,
} from '../src/datos/seguridad/puntos.js';

const PUNTOS = [
  { modalidad: 'Robo', caratulas: ['Automotor'], m_por_pixel: 7.9 },
  { modalidad: 'Hurto', caratulas: ['Automotor', 'Vía pública'], m_por_pixel: 15.7 },
  { modalidad: 'Tentativa', caratulas: [], m_por_pixel: 3.9 },
  { modalidad: 'Robo', caratulas: [], m_por_pixel: null },
];

test('puntos: carátulas presentes, con «sin carátula» al final si hay puntos de zona', () => {
  assert.deepEqual(caratulasDe(PUNTOS), ['Automotor', 'Vía pública', SIN_CARATULA]);
  assert.deepEqual(caratulasDe(PUNTOS.slice(0, 2)), ['Automotor', 'Vía pública']);
});

test('puntos: el filtro combina modalidad y carátula', () => {
  const todas = new Set(['Robo', 'Hurto', 'Tentativa']);
  assert.equal(filtrarPuntos(PUNTOS, { modalidades: todas, caratula: TODAS }).length, 4);
  assert.equal(filtrarPuntos(PUNTOS, { modalidades: new Set(['Robo']), caratula: TODAS }).length, 2);
  assert.equal(filtrarPuntos(PUNTOS, { modalidades: todas, caratula: 'Automotor' }).length, 2);
  assert.equal(filtrarPuntos(PUNTOS, { modalidades: new Set(['Hurto']), caratula: 'Vía pública' }).length, 1);
  assert.equal(filtrarPuntos(PUNTOS, { modalidades: todas, caratula: SIN_CARATULA }).length, 2);
  assert.equal(filtrarPuntos(PUNTOS, { modalidades: new Set(), caratula: TODAS }).length, 0);
});

test('puntos: conteo por modalidad y margen según la escala del mapa', () => {
  assert.deepEqual(contarPorModalidad(PUNTOS), { Robo: 2, Hurto: 1, Tentativa: 1 });
  assert.deepEqual(PUNTOS.map(margenMetros), [30, 50, 30, 30]);
});

test('puntos: los casos entran como robos y reemplazan al estimado del mismo hecho', () => {
  const casos = [
    { id: 1, lat: -34.58, lng: -58.59, categoria: 'Robo en finca', cuadra: 'Calle al 100' },
    { id: 2, lat: -34.6, lng: -58.55, categoria: 'Herido en ocasión de delito', cuadra: 'Calle al 200' },
    { id: 3, lat: null, lng: null, categoria: 'Robo automotor', cuadra: 'Sin ubicar' },
  ];
  const estimados = [
    { modalidad: 'Robo', lat: -34.5803, lng: -58.59, caratulas: ['Vía pública'] }, // ~33 m del caso 1
    { modalidad: 'Hurto', lat: -34.5803, lng: -58.59, caratulas: [] }, // cerca, pero otro tipo
    { modalidad: 'Robo', lat: -34.59, lng: -58.59, caratulas: [] }, // ~1,1 km: otro hecho
  ];
  const unidos = unirCasosYPuntos(estimados, casos);
  assert.equal(unidos.length, 4); // 2 casos ubicados + 2 estimados que no son el mismo hecho
  const finca = unidos.find((p) => p.id === 'caso:1');
  assert.equal(finca.modalidad, 'Robo');
  assert.deepEqual(finca.caratulas, ['Finca', 'Vía pública']);
  assert.deepEqual(unidos.find((p) => p.id === 'caso:2').caratulas, ['Herido en ocasión de delito']);
  assert.equal(unidos.filter((p) => p.origen !== 'caso').length, 2);
});
