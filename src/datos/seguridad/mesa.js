/**
 * Mesa Operativa de Seguridad (PDF) → semanas con eventos y operatividad.
 *
 * Es la versión para el navegador de `mapa-seguridad/extraer_tablas.py` y de la
 * parte de texto de `Mesas-Operativas-Seguridad/scripts/extraer_3t.py` (JP):
 * mismas reglas, para que el portal y los CSV del informe trimestral den lo
 * mismo. Si cambia una, cambiar la otra.
 *
 * Lo que se lee es TEXTO del PDF. Las carátulas (gráfico de barras) y los
 * mapas son imagen y no se leen acá: las carátulas las mide el script de JP y
 * los casos con dirección se cargan a mano en la pantalla de carga.
 *
 * Cada mesa trae dos semanas: la anterior (comparación) y la principal. La
 * tabla de eventos tiene un rótulo «7 al 13 14 al 20» con los días; el mes y el
 * año se deducen de la fecha del PDF, que va en el nombre del archivo
 * («Mesa Operativa 25-11-2026.pdf»).
 *
 * Se tolera que la fuente no cierre (24/08: las comisarías suman 167 y el total
 * dice 166): se usan las filas y se devuelve un aviso. Lo que NO se tolera es
 * no leer ninguna fila: una mesa que cambió de formato no puede publicar
 * ceros encima de semanas buenas (pasó con la del 22-9, que cambió las
 * localidades de «CASEROS» a «Caseros»).
 */

const sinTildes = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '');
const plano = (s) => String(s).replace(/\s+/g, ' ').trim();

/** Fecha de la mesa según el nombre del archivo, ISO; null si no la trae. */
export function fechaMesa(nombre) {
  const m = String(nombre).match(/(\d{1,2})-(\d{1,2})-(\d{4})/);
  if (!m) return null;
  const [, d, mes, a] = m;
  return `${a}-${mes.padStart(2, '0')}-${d.padStart(2, '0')}`;
}

const aISO = (f) => f.toISOString().slice(0, 10);
const desdeISO = (iso) => new Date(`${iso}T12:00:00Z`);
const sumarDias = (iso, n) => {
  const f = desdeISO(iso);
  f.setUTCDate(f.getUTCDate() + n);
  return aISO(f);
};

/**
 * Las dos semanas de la mesa. `diaFin` es el último día del rótulo de la
 * semana principal («14 al 20» → 20): el último día 20 que no sea posterior a
 * la fecha de la mesa.
 */
export function semanasDeMesa(fechaISO, diaFin) {
  let fin = fechaISO;
  for (let i = 0; i < 40 && Number(fin.slice(8, 10)) !== diaFin; i++) fin = sumarDias(fin, -1);
  if (Number(fin.slice(8, 10)) !== diaFin) return null;
  const lunesPrincipal = sumarDias(fin, -6);
  return [
    { lunes: sumarDias(lunesPrincipal, -7), domingo: sumarDias(lunesPrincipal, -1), rol: 'comparacion' },
    { lunes: lunesPrincipal, domingo: fin, rol: 'principal' },
  ];
}

/** Índice de la página con las tablas de localidad y comisaría. */
export function paginaDeTablas(paginas) {
  return paginas.findIndex((t) => {
    const u = sinTildes(t).toUpperCase();
    return u.includes('BITACORA') && u.includes('LOCALIDAD') && u.includes('COMISARIA') && u.includes('TOTAL');
  });
}

const RANGO = /(\d{1,2}) al (\d{1,2})/gi;

/**
 * Las dos tablas de la página de eventos.
 *
 * Las localidades vinieron en mayúsculas hasta la mesa del 15-9 («CASEROS») y en
 * tipo oración desde la del 22-9 («Caseros»): se aceptan las dos y se devuelven
 * siempre en tipo oración.
 */
export function leerTablas(texto) {
  const t = plano(texto);
  const rangos = [...t.matchAll(RANGO)].slice(0, 2).map((m) => [Number(m[1]), Number(m[2])]);
  // El grupo de filas puede venir vacío: si exigiera un espacio a cada lado, una
  // tabla sin filas saltaría hasta el TOTAL de la tabla siguiente y leería
  // «Total» como una localidad más.
  const tabla = (titulo) =>
    t.match(new RegExp(`${titulo} EVENTOS .*?\\d{1,2} al \\d{1,2} \\d{1,2} al \\d{1,2}(.*?) TOTAL (\\d+) (\\d+)`, 'i'));
  const loc = tabla('LOCALIDAD');
  const com = tabla('COMISAR[IÍ]A');
  if (rangos.length < 2 || !loc || !com) return null;

  const localidades = [...loc[1].matchAll(/([A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ ]+?) (\d+) (\d+)/g)].map((m) => ({
    nombre: nombrePropio(m[1]),
    valores: [Number(m[2]), Number(m[3])],
  }));
  const comisarias = [...com[1].matchAll(/(\d{1,2})° (\d+) (\d+)/g)].map((m) => ({
    numero: String(Number(m[1])),
    valores: [Number(m[2]), Number(m[3])],
  }));

  const avisos = [];
  const control = (filas, total, que) => {
    const suma = [0, 1].map((k) => filas.reduce((s, f) => s + f.valores[k], 0));
    for (const k of [0, 1]) {
      if (filas.length && suma[k] !== total[k]) {
        avisos.push(`Semana ${k === 0 ? 'anterior' : 'principal'}: ${que} suman ${suma[k]} y el total del informe dice ${total[k]}.`);
      }
    }
  };
  control(localidades, [Number(loc[2]), Number(loc[3])], 'las localidades');
  control(comisarias, [Number(com[2]), Number(com[3])], 'las comisarías');
  return { rangos, localidades, comisarias, avisos };
}

