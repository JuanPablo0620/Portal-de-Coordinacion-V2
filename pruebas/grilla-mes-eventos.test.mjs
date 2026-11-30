/**
 * Grilla del calendario de Eventos: semanas de lunes a domingo, eventos de
 * varios días repartidos y orden dentro de la celda.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { armarGrillaMes, eventosDelDia, rangoDe } from '../src/modulos/eventos/grillaMes.js';

const ev = (datos) => ({ nombre: 'Evento', hora: '', fecha_hasta: '', ...datos });

test('diciembre 2026: cinco semanas que arrancan el lunes 30/11', () => {
  const semanas = armarGrillaMes(2026, 11, []);
  assert.equal(semanas.length, 5);
  assert.ok(semanas.every((s) => s.length === 7));
  assert.deepEqual(semanas[0][0], { iso: '2026-11-30', numero: 30, fuera: true, finDeSemana: false, eventos: [] });
  assert.equal(semanas[0][1].iso, '2026-12-01');
  assert.equal(semanas[0][5].finDeSemana, true);
  assert.equal(semanas[4][4].iso, '2027-01-01');
  assert.equal(semanas[4][4].fuera, true);
});

test('un evento de dos días aparece en los dos y marca dónde empieza y termina', () => {
  const birra = ev({ nombre: 'Fiesta de la Birra', fecha: '2026-12-05', fecha_hasta: '2026-12-06' });
  const semanas = armarGrillaMes(2026, 11, [birra]);
  const sab = semanas[0][5];
  const dom = semanas[0][6];
  assert.equal(sab.eventos[0].empieza, true);
  assert.equal(sab.eventos[0].termina, false);
  assert.equal(dom.eventos[0].empieza, false);
  assert.equal(dom.eventos[0].termina, true);
});

test('un evento que empezó el mes anterior se ve desde el día 1, no se pierde', () => {
  const ev1 = ev({ fecha: '2026-11-29', fecha_hasta: '2026-12-02' });
  const semanas = armarGrillaMes(2026, 11, [ev1]);
  assert.equal(semanas[0][0].eventos.length, 0, 'el 30/11 está fuera del mes');
  assert.equal(semanas[0][1].eventos[0].empieza, false);
  assert.equal(semanas[0][2].eventos[0].termina, true);
});

test('en la celda van primero los de varios días y después por hora; sin hora al final', () => {
  const eventos = [
    ev({ nombre: 'Feria', fecha: '2026-12-12' }),
    ev({ nombre: 'Martín Coronado', fecha: '2026-12-12', hora: '18:00' }),
    ev({ nombre: 'Loma Hermosa', fecha: '2026-12-12', hora: '17:00' }),
    ev({ nombre: 'Viví Podestá', fecha: '2026-12-12', fecha_hasta: '2026-12-13', hora: '10:30' }),
  ];
  const sabado = armarGrillaMes(2026, 11, eventos)[1][5];
  assert.deepEqual(sabado.eventos.map((x) => x.evento.nombre), ['Viví Podestá', 'Loma Hermosa', 'Martín Coronado', 'Feria']);
  assert.deepEqual(eventosDelDia(eventos, '2026-12-12').map((e) => e.nombre), ['Viví Podestá', 'Loma Hermosa', 'Martín Coronado', 'Feria']);
  assert.deepEqual(eventosDelDia(eventos, '2026-12-13').map((e) => e.nombre), ['Viví Podestá']);
});

test('un fecha_hasta vacío o anterior al inicio cuenta como un solo día', () => {
  assert.deepEqual(rangoDe(ev({ fecha: '2026-12-12' })), ['2026-12-12', '2026-12-12']);
  assert.deepEqual(rangoDe(ev({ fecha: '2026-12-12', fecha_hasta: '2026-12-10' })), ['2026-12-12', '2026-12-12']);
});
