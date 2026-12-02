/**
 * Acta de compromisos: qué va en cada bloque y en qué orden.
 * El dibujo en Word (`actaDocx.js`) no se prueba acá: depende del navegador.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { armarActa, compromisosParaActa, diaMes, nombreCortoArea } from '../src/datos/actaCompromisos.js';

const AREA = 'Secretaría de Ambiente y Servicios Públicos';
const bd = {
  subsecretarias: [
    { id: 's1', area: AREA, nombre: 'Subsecretaría de Ambiente e Higiene Urbana', orden: 1 },
    { id: 'sX', area: 'Otra secretaría', nombre: 'No debe aparecer', orden: 0 },
  ],
  direcciones: [
    { id: 'd2', area: AREA, id_subsecretaria: null, nombre: 'Dirección de Servicios Urbanos', orden: 3 },
    { id: 'd1', area: AREA, id_subsecretaria: 's1', nombre: 'Dirección de Luminaria y Arbolado', orden: 2 },
  ],
  proyectos: [{ id_proyecto: 'p1', proyecto: 'Centros Comerciales' }],
};

const comp = (descripcion, extra = {}) => ({ descripcion, ...extra });

test('diaMes devuelve DD/MM', () => {
  assert.equal(diaMes('2026-12-02'), '02/12');
  assert.equal(diaMes(''), '');
});

test('título y secretaría', () => {
  const a = armarActa(bd, { area: AREA, fecha: '2026-12-02', compromisos: [] });
  assert.equal(a.titulo, 'COMPROMISOS 02/12');
  assert.equal(a.secretaria, 'SECRETARÍA DE AMBIENTE Y SERVICIOS PÚBLICOS');
  assert.deepEqual(a.bloques, []);
});

test('sin unidad va primero y sin título; el resto sigue el orden del organigrama', () => {
  const a = armarActa(bd, {
    area: AREA,
    fecha: '2026-12-02',
    compromisos: [
      comp('Cargado primero pero de Servicios', { id_direccion: 'd2' }),
      comp('De la subsecretaría', { id_subsecretaria: 's1' }),
      comp('De Luminaria', { id_direccion: 'd1', id_subsecretaria: 's1' }),
      comp('Sin unidad'),
    ],
  });
  assert.deepEqual(
    a.bloques.map((b) => b.unidad),
    [null, 'Subsecretaría de Ambiente e Higiene Urbana', 'Dirección de Luminaria y Arbolado', 'Dirección de Servicios Urbanos'],
  );
});

test('las líneas llevan sólo la acción, sin tema', () => {
  const a = armarActa(bd, {
    area: AREA,
    fecha: '2026-12-02',
    compromisos: [comp('Relevar luminarias', { id_proyecto: 'p1' }), comp('Algo suelto')],
  });
  assert.deepEqual(a.bloques[0].items, [{ accion: 'Relevar luminarias' }, { accion: 'Algo suelto' }]);
});

test('nombreCortoArea saca el prefijo «Secretaría de»', () => {
  assert.equal(nombreCortoArea(AREA), 'Ambiente y Servicios Públicos');
  assert.equal(nombreCortoArea('Trabajo y Producción'), 'Trabajo y Producción');
});

const bdPortal = {
  seguimientos: [
    { id: 'seg1', area: AREA, fecha: '2026-11-27', tipo: 'realizado' },
    { id: 'seg2', area: AREA, fecha: '2026-12-10', tipo: 'programado' },
    { id: 'seg3', area: 'Secretaría de Salud', fecha: '2026-11-27', tipo: 'realizado' },
    { id: 'seg4', area: AREA, fecha: '2026-11-27', tipo: 'realizado', activo: false },
  ],
  compromisos: [
    { id: 'c1', origen_tipo: 'seguimiento', id_origen: 'seg1', descripcion: 'Uno' },
    { id: 'c2', origen_tipo: 'seguimiento', id_origen: 'seg1', descripcion: 'Dado de baja', activo: false },
    { id: 'c3', origen_tipo: 'seguimiento', id_origen: 'seg3', descripcion: 'De otra secretaría' },
    { id: 'c4', origen_tipo: 'mesa', id_origen: 'seg1', descripcion: 'Es de una mesa, no del seguimiento' },
    { id: 'c5', origen_tipo: 'seguimiento', id_origen: 'seg4', descripcion: 'De un seguimiento dado de baja' },
  ],
};

test('compromisosParaActa: sólo los activos del seguimiento realizado de esa área y fecha', () => {
  const r = compromisosParaActa(bdPortal, { area: 'Ambiente y Servicios Públicos', fecha: '2026-11-27' });
  assert.equal(r.area, AREA);
  assert.deepEqual(r.compromisos.map((c) => c.id), ['c1']);
});

test('compromisosParaActa: la carpeta puede llamarse «Ambiente» y la secretaría «Ambiente y Servicios Públicos»', () => {
  const r = compromisosParaActa(bdPortal, { area: 'Ambiente', fecha: '2026-11-27' });
  assert.deepEqual(r.compromisos.map((c) => c.id), ['c1']);
});

test('compromisosParaActa: sin seguimiento de esa fecha, o de un seguimiento sólo agendado, no hay acta', () => {
  assert.deepEqual(compromisosParaActa(bdPortal, { area: AREA, fecha: '2026-12-10' }), { area: '', compromisos: [] });
  assert.deepEqual(compromisosParaActa(bdPortal, { area: AREA, fecha: '2026-01-01' }), { area: '', compromisos: [] });
  assert.deepEqual(compromisosParaActa(bdPortal, { area: '', fecha: '2026-11-27' }), { area: '', compromisos: [] });
});

test('ignora filas vacías y una unidad que ya no existe cae bajo la secretaría', () => {
  const a = armarActa(bd, {
    area: AREA,
    fecha: '2026-12-02',
    compromisos: [comp('   '), comp('Huérfano', { id_direccion: 'borrada' })],
  });
  assert.equal(a.bloques.length, 1);
  assert.equal(a.bloques[0].unidad, null);
  assert.equal(a.bloques[0].items[0].accion, 'Huérfano');
});
