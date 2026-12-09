import type { HitoKr, KeyResult } from "@/lib/types";

/** Cantidad de check-ins del KR, tal como la devuelve Supabase al pedir
 * `check_ins ( count )` dentro del select del KR. */
export type ConteoCheckIns = { check_ins: readonly { count: number }[] };

type KrConHitos = KeyResult & { hitos_kr: HitoKr[] } & ConteoCheckIns;

/** Por qué un KR numérico tiene o no un avance calculable.
 * - "meta_a_definir": la meta es igual al punto inicial (típicamente 0 y 0,
 *   cargados como marcador porque la meta todavía no se fijó). No hay
 *   recorrido que medir.
 * - "sin_medicion": nunca tuvo un check-in. `valor_actual` vale 0 por
 *   defecto en la base, no es una medición.
 * - "medido": hay meta con recorrido y al menos un check-in.
 * Los KR por hitos siempre son "medido": su avance sale de la lista. */
export type EstadoMedicion = "medido" | "sin_medicion" | "meta_a_definir";

export const ESTADO_MEDICION_LABELS: Record<Exclude<EstadoMedicion, "medido">, string> = {
  sin_medicion: "Sin medición",
  meta_a_definir: "Meta a definir",
};

type BaseEstadoMedicion = Pick<KeyResult, "tipo_medicion" | "valor_inicial" | "valor_meta"> &
  ConteoCheckIns;

export function totalCheckIns(kr: ConteoCheckIns): number {
  return kr.check_ins?.[0]?.count ?? 0;
}

export function estadoMedicionKr(kr: BaseEstadoMedicion): EstadoMedicion {
  if (kr.tipo_medicion === "hitos") return "medido";
  if (kr.valor_meta === kr.valor_inicial) return "meta_a_definir";
  if (totalCheckIns(kr) === 0) return "sin_medicion";
  return "medido";
}

/** Un KR es descendente cuando la meta está por debajo del punto de partida:
 * bajar el plazo de cobro de 45 a 25 días, reducir costos, achicar rotación.
 * Ahí "avanzar" es que el número baje, no que suba. */
export function esDescendente(kr: KeyResult): boolean {
  return kr.valor_meta < kr.valor_inicial;
}

/** Un KR se considera cumplido si llegó a la meta numérica (en el sentido que
 * corresponda), o si (siendo cualitativo) tiene al menos un hito y todos están
 * marcados como cumplidos. */
export function isKrCumplido(kr: KrConHitos): boolean {
  if (kr.tipo_medicion === "hitos") {
    return kr.hitos_kr.length > 0 && kr.hitos_kr.every((h) => h.cumplido);
  }
  // Sin meta con recorrido o sin ningún check-in no hay nada cumplido.
  if (estadoMedicionKr(kr) !== "medido") return false;
  return esDescendente(kr)
    ? kr.valor_actual <= kr.valor_meta
    : kr.valor_actual >= kr.valor_meta;
}

/** Alerta de rentabilidad (scope creep): el KR se dio por cumplido pero el
 * margen real cargado desde SOLOP está por debajo del margen esperado. */
export function hasAlertaRentabilidad(kr: KrConHitos): boolean {
  return (
    isKrCumplido(kr) &&
    kr.margen_actual_pct != null &&
    kr.margen_actual_pct < kr.margen_utilidad_esperado
  );
}

type MedicionKr = Pick<KeyResult, "tipo_medicion" | "valor_inicial" | "valor_meta" | "valor_actual"> & {
  hitos_kr: readonly Pick<HitoKr, "cumplido">[];
} & ConteoCheckIns;

/** Recorrido hacia la meta, distinto del valor registrado. Los hitos se
 * calculan desde su lista actual, no desde un check-in numérico anterior.
 * Devuelve null cuando no hay avance calculable (ver `estadoMedicionKr`):
 * esos KR no muestran porcentaje ni entran en promedios. */
export function progresoPct(kr: MedicionKr): number | null {
  if (kr.tipo_medicion === "hitos") {
    return pctHitosCumplidos(kr.hitos_kr);
  }
  if (estadoMedicionKr(kr) !== "medido") return null;
  const rango = kr.valor_meta - kr.valor_inicial;
  const pct = ((kr.valor_actual - kr.valor_inicial) / rango) * 100;
  return Math.max(0, Math.min(100, Math.round(pct)));
}

export function formatValor(valor: number, tipo: KeyResult["tipo_medicion"]): string {
  switch (tipo) {
    case "porcentaje":
      return `${valor}%`;
    case "moneda":
      return new Intl.NumberFormat("es-AR", {
        style: "currency",
        currency: "ARS",
        maximumFractionDigits: 0,
      }).format(valor);
    default:
      return `${valor}`;
  }
}

/** Qué dice el historial de un check-in. En un KR de hitos el número guardado
 * no es confiable: el check-in express guarda el % de hitos cumplidos, pero
 * antes la ficha dejaba tipear cualquier valor, y no hay forma de distinguir
 * uno del otro. Por eso en hitos no se muestra número: el avance real se ve
 * en la lista de hitos. */
