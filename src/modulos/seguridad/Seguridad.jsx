/**
 * Módulo de Seguridad: las Mesas Operativas de la Secretaría de Seguridad,
 * semana a semana, en el mapa.
 *
 * Sale de la maqueta de Tomás (mapa-seguridad/, aprobada el 04/11/2026): mapa
 * coloreado por localidad o por comisaría, eventos o variación contra la
 * semana anterior, operatividad policial y los casos con dirección a nivel de
 * cuadra. Usa SOLO lo que trae cada presentación: no hay otra fuente.
 *
 * Lo ve cualquiera con perfil; carga Coordinación (botón «Cargar mesa»).
 *
 * Quedó afuera de esta versión la idea 8 de la maqueta (puntos estimados a
 * partir de las imágenes de los mapas del informe): necesita procesar imágenes
 * y hoy solo existe como script de Python (`mapa-seguridad/puntos_aprox/`).
 */
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Car, Crosshair, ShieldAlert, Upload, UserCheck } from 'lucide-react';
import { EncabezadoPagina, Pagina } from '../../componentes/Layout.jsx';
import { Aviso, Boton, BotonAlternable, Conmutador, Metrica, Vacio } from '../../componentes/Basicos.jsx';
import { GraficoLineas } from '../../componentes/Graficos.jsx';
import { MapaLeaflet, TRAZO_PIN } from '../../componentes/MapaLeaflet.jsx';
import { puedeEscribir, useRol } from '../../estado/sesion.js';
import { casosDeSemana, leerSeries, seguridadDisponible } from '../../datos/supabaseSeguridad.js';
import {
  armarSeries,
  filasDeSemana,
  rotuloSemana,
  semanaAnterior,
  semanasFaltantes,
  serieDeZona,
  totalSemana,
  variacion,
} from '../../datos/seguridad/series.js';
import { formasDelPartido, useLimitePartido } from '../bacheo/formas.js';
import { PREFIJO_ZONA, formasDeCasos, formasDeSedes, formasDeZonas, useCapasSeguridad } from './formas.js';
import { CargaMesa } from './CargaMesa.jsx';

const DIA_MES = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const textoVariacion = (p) => (p == null ? 'sin semana anterior' : `${p > 0 ? '+' : ''}${p}% vs. semana anterior`);

