import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { SemaforoBadge } from "@/components/SemaforoBadge";
import { ResponsablesPanel } from "@/components/ResponsablesPanel";
import { LeyendaEdicion } from "@/components/HistorialEdicion";
import { ultimasEdiciones } from "@/lib/historial-server";
import {
  numerarKrsPorObjetivo,
  ordenarKrsPorNumero,
  participacionPromedio,
  promedioAvance,
  resumenMedicionKr,
  textoAvance,
  type ConteoCheckIns,
} from "@/lib/kr-logic";
import { TRIMESTRES } from "@/lib/types";
import type {
  HitoKr,
  KeyResult,
  OkrColaborativo,
  Trimestre,
  UsuarioAutorizado,
} from "@/lib/types";

export default async function ColaborativosPage({
  searchParams,
}: {
  searchParams: Promise<{ trimestre?: string | string[] }>;
}) {
  const supabase = await createClient();
  // Filtro por trimestre desde la URL: es un Server Component, así que el
  // selector son links a ?trimestre=Q4 y no estado de cliente. Solo acota lo
  // que se ve: no escribe nada. Un valor que no sea Q1..Q4 equivale a "Todos".
  const { trimestre: qFiltro } = await searchParams;
  const qActivo: Trimestre | null = TRIMESTRES.includes(qFiltro as Trimestre)
    ? (qFiltro as Trimestre)
    : null;

  const [{ data: okrs }, { data: keyResults }, { data: personas }] =
    await Promise.all([
      supabase
        .from("okr_trimestral")
        .select("*, okr_responsables ( *, usuarios_autorizados ( * ) )")
        .eq("es_colaborativo", true)
        .order("titulo"),
      supabase.from("key_results").select("*, hitos_kr ( * ), check_ins ( count )"),
      supabase
        .from("usuarios_autorizados")
        .select("*")
        .eq("activo", true)
        .order("nombre"),
    ]);

  const okrsList = (okrs ?? []) as unknown as OkrColaborativo[];
  const krsList = (keyResults ?? []) as (KeyResult & { hitos_kr: HitoKr[] } & ConteoCheckIns)[];
  const personasList = (personas ?? []) as UsuarioAutorizado[];

  const numeroKr = numerarKrsPorObjetivo(krsList);
  const krsPorOkr = new Map<string, typeof krsList>();
  for (const kr of krsList) {
    if (!krsPorOkr.has(kr.okr_trimestral_id)) krsPorOkr.set(kr.okr_trimestral_id, []);
    krsPorOkr.get(kr.okr_trimestral_id)!.push(kr);
  }

  const okrsVisibles = qActivo
    ? okrsList.filter((o) => o.trimestre === qActivo)
    : okrsList;

  const ediciones = await ultimasEdiciones(
    "okr_id",
    okrsVisibles.map((o) => o.id)
  );

  /** Avance del objetivo: promedio simple de sus KRs. Ponderarlos exigiría
   * un peso por KR que hoy nadie carga, y un promedio explicable vale más
   * que un número exacto que nadie sabe de dónde sale. Los KR sin medición
   * o con meta a definir no entran: no tienen avance que promediar. */
  function avance(okrId: string): number | null {
    return promedioAvance(krsPorOkr.get(okrId) ?? []);
  }

  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <h1 className="text-xl font-semibold">OKRs Colaborativos</h1>
        <p className="text-sm text-tenue">
          Objetivos transversales que no son de un área sola. Cada uno tiene
          quien rinde cuentas y un referente por área involucrada.
        </p>
      </header>

      {okrsList.length === 0 ? (
        <div className="rounded-lg border border-dashed border-linea p-6 text-center">
          <p className="text-sm font-medium">Todavía no hay objetivos colaborativos.</p>
          <p className="mt-1 text-sm text-tenue">
            Se marcan desde{" "}
            <Link href="/okrs" className="text-oxford hover:underline">
              Alineación
            </Link>
            , tildando “Objetivo colaborativo” al crear o editar un OKR
            trimestral.
          </p>
        </div>
      ) : (
        <>
        <nav aria-label="Filtrar por trimestre" className="flex flex-wrap gap-1">
          {(["Todos", ...TRIMESTRES] as const).map((t) => {
            const activo = t === "Todos" ? !qActivo : qActivo === t;
            const href =
              t === "Todos"
                ? "/okrs/colaborativos"
                : "/okrs/colaborativos?trimestre=" + t;
            return (
              <Link
                key={t}
                href={href}
                aria-current={activo ? "page" : undefined}
                className={
                  activo
                    ? "rounded-md bg-oxford px-2.5 py-1 text-xs font-medium text-white"
                    : "rounded-md bg-linea/60 px-2.5 py-1 text-xs font-medium text-tenue transition hover:text-foreground"
                }
              >
                {t}
              </Link>
            );
          })}
        </nav>

        {okrsVisibles.length === 0 ? (
          <div className="rounded-lg border border-dashed border-linea p-6 text-center">
            <p className="text-sm font-medium">
              No hay objetivos colaborativos en {qActivo}.
            </p>
            <p className="mt-1 text-sm text-tenue">
              <Link
                href="/okrs/colaborativos"
                className="text-oxford hover:underline"
              >
                Ver todos los trimestres
              </Link>
            </p>
          </div>
        ) : (
        <div className="space-y-4">
          {okrsVisibles.map((okr) => {
            const krs = ordenarKrsPorNumero(krsPorOkr.get(okr.id) ?? [], numeroKr);
            const pct = avance(okr.id);
            const { conAvance, total } = participacionPromedio(krs);

            return (
              <article
                key={okr.id}
                className="space-y-3 rounded-xl border border-linea bg-panel p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <h2 className="font-semibold">{okr.titulo}</h2>
                    <p className="text-xs text-tenue">
                      {okr.trimestre} {okr.anio} · rinde cuentas {okr.responsable}
                    </p>
                  </div>
                  {total > 0 && (
                    <span
                      className="shrink-0 text-right"
                      title="Promedio simple de los KR con avance calculable. No entran los KR sin medición ni los que tienen la meta a definir."
                    >
                      <span className="block text-sm font-semibold">
                        {pct !== null ? `Avance promedio: ${pct}%` : "Avance promedio: sin datos"}
                      </span>
                      <span className="block text-xs text-tenue">
                        Calculado con {conAvance} de {total} KR
                      </span>
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap gap-1">
                  {(okr.areas_involucradas ?? []).map((a) => (
                    <span
                      key={a}
                      className="rounded bg-linea/60 px-1.5 py-0.5 text-xs font-medium"
                    >
                      {a}
                    </span>
                  ))}
                </div>

                {pct !== null && (
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-linea">
                    <div
                      className="h-full rounded-full bg-oxford"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                )}

                <ResponsablesPanel
                  okrId={okr.id}
                  responsables={okr.okr_responsables ?? []}
                  personas={personasList}
                  areasInvolucradas={okr.areas_involucradas ?? []}
                />

                <div className="space-y-1 border-t border-linea pt-2">
                  {krs.length === 0 ? (
                    <p className="text-xs text-tenue">Sin Key Results todavía.</p>
                  ) : (
                    krs.map((kr) => (
                      <div key={kr.id} className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="shrink-0 rounded bg-linea/60 px-1.5 py-0.5 text-[11px] font-semibold text-tenue">
                          KR{numeroKr.get(kr.id)}
                        </span>
                        <Link
                          href={`/kr/${kr.id}`}
                          className="truncate hover:underline"
                        >
                          {kr.titulo}
                        </Link>
                        <SemaforoBadge estado={kr.estado_semaforo} compact />
                        <div className="ml-auto text-right text-xs">
                          <p className="text-tenue">
                            {kr.tipo_medicion === "hitos" ? "" : "Valor / meta: "}
                            {resumenMedicionKr(kr)}
                          </p>
                          <p className="font-medium">Avance hacia la meta: {textoAvance(kr)}</p>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <LeyendaEdicion edicion={ediciones.get(okr.id)} />
              </article>
            );
          })}
        </div>
        )}
        </>
      )}
    </div>
  );
}
