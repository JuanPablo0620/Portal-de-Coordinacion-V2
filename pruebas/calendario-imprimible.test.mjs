/**
 * Calendario de eventos para PDF: que reparta los eventos de varios días, que
 * la grilla arranque el lunes correcto y que el texto cargado se escape.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { armarHtmlCalendario, textoHora, textoRango } from '../src/modulos/eventos/calendarioImprimible.js';

const identidad = { sigla: 'TYP', nombreArea: 'Trabajo y Producción', fondo: 'var(--a)', color: 'var(--b)', borde: 'var(--c)' };
const ev = (datos) => ({ estado: 'previsto', lugar: '', hora: '', fecha_hasta: '', identidad, ...datos });

test('formatea hora y rango como en el calendario aprobado', () => {
  assert.equal(textoHora('18:00'), '18 h');
  assert.equal(textoHora('10:30'), '10.30 h');
  assert.equal(textoHora(''), '');
  assert.equal(textoRango('2026-12-05', '2026-12-06'), '5 y 6/12');
  assert.equal(textoRango('2026-12-05', '2026-12-07'), '5 al 7/12');
  assert.equal(textoRango('2026-11-28', '2026-12-02'), '28/11 al 2/12');
});

test('diciembre 2026 arranca el martes y marca los feriados inamovibles', () => {
  const html = armarHtmlCalendario({ anio: 2026, mes: 11, eventos: [], hoy: '2026-11-30' });
  // 7 encabezados + 5 semanas de 7 celdas; la primera celda es el lunes 30/11.
  assert.equal((html.match(/class="day/g) ?? []).length, 35);
  assert.match(html, /<div class="day out"><div class="n">30<\/div>/);
  assert.match(html, /<div class="n">8<em>Feriado<\/em>/);
  assert.match(html, /<div class="n">25<em>Navidad<\/em>/);
  assert.match(html, /Corte al 30\/11\/2026/);
});

test('reparte un evento de dos días y cuenta por estado', () => {
  const html = armarHtmlCalendario({
    anio: 2026,
    mes: 11,
    hoy: '2026-11-30',
    eventos: [
      ev({ nombre: 'Fiesta', fecha: '2026-12-05', fecha_hasta: '2026-12-06', estado: 'confirmado', hora: '12:00' }),
      ev({ nombre: 'Feria', fecha: '2026-12-12' }),
    ],
  });
  assert.match(html, /Fiesta \(5 y 6\/12\)/);
  assert.equal((html.match(/class="ev cont"/g) ?? []).length, 1);
  assert.match(html, /<b>2<\/b><small>Eventos/);
  assert.match(html, /<b>1<\/b><small>Confirmados/);
  assert.match(html, /<b>1<\/b><small>Previstos/);
});

test('escapa el texto libre que viene de la base', () => {
  const html = armarHtmlCalendario({
    anio: 2026,
    mes: 11,
    hoy: '2026-11-30',
    eventos: [ev({ nombre: '<script>x</script>', fecha: '2026-12-01', lugar: 'A & B' })],
  });
  assert.doesNotMatch(html, /<script>x/);
  assert.match(html, /&lt;script&gt;x/);
  assert.match(html, /A &amp; B/);
});