/** «remedios DE escalada» → «Remedios de Escalada». */
export function nombrePropio(texto) {
  return plano(texto)
    .toLocaleLowerCase('es')
    .split(' ')
    .map((p) => (['de', 'del', 'la', 'las', 'los'].includes(p) ? p : p.charAt(0).toLocaleUpperCase('es') + p.slice(1)))
    .join(' ');
}

/**
 * Operatividad policial de la semana principal: aprehendidos, autos y motos
 * recuperados, armas secuestradas. Mismos patrones que `extraer_3t.py`.
 * Devuelve null si la mesa no trae la página.
 */
export function leerOperatividad(paginas) {
  for (const texto of paginas) {
    const u = plano(texto).toUpperCase();
    if (!u.includes('OPERATIVIDAD POLICIAL') || !u.includes('APREHENDIDOS')) continue;
    const numero = (patron) => {
      const m = u.match(patron);
      return m ? Number(m[1]) : null;
    };
    const aprehendidos = [...u.matchAll(/(\d+) APREHENDIDOS(?! POR)/g)].at(-1)?.[1];
    const o = {
      aprehendidos: aprehendidos != null ? Number(aprehendidos) : null,
      autos_recuperados: numero(/(\d+) AUTOS RECUPERADOS/),
      motos_recuperadas: numero(/(\d+) MOTOS RECUPERADOS/),
      armas_secuestradas: numero(/(\d+) ARMAS SECUESTRADAS/),
    };
    return Object.values(o).some((v) => v != null) ? o : null;
  }
  return null;
}

/**
 * La mesa entera: `{ fecha, semanas, avisos }` o `{ error }`.
 * `paginas` es el texto de cada página, en orden.
 */
export function interpretarMesa(nombre, paginas) {
  const fecha = fechaMesa(nombre);
  if (!fecha) {
    return { error: 'El nombre del archivo no trae la fecha de la mesa (por ejemplo «Mesa Operativa 25-11-2026.pdf»).' };
  }
  const i = paginaDeTablas(paginas);
  if (i < 0) return { error: 'No se encontró la página de eventos por localidad y por comisaría.' };
  const tablas = leerTablas(paginas[i]);
  if (!tablas || !tablas.localidades.length || !tablas.comisarias.length) {
    return { error: `La página ${i + 1} no se pudo leer: puede que la mesa haya cambiado de formato.` };
  }
  const semanas = semanasDeMesa(fecha, tablas.rangos[1][1]);
  if (!semanas) return { error: 'Los días del rótulo no cierran con la fecha de la mesa.' };
  const operatividad = leerOperatividad(paginas);

  return {
    fecha,
    pagina: i + 1,
    avisos: tablas.avisos,
    semanas: semanas.map((s, k) => ({
      ...s,
      operatividad: s.rol === 'principal' ? operatividad : null,
      avisos: tablas.avisos,
      eventos: [
        ...tablas.localidades.map((l) => ({ tipo: 'localidad', clave: l.nombre, eventos: l.valores[k] })),
        ...tablas.comisarias.map((c) => ({ tipo: 'comisaria', clave: c.numero, eventos: c.valores[k] })),
      ],
    })),
  };
}

/* ── Casos con dirección ───────────────────────────────────────────────── */

/**
 * Categorías de caso que ofrece la carga: las mismas con que la mesa agrupa las
 * fichas con dirección (mesa del 4-8). Sin relato: solo la categoría.
 */
export const CATEGORIAS_CASO = Object.freeze(['Robo en finca', 'Robo automotor', 'Herido en ocasión de delito', 'Otro']);

/**
 * La altura exacta no se guarda: «Suipacha 2149» → altura de cuadra 2100.
 * Devuelve null si el texto no tiene altura.
 */
export function alturaDeCuadra(numero) {
  const n = Number(String(numero).replace(/\D/g, ''));
  return Number.isFinite(n) && n > 0 ? Math.floor(n / 100) * 100 : null;
}

/** Texto de la cuadra que se guarda y se muestra. */
export function textoCuadra({ calle, altura, cruce }) {
  const c = plano(calle ?? '');
  if (!c) return '';
  if (plano(cruce ?? '')) return `${c} y ${plano(cruce)}`;
  const a = alturaDeCuadra(altura);
  return a != null ? `${c} al ${a}` : c;
}
