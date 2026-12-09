import type { HitoKr, KeyResult } from "@/lib/types";

type KrConHitos = KeyResult & { hitos_kr: HitoKr[] };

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
};

/** Recorrido hacia la meta, distinto del valor registrado. Los hitos se
 * calculan desde su lista actual, no desde un check-in numérico anterior. */
export function progresoPct(kr: MedicionKr): number {
  if (kr.tipo_medicion === "hitos") {
    return pctHitosCumplidos(kr.hitos_kr);
  }
  const rango = kr.valor_meta - kr.valor_inicial;
  if (rango === 0) return kr.valor_actual >= kr.valor_meta ? 100 : 0;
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

/** Misma lectura del valor actual y de la meta en todas las vistas. */
export function resumenMedicionKr(kr: MedicionKr): string {
  if (kr.tipo_medicion === "hitos") {
    return `${kr.hitos_kr.filter((h) => h.cumplido).length} / ${kr.hitos_kr.length} hitos cumplidos`;
  }
  return `${formatValor(kr.valor_actual, kr.tipo_medicion)} / ${formatValor(kr.valor_meta, kr.tipo_medicion)}`;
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