export default function Seguridad() {
  const puedeCargar = puedeEscribir(useRol());
  const [parametros, setParametros] = useSearchParams();
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [por, setPor] = useState('localidad');
  const [medida, setMedida] = useState('eventos');
  const [zona, setZona] = useState(null);
  const [casos, setCasos] = useState([]);
  const [errorCasos, setErrorCasos] = useState(null);
  const [verCasos, setVerCasos] = useState(true);
  const [verSedes, setVerSedes] = useState(true);

  const leer = async (preferida) => {
    if (!seguridadDisponible()) {
      setDatos({ semanas: [], eventos: [] });
      return;
    }
    try {
      setDatos(await leerSeries());
      setError(null);
      if (preferida) setParametros({ semana: preferida }, { replace: true });
    } catch (e) {
      setDatos({ semanas: [], eventos: [] });
      setError(e);
    }
  };
  useEffect(() => {
    leer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const series = useMemo(() => armarSeries(datos?.semanas, datos?.eventos), [datos]);
  const ultima = series.semanas.at(-1)?.lunes ?? null;
  const pedida = parametros.get('semana');
  const lunes = series.semanas.some((s) => s.lunes === pedida) ? pedida : ultima;
  const semana = series.semanas.find((s) => s.lunes === lunes) ?? null;
  const previo = lunes ? semanaAnterior(series, lunes) : null;
  const elegirSemana = (l) => setParametros({ semana: l }, { replace: true });

  useEffect(() => {
    setZona(null);
    setCasos([]);
    setErrorCasos(null);
    if (!lunes) return undefined;
    let vivo = true;
    casosDeSemana(lunes)
      .then((c) => vivo && setCasos(c))
      .catch((e) => vivo && setErrorCasos(e));
    return () => {
      vivo = false;
    };
  }, [lunes]);

  const filas = useMemo(() => (lunes ? filasDeSemana(series, por, lunes) : []), [series, por, lunes]);
  const capas = useCapasSeguridad();
  const limite = useLimitePartido();
  const formas = useMemo(
    () => [
      ...formasDelPartido(limite),
      ...formasDeZonas(capas[por], filas, medida),
      ...(verSedes ? formasDeSedes(capas.sedes) : []),
      ...(verCasos ? formasDeCasos(casos) : []),
    ],
    [limite, capas, por, filas, medida, verSedes, verCasos, casos],
  );

  if (cargando) {
    return (
      <CargaMesa
        series={series}
        alCancelar={() => setCargando(false)}
        alPublicar={async (l) => {
          setCargando(false);
          await leer(l);
        }}
      />
    );
  }

  const total = lunes ? totalSemana(series, lunes) : null;
  const totalPrevio = previo ? totalSemana(series, previo) : null;
  const oper = semana?.operatividad ?? null;
  const huecos = semanasFaltantes(series);
  const zonaElegida = zona ? filas.find((f) => f.clave === zona) : null;
  const alSeleccionar = (id) => {
    if (id?.startsWith(PREFIJO_ZONA)) {
      const clave = id.slice(PREFIJO_ZONA.length);
      setZona(clave === zona ? null : clave);
    }
  };
  const seleccionada = zona ? `${PREFIJO_ZONA}${zona}` : null;

  return (
    <>
      <EncabezadoPagina
        titulo="Seguridad"
        descripcion="Mesas Operativas de la Secretaría de Seguridad, semana a semana: eventos por localidad y comisaría, operatividad y casos a nivel de cuadra."
        acciones={
          <div className="flex flex-wrap items-center gap-2">
            {series.semanas.length > 0 && (
              <SelectorSemana semanas={series.semanas} huecos={huecos} valor={lunes} alCambiar={elegirSemana} />
            )}
            {puedeCargar && seguridadDisponible() && (
              <Boton variante="primario" icono={Upload} onClick={() => setCargando(true)}>
                Cargar mesa
              </Boton>
            )}
          </div>
        }
      />
      <Pagina className="flex flex-col gap-4">
        {error && (
          <Aviso tono="error" titulo="No se pudieron leer las Mesas Operativas">
            {String(error.message ?? error)}
          </Aviso>
        )}
        {datos === null && <p className="text-sm text-tenue">Cargando las semanas…</p>}
        {datos && series.semanas.length === 0 && !error && (
          <Vacio
            icono={ShieldAlert}
            titulo="Todavía no hay ninguna Mesa Operativa publicada"
            descripcion={
              puedeCargar
                ? 'Subí el PDF de la Mesa Operativa con «Cargar mesa».'
                : 'Cuando Coordinación cargue las Mesas Operativas, aparecen acá.'
            }
          />
        )}

        {semana && (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Metrica
                etiqueta="Eventos de la semana"
                valor={total ?? '—'}
                icono={ShieldAlert}
                detalle={textoVariacion(variacion(totalPrevio, total))}
              />
              <Metrica
                etiqueta="Aprehendidos"
                valor={oper?.aprehendidos ?? '—'}
                icono={UserCheck}
                detalle={oper ? '' : 'la mesa no lo trae para esta semana'}
              />
              <Metrica
                etiqueta="Vehículos recuperados"
                valor={oper ? (oper.autos_recuperados ?? 0) + (oper.motos_recuperadas ?? 0) : '—'}
                icono={Car}
                detalle={oper ? `${oper.autos_recuperados ?? 's/d'} autos y ${oper.motos_recuperadas ?? 's/d'} motos` : ''}
              />
              <Metrica etiqueta="Armas secuestradas" valor={oper?.armas_secuestradas ?? '—'} icono={Crosshair} />
            </div>

            {(semana.avisos ?? []).length > 0 && (
              <Aviso tono="info" titulo="La fuente no cierra">
                {semana.avisos.join(' ')} Se usan las filas de la tabla, como en el informe trimestral.
              </Aviso>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <Conmutador
                etiqueta="Colorear por"
                valor={por}
                alCambiar={(v) => {
                  setPor(v);
                  setZona(null);
                }}
                opciones={[
                  { valor: 'localidad', titulo: 'Localidad' },
                  { valor: 'comisaria', titulo: 'Comisaría' },
                ]}
              />
              <Conmutador
                etiqueta="Qué mostrar"
                valor={medida}
                alCambiar={setMedida}
                opciones={[
                  { valor: 'eventos', titulo: 'Eventos' },
                  { valor: 'variacion', titulo: 'Variación' },
                ]}
              />
              <BotonAlternable className="inline-flex items-center gap-1.5" activo={verCasos} onClick={() => setVerCasos(!verCasos)}>
                <MuestraPin />
                Casos ({casos.length})
              </BotonAlternable>
              <BotonAlternable activo={verSedes} onClick={() => setVerSedes(!verSedes)}>
                Sedes de comisaría
              </BotonAlternable>
              <Leyenda medida={medida} maximo={Math.max(0, ...filas.map((f) => f.eventos))} />
            </div>
            {medida === 'variacion' && !previo && (
              <p className="text-xs text-gris">
                No hay mesa de la semana anterior: la variación no se puede calcular y el mapa queda sin color.
              </p>
            )}

            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
              <div className="flex flex-col gap-2">
                <MapaLeaflet
                  formas={formas}
                  seleccionada={seleccionada}
                  alSeleccionar={alSeleccionar}
                  alto={560}
                  etiqueta="Mapa de las Mesas Operativas de Seguridad"
                />
                <p className="text-xs text-tenue">
                  Fuente: {semana.mesa}
                  {semana.rol === 'comparacion' ? ' (semana de comparación de esa mesa)' : ''}. Eventos consumados y
                  tentados (bitácora + actas). Los casos se muestran a nivel de cuadra.
                </p>
              </div>

              <section aria-label="Detalle de la semana" className="flex flex-col gap-3">
                {zonaElegida && (
                  <div className="tarjeta flex flex-col gap-2 p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h2 className="text-sm font-semibold text-tinta">{zonaElegida.nombre}</h2>
                        <p className="text-xs text-gris">
                          {zonaElegida.eventos} eventos · {textoVariacion(zonaElegida.variacion)}
                        </p>
                      </div>
                      <Boton tamanio="sm" onClick={() => setZona(null)}>
                        Cerrar
                      </Boton>
                    </div>
                    <GraficoLineas
                      alto={170}
                      clave="semana"
                      datos={serieDeZona(series, por, zonaElegida.clave).map((p) => ({
                        semana: DIA_MES(p.lunes),
                        eventos: p.eventos,
                      }))}
                      series={[{ clave: 'eventos', titulo: 'Eventos' }]}
                    />
                  </div>
                )}

                <div className="scroll-fino flex max-h-[560px] flex-col gap-1 overflow-y-auto pr-1">
                  <h2 className="text-xs font-semibold uppercase tracking-wide text-gris">
                    {por === 'localidad' ? 'Localidades' : 'Comisarías'} · semana del {rotuloSemana(semana)}
                  </h2>
                  <ul className="flex flex-col">
                    {filas.map((f) => (
                      <li key={f.clave}>
                        <button
                          type="button"
                          onClick={() => setZona(f.clave === zona ? null : f.clave)}
                          aria-pressed={f.clave === zona}
                          className={`flex w-full items-center justify-between gap-2 rounded-chip px-2 py-1.5 text-left text-sm hover:bg-paper ${
                            f.clave === zona ? 'bg-acento-suave' : ''
                          }`}
                        >
                          <span className="truncate text-tinta">{f.nombre}</span>
                          <span className="tabular flex shrink-0 items-baseline gap-2">
                            <span className="font-semibold text-tinta">{f.eventos}</span>
                            <span className="w-12 text-right text-xs text-gris">
                              {f.variacion == null ? '—' : `${f.variacion > 0 ? '+' : ''}${f.variacion}%`}
                            </span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>

                  <h2 className="mt-3 text-xs font-semibold uppercase tracking-wide text-gris">
                    Casos con dirección ({casos.length})
                  </h2>
                  {errorCasos && (
                    <p className="text-xs text-tenue">No se pudieron leer los casos ({String(errorCasos.message ?? errorCasos)}).</p>
                  )}
                  {!errorCasos && casos.length === 0 && (
                    <p className="text-xs text-gris">
                      {semana.rol === 'comparacion'
                        ? 'Los casos se cargan con la mesa de la que esta semana es la principal.'
                        : 'No se cargaron casos para esta semana.'}
                    </p>
                  )}
                  <ul className="flex flex-col gap-1">
                    {casos.map((c) => (
                      <li key={c.id} className="rounded-chip border border-borde px-2 py-1.5 text-xs">
                        <p className="font-medium text-tinta">{c.cuadra}</p>
                        <p className="text-gris">
                          {[c.localidad, c.categoria, c.ubicacion === 'sin_ubicar' ? 'sin ubicar en el mapa' : c.ubicacion === 'manual' ? 'marcado a mano' : '']
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>
              </section>
            </div>
          </>
        )}
      </Pagina>
    </>
  );
}

/** Semanas publicadas, de la más nueva a la más vieja, con los huecos marcados. */
function SelectorSemana({ semanas, huecos, valor, alCambiar }) {
  const opciones = [];
  for (const s of [...semanas].reverse()) {
    opciones.push(
      <option key={s.lunes} value={s.lunes}>
        Semana del {rotuloSemana(s)}
      </option>,
    );
    // La lista va de la más nueva a la más vieja: el hueco va justo debajo de
    // la semana que lo sigue.
    const hueco = huecos.find((h) => h.hasta === addDias(s.lunes, -7));
    if (hueco) {
      opciones.push(
        <option key={`h${hueco.desde}`} disabled>
          — sin mesa: semana{hueco.desde === hueco.hasta ? '' : 's'} del {DIA_MES(hueco.desde)}
          {hueco.desde === hueco.hasta ? '' : ` al ${DIA_MES(hueco.hasta)}`} —
        </option>,
      );
    }
  }
  return (
    <label className="flex items-center gap-2 text-xs text-gris">
      <span className="sr-only">Semana</span>
      <select className="campo-base py-1.5 text-sm" value={valor ?? ''} onChange={(e) => alCambiar(e.target.value)}>
        {opciones}
      </select>
    </label>
  );
}

function addDias(iso, n) {
  const f = new Date(`${iso}T12:00:00Z`);
  f.setUTCDate(f.getUTCDate() + n);
  return f.toISOString().slice(0, 10);
}

function Leyenda({ medida, maximo }) {
  const pasos = medida === 'variacion' ? ['-2', '-1', '0', '1', '2'] : ['0', '1', '2', '3', '4'];
  return (
    <div className="flex items-center gap-1.5 text-[11px] text-gris sm:ml-auto" aria-label="Referencias del color">
      <span>{medida === 'variacion' ? 'baja 30% o más' : '0'}</span>
      {pasos.map((p) => (
        <span
          key={p}
          aria-hidden="true"
          className={`seg-muestra inline-block h-3 w-5 rounded-sm border border-borde ${medida === 'variacion' ? `seg-v${p}` : `seg-n${p}`}`}
        />
      ))}
      <span>{medida === 'variacion' ? 'sube 30% o más' : `${maximo} eventos`}</span>
    </div>
  );
}

function MuestraPin() {
  return (
    <span className="seg-caso inline-block" aria-hidden="true">
      <svg width="10" height="13" viewBox="0 0 24 32">
        <path d={TRAZO_PIN} />
        <circle cx="12" cy="12" r="4" />
      </svg>
    </span>
  );
}
