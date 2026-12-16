/**
 * Carga de una Mesa Operativa: PDF → control → casos → publicar.
 *
 * 1. Se lee el PDF en el navegador (no se sube a ningún lado): eventos por
 *    localidad y comisaría de las dos semanas y la operatividad de la
 *    principal. Se muestra el control de totales antes de publicar.
 * 2. Los casos con dirección vienen como imagen en la mesa (fichas «QTH»): se
 *    tipean acá, calle y altura o calle y cruce, y se ubican solos en la mitad
 *    de la cuadra o en la esquina. Lo que no se encuentra se marca tocando el
 *    mapa (idea 7 de la maqueta).
 * 3. Publicar escribe la mesa entera en una transacción. Volver a publicarla
 *    la reemplaza.
 *
 * Privacidad: no hay campo para nombres, número de causa ni relato, y la
 * altura exacta no se guarda (se redondea a la cuadra antes de publicar).
 */
import { useMemo, useRef, useState } from 'react';
import { ArrowLeft, FileUp, MapPin, Plus, Search, Trash2, Upload } from 'lucide-react';
import { EncabezadoPagina, Pagina } from '../../componentes/Layout.jsx';
import { Aviso, Boton } from '../../componentes/Basicos.jsx';
import { MapaLeaflet } from '../../componentes/MapaLeaflet.jsx';
import { leerMesa } from '../../datos/seguridad/leerMesa.js';
import { CATEGORIAS_CASO, textoCuadra } from '../../datos/seguridad/mesa.js';
import { rotuloSemana } from '../../datos/seguridad/series.js';
import { ubicarCaso } from '../../datos/seguridad/ubicarCaso.js';
import { publicarMesa } from '../../datos/supabaseSeguridad.js';
import { formasDelPartido, useLimitePartido } from '../bacheo/formas.js';
import { formasDeCasos } from './formas.js';

let siguienteId = 1;
const casoVacio = () => ({
  id: `n${siguienteId++}`,
  calle: '',
  altura: '',
  cruce: '',
  localidad: '',
  categoria: '',
  lat: null,
  lng: null,
  ubicacion: 'sin_ubicar',
  nota: '',
});

const NOMBRE_OPERATIVIDAD = {
  aprehendidos: 'Aprehendidos',
  autos_recuperados: 'Autos recuperados',
  motos_recuperadas: 'Motos recuperadas',
  armas_secuestradas: 'Armas secuestradas',
};

