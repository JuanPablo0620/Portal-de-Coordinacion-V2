/**
 * Acta de compromisos: qué va en cada bloque y en qué orden.
 * El dibujo en Word (`actaDocx.js`) no se prueba acá: depende del navegador.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { armarActa, armarMail, diaMes, nombreCortoArea } from '../src/datos/actaCompromisos.js';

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

test('el mail numera los compromisos de corrido y nombra cada unidad', () => {
  const a = armarActa(bd, {
    area: AREA,
    fecha: '2026-12-02',
    compromisos: [
      comp('Uno', { id_direccion: 'd2' }),
      comp('Dos', { id_direccion: 'd1' }),
      comp('Tres', { id_direccion: 'd1' }),
    ],
  });
  const m = armarMail(a, { area: AREA, fecha: '2026-12-02' });
  assert.equal(m.asunto, 'Compromisos del seguimiento de Ambiente y Servicios Públicos - 02/12');
  assert.match(m.cuerpo, /DIRECCIÓN DE LUMINARIA Y ARBOLADO\n1\. Dos\n2\. Tres/);
  assert.match(m.cuerpo, /DIRECCIÓN DE SERVICIOS URBANOS\n3\. Uno/);
  assert.equal(nombreCortoArea(AREA), 'Ambiente y Servicios Públicos');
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
