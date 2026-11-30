/**
 * Calendario mensual de la pestaña Eventos, en «estilo oficina».
 *
 * Diseño aprobado por JP el 30/11/2026 sobre un boceto (vista de mes de
 * Outlook): grilla sobria con bloques planos y una barra fina del color de la
 * secretaría, y un panel a la derecha que lee la agenda del día elegido. Lo que
 * resuelve frente al calendario anterior:
 *
 * - El detalle (lugar, estado, requerimientos) ya no depende de pasar el puntero
 *   por encima: tocar un día lo abre en el panel, también en el celular.
 * - Un día con más eventos de los que entran no esconde nada: el «N más…» es
 *   parte del botón del día.
 * - Previsto y confirmado se distinguen por la forma de la barra (rayada /
 *   lisa, como «tentativo» en Outlook) y además quedan escritos en el panel, así
 *   el estado no depende solo del color.
 *
 * Por qué es un componente propio y no un cambio a `componentes/Calendario.jsx`:
 * aquel lo comparten Inicio y Seguimiento, que mezclan capas y no tienen el
 * panel del día. El pedido fue cambiar solo Eventos.
 *
 * Con ningún día elegido, el panel muestra los próximos eventos: es lo que
 * mostraba la columna derecha antes y lo primero que se mira al entrar.
 *
 * La lógica de la grilla vive en `grillaMes.js`, sin DOM, para poder probarla.
 */
import { ChevronLeft, ChevronRight, TriangleAlert, Check } from 'lucide-react';
import { nombreMes } from '../../utilidades/formato.js';
import { armarGrillaMes, eventosDelDia, rangoDe } from './grillaMes.js';

const DIAS_SEMANA = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const DIAS_LARGOS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MAX_POR_CELDA = 3;

const TEXTO_ESTADO = { previsto: 'Previsto', confirmado: 'Confirmado', realizado: 'Realizado', suspendido: 'Suspendido' };

function fechaLarga(iso) {
  const d = new Date(`${iso}T00:00:00Z`);
  const texto = `${DIAS_LARGOS[d.getUTCDay()]} ${d.getUTCDate()} de ${MESES[d.getUTCMonth()]}`;
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}
const fechaCorta = (iso) => `${Number(iso.slice(8, 10))}/${Number(iso.slice(5, 7))}`;

/**
 * La barra de color que identifica al área. Rayada si el evento está previsto:
 * todo por token (`borde` es una `var(--color-area-…)`), así sigue el tema.
 */
function fondoBarra(identidad, estado) {
  return estado === 'previsto'
    ? `repeating-linear-gradient(45deg, ${identidad.borde} 0 2px, var(--color-card) 2px 4px)`
    : identidad.borde;
}

function BarraArea({ identidad, estado, ancha = false }) {
  return (
    <span
      aria-hidden="true"
      className={`absolute inset-y-0 left-0 ${ancha || estado === 'previsto' ? 'w-1' : 'w-[3px]'}`}
      style={{ background: fondoBarra(identidad, estado) }}
    />
  );
}

/* ── Grilla ─────────────────────────────────────────────────────────── */

function BloqueEvento({ item, columna, identidad }) {
  const { evento, empieza, termina } = item;
  const estado = evento.estado || 'previsto';
  // Un evento de varios días se dibuja como una franja que cruza las celdas.
  // Se corta al cambiar de semana (lunes y domingo), como en cualquier agenda.
  const sigue = !empieza && columna !== 0;
  const continua = !termina && columna !== 6;
  return (
    <span
      className={`relative flex h-[21px] min-w-0 items-center gap-1.5 bg-paper pr-1.5 text-xs text-tinta
        ${sigue ? '-ml-1 pl-3' : 'pl-2'} ${continua ? '-mr-1' : ''} ${estado === 'suspendido' ? 'line-through opacity-70' : ''}`}
    >
      {!sigue && <BarraArea identidad={identidad} estado={estado} />}
      {sigue ? (
        <span className="truncate text-tenue">{evento.nombre} (cont.)</span>
      ) : (
        <>
          {evento.hora && <span className="tabular shrink-0 text-gris">{evento.hora}</span>}
          <span className="truncate">{evento.nombre}</span>
        </>
      )}
    </span>
  );
}