export function CargaMesa({ series, alCancelar, alPublicar }) {
  const entrada = useRef(null);
  const [paso, setPaso] = useState('archivo');
  const [lectura, setLectura] = useState(null);
  const [error, setError] = useState(null);
  const [casos, setCasos] = useState([]);
  const [marcando, setMarcando] = useState(null);
  const [ubicando, setUbicando] = useState(null);
  const limite = useLimitePartido();

  const leer = async (archivo) => {
    if (!archivo) return;
    setError(null);
    setPaso('leyendo');
    try {
      const r = await leerMesa(archivo);
      if (r.error) {
        setError(new Error(`${r.nombre}: ${r.error}`));
        setPaso('archivo');
        return;
      }
      setLectura(r);
      setCasos([casoVacio()]);
      setPaso('revision');
    } catch (e) {
      setError(e);
      setPaso('archivo');
    }
  };

  const principal = lectura?.semanas.find((s) => s.rol === 'principal') ?? null;
  const localidades = useMemo(
    () =>
      (principal?.eventos ?? [])
        .filter((e) => e.tipo === 'localidad')
        .map((e) => e.clave)
        .sort((a, b) => a.localeCompare(b, 'es')),
    [principal],
  );
  const yaPublicadas = (lectura?.semanas ?? [])
    .map((s) => series.semanas.find((p) => p.lunes === s.lunes))
    .filter(Boolean);

  const cambiar = (id, cambios) => setCasos((l) => l.map((c) => (c.id === id ? { ...c, ...cambios } : c)));
  // Si cambia la dirección, la ubicación anterior deja de valer.
  const cambiarDireccion = (id, cambios) => cambiar(id, { ...cambios, lat: null, lng: null, ubicacion: 'sin_ubicar', nota: '' });

  const ubicar = async (caso) => {
    setUbicando(caso.id);
    try {
      const r = await ubicarCaso(caso);
      cambiar(caso.id, { lat: r.lat, lng: r.lng, ubicacion: r.ubicacion, nota: r.nota, localidad: caso.localidad || r.localidad });
    } finally {
      setUbicando(null);
    }
  };
  const ubicarTodos = async () => {
    for (const c of casos) if (c.calle.trim() && c.ubicacion === 'sin_ubicar') await ubicar(c);
  };

  const conDireccion = casos.filter((c) => c.calle.trim());
  const sinUbicar = conDireccion.filter((c) => c.ubicacion === 'sin_ubicar').length;
  const formas = useMemo(
    () => [
      ...formasDelPartido(limite),
      ...formasDeCasos(conDireccion.map((c) => ({ ...c, cuadra: textoCuadra(c) }))),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [limite, casos],
  );

  const publicar = async () => {
    setPaso('publicando');
    setError(null);
    try {
      const lunes = await publicarMesa({
        mesa: lectura.nombre,
        semanas: lectura.semanas.map(({ lunes: l, domingo, rol, operatividad, avisos, eventos }) => ({
          lunes: l,
          domingo,
          rol,
          operatividad,
          avisos,
          eventos,
        })),
        // Solo lo que se muestra: la cuadra ya redondeada, nunca la altura tipeada.
        casos: conDireccion.map((c) => ({
          cuadra: textoCuadra(c),
          localidad: c.localidad,
          categoria: c.categoria,
          lat: c.lat,
          lng: c.lng,
          ubicacion: c.ubicacion,
        })),
      });
      await alPublicar(lunes);
    } catch (e) {
      setError(e);
      setPaso('revision');
    }
  };

  return (
    <>
      <EncabezadoPagina
        titulo="Cargar Mesa Operativa"
        descripcion="Subí el PDF de la Mesa Operativa de la semana. Se lee en tu navegador: el archivo no se sube."
        acciones={
          <Boton variante="fantasma" icono={ArrowLeft} onClick={alCancelar} disabled={paso === 'publicando'}>
            Volver sin publicar
          </Boton>
        }
      />
      <Pagina className="flex flex-col gap-4">
        {error && (
          <Aviso tono="error" titulo="No se pudo completar la carga">
            {String(error.message ?? error)}
          </Aviso>
        )}

        {(paso === 'archivo' || paso === 'leyendo') && (
          <div
            className="flex flex-col items-center gap-3 rounded-card border-2 border-dashed border-borde-fuerte bg-card px-6 py-8 text-center"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              leer(e.dataTransfer.files?.[0]);
            }}
          >
            <FileUp size={28} className="text-gris" aria-hidden="true" />
            <p className="text-sm text-tinta">
              {paso === 'leyendo' ? 'Leyendo la mesa…' : 'Arrastrá acá el PDF de la Mesa Operativa, o elegilo desde la computadora.'}
            </p>
            <p className="text-xs text-gris">El nombre tiene que traer la fecha, como «Mesa Operativa 25-11-2026.pdf».</p>
            <input
              ref={entrada}
              type="file"
              accept="application/pdf,.pdf"
              className="sr-only"
              aria-label="Elegir el PDF de la Mesa Operativa"
              onChange={(e) => leer(e.target.files?.[0])}
            />
            <Boton icono={Upload} onClick={() => entrada.current?.click()} disabled={paso !== 'archivo'}>
              Elegir PDF
            </Boton>
          </div>
        )}

        {lectura && paso !== 'archivo' && paso !== 'leyendo' && (
          <>
            <section className="tarjeta flex flex-col gap-3 p-4" aria-label="Lectura del PDF">
              <h2 className="text-sm font-semibold text-tinta">1. Lectura del PDF</h2>
              <p className="text-sm text-gris">
                {lectura.nombre}, página {lectura.pagina}. Trae dos semanas:{' '}
                {lectura.semanas
                  .map((s) => {
                    const total = s.eventos.filter((e) => e.tipo === 'localidad').reduce((n, e) => n + e.eventos, 0);
                    return `${rotuloSemana(s)} (${s.rol === 'principal' ? 'principal' : 'comparación'}, ${total} eventos)`;
                  })
                  .join(' y ')}
                .
              </p>
              {lectura.avisos.length > 0 ? (
                <Aviso tono="alerta" titulo="La fuente no cierra">
                  {lectura.avisos.join(' ')} Se publican las filas de la tabla.
                </Aviso>
              ) : (
                <p className="text-xs text-gris">Control: localidades y comisarías suman el total del informe en las dos semanas.</p>
              )}
              {yaPublicadas.length > 0 && (
                <Aviso tono="info" titulo="Reemplaza semanas ya publicadas">
                  {yaPublicadas.map((s) => `${rotuloSemana(s)} (de ${s.mesa})`).join(' y ')}. Manda la mesa más nueva: si la
                  que estás cargando es más vieja, no la publiques.
                </Aviso>
              )}
              <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
                {Object.entries(NOMBRE_OPERATIVIDAD).map(([k, t]) => (
                  <div key={k} className="rounded-chip border border-borde px-3 py-2">
                    <dt className="text-xs text-gris">{t}</dt>
                    <dd className="tabular font-semibold text-tinta">{principal?.operatividad?.[k] ?? 'no figura'}</dd>
                  </div>
                ))}
              </dl>
            </section>

            <section className="tarjeta flex flex-col gap-3 p-4" aria-label="Casos con dirección">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-tinta">2. Casos con dirección (opcional)</h2>
                <div className="flex gap-2">
                  <Boton tamanio="sm" icono={Search} onClick={ubicarTodos} disabled={Boolean(ubicando) || !conDireccion.length}>
                    Ubicar todos
                  </Boton>
                  <Boton tamanio="sm" icono={Plus} onClick={() => setCasos((l) => [...l, casoVacio()])}>
                    Agregar caso
                  </Boton>
                </div>
              </div>
              <p className="text-xs text-gris">
                Copiá la dirección de las fichas de la mesa: calle y altura, o calle y cruce. Se muestra a nivel de cuadra
                («Suipacha al 2100»): la altura exacta no se guarda. Sin nombres, números de causa ni relato del hecho.
              </p>
              {marcando && (
                <Aviso tono="info" titulo="Tocá el mapa donde va el caso">
                  Marcá la cuadra o la esquina. <button type="button" className="underline" onClick={() => setMarcando(null)}>Cancelar</button>
                </Aviso>
              )}
              <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_420px]">
                <ul className="flex flex-col gap-2">
                  {casos.map((c, i) => (
                    <li key={c.id} className="grid grid-cols-2 gap-2 rounded-chip border border-borde p-2 sm:grid-cols-6">
                      <input
                        className="campo-base col-span-2"
                        placeholder="Calle"
                        aria-label={`Calle del caso ${i + 1}`}
                        value={c.calle}
                        onChange={(e) => cambiarDireccion(c.id, { calle: e.target.value })}
                      />
                      <input
                        className="campo-base"
                        placeholder="Altura"
                        inputMode="numeric"
                        aria-label={`Altura del caso ${i + 1}`}
                        value={c.altura}
                        onChange={(e) => cambiarDireccion(c.id, { altura: e.target.value })}
                      />
                      <input
                        className="campo-base"
                        placeholder="o cruce"
                        aria-label={`Calle de cruce del caso ${i + 1}`}
                        value={c.cruce}
                        onChange={(e) => cambiarDireccion(c.id, { cruce: e.target.value })}
                      />
                      <select
                        className="campo-base"
                        aria-label={`Localidad del caso ${i + 1}`}
                        value={c.localidad}
                        onChange={(e) => cambiarDireccion(c.id, { localidad: e.target.value })}
                      >
                        <option value="">Localidad</option>
                        {localidades.map((l) => (
                          <option key={l}>{l}</option>
                        ))}
                      </select>
                      <select
                        className="campo-base"
                        aria-label={`Categoría del caso ${i + 1}`}
                        value={c.categoria}
                        onChange={(e) => cambiar(c.id, { categoria: e.target.value })}
                      >
                        <option value="">Categoría</option>
                        {CATEGORIAS_CASO.map((k) => (
                          <option key={k}>{k}</option>
                        ))}
                      </select>
                      <div className="col-span-2 flex flex-wrap items-center gap-2 text-xs sm:col-span-6">
                        <span className={c.ubicacion === 'sin_ubicar' ? 'text-gris' : 'text-tinta'}>
                          {c.calle.trim() ? textoCuadra(c) : 'Sin dirección'}
                          {' · '}
                          {ubicando === c.id
                            ? 'ubicando…'
                            : c.ubicacion === 'automatica'
                              ? 'ubicado en el callejero'
                              : c.ubicacion === 'manual'
                                ? 'marcado a mano'
                                : c.nota || 'sin ubicar'}
                        </span>
                        <span className="ml-auto flex gap-1.5">
                          <Boton tamanio="sm" icono={Search} onClick={() => ubicar(c)} disabled={!c.calle.trim() || Boolean(ubicando)}>
                            Ubicar
                          </Boton>
                          <Boton tamanio="sm" icono={MapPin} onClick={() => setMarcando(c.id)} disabled={!c.calle.trim()}>
                            Marcar en el mapa
                          </Boton>
                          <Boton
                            tamanio="sm"
                            variante="fantasma"
                            icono={Trash2}
                            aria-label={`Quitar el caso ${i + 1}`}
                            onClick={() => setCasos((l) => l.filter((x) => x.id !== c.id))}
                          />
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
                <MapaLeaflet
                  formas={formas}
                  alClicMapa={
                    marcando
                      ? (p) => {
                          cambiar(marcando, { ...p, ubicacion: 'manual', nota: '' });
                          setMarcando(null);
                        }
                      : undefined
                  }
                  encuadrar={conDireccion.filter((c) => c.lat != null).map((c) => ({ lat: c.lat, lng: c.lng }))}
                  alto={420}
                  etiqueta="Mapa para ubicar los casos de la mesa"
                />
              </div>
            </section>

            <section className="flex flex-wrap items-center gap-3">
              <Boton variante="primario" icono={Upload} onClick={publicar} disabled={paso === 'publicando'}>
                {paso === 'publicando' ? 'Publicando…' : 'Publicar la mesa'}
              </Boton>
              <p className="text-xs text-gris">
                {conDireccion.length} {conDireccion.length === 1 ? 'caso' : 'casos'}
                {sinUbicar ? `, ${sinUbicar} sin ubicar (se publican igual, sin punto en el mapa)` : ''}. Al publicar, la
                mesa queda visible para todos los que usan el portal.
              </p>
            </section>
          </>
        )}
      </Pagina>
    </>
  );
}