export function textoCheckIn(valor: number, tipo: KeyResult["tipo_medicion"]): string {
  return tipo === "hitos" ? "hizo un check-in" : `registró ${formatValor(valor, tipo)}`;
}

/** % de hitos cumplidos, el mismo número que guarda un check-in de hitos. */
export function pctHitosCumplidos(hitos: readonly Pick<HitoKr, "cumplido">[]): number {
  return hitos.length === 0
    ? 0
    : Math.round((100 * hitos.filter((h) => h.cumplido).length) / hitos.length);
}

/** Avance listo para mostrar: "67%", "Sin medición" o "Meta a definir". */
export function textoAvance(kr: MedicionKr): string {
  const pct = progresoPct(kr);
  if (pct !== null) return `${pct}%`;
  const estado = estadoMedicionKr(kr);
  return estado === "medido" ? "—" : ESTADO_MEDICION_LABELS[estado];
}

/** Para textos (Scout, Informes, LOM): si el KR numérico no tiene avance
 * calculable, una frase que lo diga, para no presentar el 0 por defecto como
 * una medición. null si el KR tiene avance y cada texto usa su formato. */
export function notaSinAvance(
  kr: BaseEstadoMedicion & Pick<KeyResult, "valor_meta">
): string | null {
  const estado = estadoMedicionKr(kr);
  if (estado === "meta_a_definir") {
    return `meta a definir (cargada igual al punto inicial, ${formatValor(kr.valor_meta, kr.tipo_medicion)})`;
  }
  if (estado === "sin_medicion") {
    return `sin check-ins todavía (meta ${formatValor(kr.valor_meta, kr.tipo_medicion)})`;
  }
  return null;
}

/** Promedio simple del avance de varios KR, salteando los que no tienen
 * avance calculable. null si ninguno lo tiene. */
export function promedioAvance(krs: readonly MedicionKr[]): number | null {
  const valores = krs.map(progresoPct).filter((p): p is number => p !== null);
  if (valores.length === 0) return null;
  return Math.round(valores.reduce((a, b) => a + b, 0) / valores.length);
}

/** Cuántos KR entran en el avance promedio (los que tienen avance
 * calculable) sobre el total, para mostrarlo junto al promedio. */
export function participacionPromedio(krs: readonly MedicionKr[]): {
  conAvance: number;
  total: number;
} {
  return {
    conAvance: krs.filter((kr) => progresoPct(kr) !== null).length,
    total: krs.length,
  };
}

/** Valor registrado de un KR numérico. Sin ningún check-in, `valor_actual`
 * es el 0 por defecto de la base, no una medición: se muestra "—". */
export function valorActualTexto(
  kr: Pick<KeyResult, "tipo_medicion" | "valor_actual"> & ConteoCheckIns
): string {
  if (kr.tipo_medicion !== "hitos" && totalCheckIns(kr) === 0) return "—";
  return formatValor(kr.valor_actual, kr.tipo_medicion);
}

/** Misma lectura del valor actual y de la meta en todas las vistas. */
export function resumenMedicionKr(kr: MedicionKr): string {
  if (kr.tipo_medicion === "hitos") {
    return `${kr.hitos_kr.filter((h) => h.cumplido).length} / ${kr.hitos_kr.length} hitos cumplidos`;
  }
  return `${valorActualTexto(kr)} / ${formatValor(kr.valor_meta, kr.tipo_medicion)}`;
}

/** Número de cada KR dentro de su objetivo (KR1, KR2...), por orden de
 * creación. Se calcula igual en todas las pantallas para que un KR tenga
 * siempre el mismo número, lo mires en Alineación, el Dashboard o los
 * colaborativos. */
export function numerarKrsPorObjetivo<
  T extends { id: string; okr_trimestral_id: string; created_at: string }
>(krs: T[]): Map<string, number> {
  const porObjetivo = new Map<string, T[]>();
  for (const kr of krs) {
    if (!porObjetivo.has(kr.okr_trimestral_id)) {
      porObjetivo.set(kr.okr_trimestral_id, []);
    }
    porObjetivo.get(kr.okr_trimestral_id)!.push(kr);
  }

  const numero = new Map<string, number>();
  for (const lista of porObjetivo.values()) {
    [...lista]
      .sort(
        (a, b) =>
          new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      )
      .forEach((kr, i) => numero.set(kr.id, i + 1));
  }
  return numero;
}

/** Los KR de un objetivo en el orden de su número (KR1, KR2...), para que la
 * lista no cambie de lugar después de un check-in. */
export function ordenarKrsPorNumero<T extends { id: string }>(
  krs: readonly T[],
  numero: Map<string, number>
): T[] {
  return [...krs].sort(
    (a, b) => (numero.get(a.id) ?? Infinity) - (numero.get(b.id) ?? Infinity)
  );
}