function Grilla({ semanas, hoy, diaElegido, alElegirDia, identidadDe }) {
  return (
    <div className="flex h-full min-w-0 flex-col">
      <div className="grid grid-cols-7 border-b border-borde-fuerte/60">
        {DIAS_SEMANA.map((dia) => (
          <div key={dia} className="truncate px-2 py-1.5 text-xs text-tenue">
            {dia}
          </div>
        ))}
      </div>
      {semanas.map((semana) => (
        <div key={semana[0].iso} className="grid flex-1 grid-cols-7">
          {semana.map((celda, columna) => {
            const visibles = celda.eventos.slice(0, MAX_POR_CELDA);
            const resto = celda.eventos.length - visibles.length;
            const elegida = celda.iso === diaElegido;
            const esHoy = celda.iso === hoy;
            const cantidad = celda.eventos.length;
            const clases = `flex min-h-28 min-w-0 flex-col gap-0.5 border-b border-r border-borde/70 p-1 pb-1.5 text-left
              ${columna === 6 ? 'border-r-0' : ''}`;

            if (celda.fuera) {
              return (
                <div key={celda.iso} className={`${clases} bg-paper/60`} aria-hidden="true">
                  <span className="tabular self-start px-1 text-[13px] leading-[18px] text-tenue/70">
                    {celda.numero === 1 ? `1 ${MESES[Number(celda.iso.slice(5, 7)) - 1].slice(0, 3)}` : celda.numero}
                  </span>
                </div>
              );
            }
            return (
              <button
                key={celda.iso}
                type="button"
                onClick={() => alElegirDia(elegida ? '' : celda.iso)}
                aria-pressed={elegida}
                aria-label={`${fechaLarga(celda.iso)}: ${cantidad ? `${cantidad} evento${cantidad === 1 ? '' : 's'}` : 'sin eventos'}`}
                className={`${clases} transition-colors ${
                  elegida ? 'bg-acento-suave shadow-[inset_0_0_0_1px_var(--color-acento)]' : 'bg-card hover:bg-paper/70'
                }`}
              >
                <span
                  className={`tabular self-start px-1 text-[13px] leading-[18px] ${
                    esHoy ? 'bg-acento font-semibold text-white' : celda.numero === 1 ? 'font-semibold text-tinta' : 'text-gris'
                  }`}
                >
                  {celda.numero === 1 ? `1 ${MESES[Number(celda.iso.slice(5, 7)) - 1].slice(0, 3)}` : celda.numero}
                </span>
                {visibles.map((item) => (
                  <BloqueEvento
                    key={item.evento.id}
                    item={item}
                    columna={columna}
                    identidad={identidadDe(item.evento)}
                  />
                ))}
                {resto > 0 && <span className="px-2 text-xs text-acento-fuerte">{resto} más…</span>}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/* ── Panel del día ──────────────────────────────────────────────────── */

function Requerimientos({ evento, detalle }) {
  const lista = detalle(evento.id);
  if (lista.length === 0) {
    return (
      <span className="inline-flex items-center gap-1 text-proximo-texto">
        <TriangleAlert size={13} aria-hidden="true" />
        Sin requerimientos cargados
      </span>
    );
  }
  const pendientes = evento.requerimientos?.pendientes ?? 0;
  return (
    <>
      {lista.map((r) => `${r.item}${Number(r.cantidad) > 1 ? ` (${r.cantidad})` : ''}`).join(', ')}
      <br />
      {pendientes > 0 ? (
        <span className="inline-flex items-center gap-1 text-proximo-texto">
          <TriangleAlert size={13} aria-hidden="true" />
          {pendientes} de {lista.length} sin confirmar
        </span>
      ) : (
        <span className="inline-flex items-center gap-1 text-enregla-texto">
          <Check size={13} aria-hidden="true" />
          Todo confirmado
        </span>
      )}
    </>
  );
}

function ItemAgenda({ evento, identidad, detalle, alAbrir, conFecha }) {
  const estado = evento.estado || 'previsto';
  const [inicio, fin] = rangoDe(evento);
  const rango = fin !== inicio ? `del ${fechaCorta(inicio)} al ${fechaCorta(fin)}` : '';
  return (
    <li className="relative grid grid-cols-[52px_minmax(0,1fr)] gap-2.5 border-b border-borde/70 px-4 py-3">
      <BarraArea identidad={identidad} estado={estado} ancha />
      <div className="pt-px">
        {conFecha && <p className="tabular text-xs font-semibold text-tinta">{fechaCorta(inicio)}</p>}
        <p className={`tabular text-[13px] ${evento.hora ? 'font-semibold text-tinta' : 'text-xs text-tenue'}`}>
          {evento.hora || 'Sin hora'}
        </p>
      </div>
      <div className="min-w-0">
        <h3 className={`text-sm font-semibold leading-snug text-tinta ${estado === 'suspendido' ? 'line-through' : ''}`}>
          {evento.nombre}
        </h3>
        <p className="mb-2 text-[12.5px] leading-snug text-gris">{evento.lugar || 'Lugar sin cargar'}</p>
        <dl className="grid grid-cols-[96px_minmax(0,1fr)] gap-x-2 gap-y-0.5 text-[12.5px]">
          <dt className="text-tenue">Organiza</dt>
          <dd className="text-tinta">{identidad.nombreArea}</dd>
          <dt className="text-tenue">Tipo</dt>
          <dd className="text-tinta">{evento.tipo || '—'}</dd>
          <dt className="text-tenue">Estado</dt>
          <dd className="text-tinta">
            {TEXTO_ESTADO[estado] ?? estado}
            {rango && ` · ${rango}`}
          </dd>
          <dt className="text-tenue">Requerimientos</dt>
          <dd className="text-tinta">
            <Requerimientos evento={evento} detalle={detalle} />
          </dd>
        </dl>
        <button type="button" onClick={() => alAbrir(evento.id)} className="mt-2 text-xs font-medium text-acento-fuerte hover:underline">
          Abrir en el checklist
        </button>
      </div>
    </li>
  );
}

function PanelDia({ diaElegido, eventos, proximos, identidadDe, detalle, alAbrir, alElegirDia }) {
  const delDia = diaElegido ? eventosDelDia(eventos, diaElegido) : [];
  const lista = diaElegido ? delDia : proximos;
  return (
    <aside className="flex min-w-0 flex-col" aria-live="polite">
      <header className="flex items-start justify-between gap-2 border-b border-borde-fuerte/60 px-4 pb-2.5 pt-3">
        <div>
          <h2 className="text-base font-semibold text-tinta">{diaElegido ? fechaLarga(diaElegido) : 'Próximos eventos'}</h2>
          <p className="text-[12.5px] text-tenue">
            {diaElegido
              ? delDia.length
                ? `${delDia.length} evento${delDia.length === 1 ? '' : 's'}`
                : 'Sin eventos'
              : 'Ordenados por cercanía · tocá un día para ver su agenda'}
          </p>
        </div>
        {diaElegido && (
          <button type="button" onClick={() => alElegirDia('')} className="shrink-0 text-xs font-medium text-acento-fuerte hover:underline">
            Ver próximos
          </button>
        )}
      </header>
      {lista.length === 0 ? (
        <p className="px-4 py-7 text-[13px] text-tenue">
          {diaElegido ? 'No hay eventos cargados para este día.' : 'Sin eventos próximos. Para sumar uno, usá «Cargar evento».'}
        </p>
      ) : (
        <ul className="xl:max-h-[700px] xl:overflow-y-auto">
          {lista.map((evento) => (
            <ItemAgenda
              key={evento.id}
              evento={evento}
              identidad={identidadDe(evento)}
              detalle={detalle}
              alAbrir={alAbrir}
              conFecha={!diaElegido}
            />
          ))}
        </ul>
      )}
    </aside>
  );
}

/* ── Componente ─────────────────────────────────────────────────────── */

/**
 * @param {object}   p
 * @param {number}   p.anio, p.mes        mes visible (0 = enero)
 * @param {Array}    p.eventos            los del mes, ya filtrados, con `requerimientos` resumidos
 * @param {Array}    p.proximos           para el panel cuando no hay día elegido
 * @param {Function} p.identidadDe        evento → `identidadArea()`
 * @param {Function} p.detalle            id de evento → sus requerimientos activos
 * @param {React.ReactNode} p.herramientas  lo que va a la derecha de la barra (filtro, PDF)
 */
export function CalendarioEventos({
  anio,
  mes,
  eventos,
  proximos,
  hoy,
  diaElegido,
  alElegirDia,
  alMover,
  alVolverAHoy,
  alAbrir,
  identidadDe,
  detalle,
  herramientas,
}) {
  const semanas = armarGrillaMes(anio, mes, eventos);
  // Si se cambió de mes, el día elegido puede haber quedado afuera: se ignora.
  const diaVigente = semanas.flat().some((c) => !c.fuera && c.iso === diaElegido) ? diaElegido : '';

  const areas = new Map();
  for (const evento of eventos) {
    const identidad = identidadDe(evento);
    areas.set(identidad.sigla, identidad);
  }

  return (
    <section className="border border-borde-fuerte/60 bg-card" aria-label="Calendario de eventos">
      <div className="no-imprimir flex flex-wrap items-center gap-1.5 border-b border-borde-fuerte/60 bg-paper/50 px-3 py-2">
        <button
          type="button"
          onClick={alVolverAHoy}
          className="h-8 border border-borde-fuerte/60 bg-card px-3 text-[13px] text-tinta hover:bg-paper"
        >
          Hoy
        </button>
        <button type="button" onClick={() => alMover(-1)} aria-label="Mes anterior" className="grid h-8 w-8 place-items-center text-gris hover:bg-paper">
          <ChevronLeft size={16} />
        </button>
        <button type="button" onClick={() => alMover(1)} aria-label="Mes siguiente" className="grid h-8 w-8 place-items-center text-gris hover:bg-paper">
          <ChevronRight size={16} />
        </button>
        <h2 className="ml-1 mr-3 text-lg font-semibold text-tinta">{nombreMes(anio, mes)}</h2>
        <span className="text-[12.5px] text-tenue">
          {eventos.length} evento{eventos.length === 1 ? '' : 's'} en el mes
        </span>
        <div className="ml-auto flex flex-wrap items-center gap-2">{herramientas}</div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_420px]">
        <div className="min-w-0 border-b border-borde-fuerte/60 xl:border-b-0 xl:border-r">
          <Grilla
            semanas={semanas}
            hoy={hoy}
            diaElegido={diaVigente}
            alElegirDia={alElegirDia}
            identidadDe={identidadDe}
          />
        </div>
        <PanelDia
          diaElegido={diaVigente}
          eventos={eventos}
          proximos={proximos}
          identidadDe={identidadDe}
          detalle={detalle}
          alAbrir={alAbrir}
          alElegirDia={alElegirDia}
        />
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-borde-fuerte/60 bg-paper/50 px-3 py-2 text-xs text-gris">
        {[...areas.values()]
          .sort((a, b) => a.sigla.localeCompare(b.sigla))
          .map((identidad) => (
            <span key={identidad.sigla} className="inline-flex items-center gap-1.5">
              <i aria-hidden="true" className="inline-block h-2.5 w-2.5" style={{ background: identidad.borde }} />
              {identidad.nombreArea}
            </span>
          ))}
        <span className="inline-flex items-center gap-1.5">
          <i aria-hidden="true" className="inline-block h-3.5 w-1 bg-gris" />
          Confirmado
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i
            aria-hidden="true"
            className="inline-block h-3.5 w-1"
            style={{ background: 'repeating-linear-gradient(45deg, var(--color-gris) 0 2px, var(--color-card) 2px 4px)' }}
          />
          Previsto
        </span>
      </div>
    </section>
  );
}
