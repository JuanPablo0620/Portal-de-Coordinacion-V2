/**
 * Grilla mensual del calendario de Eventos, sin DOM, para poder probarla con node.
 *
 * Arma las semanas (de lunes a domingo) del mes visible y reparte cada evento
 * en todos los días que dura. Dentro de un día van primero los de varios días
 * —así su barra queda a la misma altura en las celdas que ocupa— y después el
 * resto por hora, con los que no tienen hora al final.
 */

const dosDigitos = (n) => String(n).padStart(2, '0');

export const isoDia = (anio, mes, dia) => {
  const f = new Date(Date.UTC(anio, mes, dia));
  return `${f.getUTCFullYear()}-${dosDigitos(f.getUTCMonth() + 1)}-${dosDigitos(f.getUTCDate())}`;
};

function sumarDias(fechaIso, dias) {
  const d = new Date(`${fechaIso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** [inicio, fin] del evento; un `fecha_hasta` vacío o anterior al inicio cuenta como un solo día. */
export function rangoDe(evento) {
  const inicio = String(evento?.fecha ?? '').slice(0, 10);
  const hasta = String(evento?.fecha_hasta ?? '').slice(0, 10);
  return [inicio, hasta && hasta > inicio ? hasta : inicio];
}

export const esDeVariosDias = (evento) => {
  const [inicio, fin] = rangoDe(evento);
  return fin !== inicio;
};

function compararEnElDia(a, b) {
  const va = esDeVariosDias(a.evento);
  const vb = esDeVariosDias(b.evento);
  if (va !== vb) return va ? -1 : 1;
  return (a.evento.hora || '99').localeCompare(b.evento.hora || '99') || a.evento.nombre.localeCompare(b.evento.nombre);
}

/**
 * @param {number} anio
 * @param {number} mes   0 = enero, como en `useMesVisible`
 * @param {Array}  eventos
 * @returns {Array<Array<{iso, numero, fuera, finDeSemana, eventos: Array<{evento, empieza, termina}>}>>}
 */
export function armarGrillaMes(anio, mes, eventos) {
  const primero = isoDia(anio, mes, 1);
  const diasEnMes = new Date(Date.UTC(anio, mes + 1, 0)).getUTCDate();
  const ultimo = isoDia(anio, mes, diasEnMes);

  const porDia = new Map();
  for (const evento of eventos) {
    const [inicio, fin] = rangoDe(evento);
    if (!inicio) continue;
    for (let dia = inicio < primero ? primero : inicio; dia <= fin && dia <= ultimo; dia = sumarDias(dia, 1)) {
      if (!porDia.has(dia)) porDia.set(dia, []);
      porDia.get(dia).push({ evento, empieza: dia === inicio, termina: dia === fin });
    }
  }

  const desplazamiento = (new Date(`${primero}T00:00:00Z`).getUTCDay() + 6) % 7;
  const totalCeldas = Math.ceil((desplazamiento + diasEnMes) / 7) * 7;
  const inicioGrilla = sumarDias(primero, -desplazamiento);

  const semanas = [];
  for (let i = 0; i < totalCeldas; i++) {
    const iso = sumarDias(inicioGrilla, i);
    const fuera = iso < primero || iso > ultimo;
    if (i % 7 === 0) semanas.push([]);
    semanas[semanas.length - 1].push({
      iso,
      numero: Number(iso.slice(8)),
      fuera,
      finDeSemana: i % 7 >= 5,
      eventos: fuera ? [] : (porDia.get(iso) ?? []).sort(compararEnElDia),
    });
  }
  return semanas;
}

/** Los eventos de un día, en el mismo orden que la celda. */
export function eventosDelDia(eventos, iso) {
  return eventos
    .filter((evento) => {
      const [inicio, fin] = rangoDe(evento);
      return inicio && inicio <= iso && fin >= iso;
    })
    .map((evento) => ({ evento }))
    .sort(compararEnElDia)
    .map(({ evento }) => evento);
}
