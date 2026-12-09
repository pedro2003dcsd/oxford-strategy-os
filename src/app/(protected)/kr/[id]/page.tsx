import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { CheckIn, KeyResultCompleto } from "@/lib/types";
import { SemaforoBadge } from "@/components/SemaforoBadge";
import { TrendChart } from "@/components/TrendChart";
import { CheckInForm } from "@/components/CheckInForm";
import { CheckInAcciones } from "@/components/CheckInAcciones";
import { HitosList } from "@/components/HitosList";
import { MargenForm } from "@/components/MargenForm";
import { IniciativasPanel } from "@/components/IniciativasPanel";
import { HistorialLista } from "@/components/HistorialEdicion";
import { historialDe } from "@/lib/historial-server";
import { perfilActual } from "@/lib/perfil";
import { checkInCorregible, ultimoCheckIn } from "@/lib/checkin-logic";
import {
  esDescendente,
  formatValor,
  hasAlertaRentabilidad,
  isKrCumplido,
  progresoPct,
  resumenMedicionKr,
  textoAvance,
  textoCheckIn,
} from "@/lib/kr-logic";

export default async function KrDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();

  const { data: kr } = await supabase
    .from("key_results")
    .select(
      `*,
      hitos_kr ( * ),
      check_ins ( count ),
      iniciativas ( * ),
      okr_trimestral (
        *,
        okr_anual (
          *,
          pilares ( * )
        )
      )`
    )
    .eq("id", id)
    .single();

  if (!kr) notFound();

  const krCompleto = kr as unknown as KeyResultCompleto;

  const { data: checkIns } = await supabase
    .from("check_ins")
    .select("*")
    .eq("kr_id", id)
    .order("creado_at", { ascending: true });

  const historial = (checkIns ?? []) as CheckIn[];
  const cambios = await historialDe({ krId: id });

  // El único check-in que se puede corregir: el más reciente, y solo para
  // quien lo cargó. Acá se decide si se muestran los botones; la base lo
  // vuelve a verificar al guardar o borrar.
  const perfil = await perfilActual();
  const corregible = checkInCorregible(krCompleto, historial, perfil);
  // A qué vuelve el KR si se borra: al check-in anterior o, si era el único,
  // al estado que quedó guardado justo antes de esa carga.
  let restaura: string | null = null;
  if (corregible) {
    const anterior = ultimoCheckIn(historial.filter((c) => c.id !== corregible.id));
    const valor = anterior ? anterior.valor_registrado : corregible.valor_previo;
    const semaforo = anterior ? anterior.estado_semaforo : corregible.semaforo_previo;
    if (valor !== null && semaforo !== null) {
      restaura = `${formatValor(valor, krCompleto.tipo_medicion)} y semáforo ${semaforo}`;
    }
  }
  const alerta = hasAlertaRentabilidad(krCompleto);
  const cumplido = isKrCumplido(krCompleto);
  const okrTrim = krCompleto.okr_trimestral;
  const esHitos = krCompleto.tipo_medicion === "hitos";
  const avance = progresoPct(krCompleto);

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        {okrTrim && (
          <p className="text-xs text-tenue">
            {okrTrim.okr_anual?.titulo ?? "Sin OKR anual"} ·{" "}
            <Link href="/okrs" className="underline hover:no-underline">
              {okrTrim.area}
            </Link>{" "}
            · {okrTrim.trimestre} {okrTrim.anio}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-semibold">{krCompleto.titulo}</h1>
          <SemaforoBadge estado={krCompleto.estado_semaforo} />
          {cumplido && (
            <span className="rounded-full bg-linea px-2.5 py-1 text-xs font-medium">
              Cumplido
            </span>
          )}
        </div>
        <div className="max-w-md space-y-1 pt-1">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-linea">
            <div
              className="h-full rounded-full bg-oxford"
              style={{ width: `${avance ?? 0}%` }}
            />
          </div>
          <p className="text-sm">
            <span className="text-tenue">{esHitos ? "Medición: " : "Valor / meta: "}</span>
            <span className="font-medium">{resumenMedicionKr(krCompleto)}</span>
            <span className="text-tenue"> · </span>
            <span className="font-medium">Avance hacia la meta: {textoAvance(krCompleto)}</span>
          </p>
          {!esHitos && esDescendente(krCompleto) && (
            <p className="text-xs text-tenue">
              Métrica descendente: arrancó en{" "}
              {formatValor(krCompleto.valor_inicial, krCompleto.tipo_medicion)} y el
              objetivo es bajarla.
            </p>
          )}
        </div>
        {krCompleto.cliente_asociado && (
          <p className="text-sm text-tenue">
            Cliente: {krCompleto.cliente_asociado}
          </p>
        )}
        {okrTrim?.responsable && (
          <p className="text-sm text-tenue">
            Responsable: {okrTrim.responsable}
          </p>
        )}
      </div>

      {alerta && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-700 dark:text-red-400">
          <p className="font-semibold">⚠ Alerta de rentabilidad</p>
          <p>
            Este KR se dio por cumplido, pero el margen real cargado desde
            SOLOP ({krCompleto.margen_actual_pct}%) está por debajo del margen
            esperado ({krCompleto.margen_utilidad_esperado}%). Puede ser scope
            creep — revisar con el líder de cuenta.
          </p>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div className="space-y-6">
          <div className="space-y-3 rounded-lg border border-linea p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Tendencia</h3>
              {krCompleto.tipo_medicion !== "hitos" && (
                <p className="text-xs text-tenue">
                  Meta: {formatValor(krCompleto.valor_meta, krCompleto.tipo_medicion)}
                </p>
              )}
            </div>
            {krCompleto.tipo_medicion === "hitos" ? (
              <HitosList krId={krCompleto.id} hitos={krCompleto.hitos_kr} />
            ) : (
              <TrendChart
                checkIns={historial}
                valorMeta={krCompleto.valor_meta}
                valorInicial={krCompleto.valor_inicial}
              />
            )}
          </div>

          <div className="rounded-lg border border-linea p-4">
            <IniciativasPanel
              krId={krCompleto.id}
              iniciativas={krCompleto.iniciativas ?? []}
              responsablePorDefecto={okrTrim?.responsable}
            />
          </div>

          <div className="rounded-lg border border-linea p-4">
            <h3 className="mb-3 text-sm font-semibold">Historial de ediciones</h3>
            <HistorialLista cambios={cambios} />
          </div>

          <div className="rounded-lg border border-linea p-4">
            <h3 className="mb-3 text-sm font-semibold">Historial de check-ins</h3>
            {historial.length === 0 ? (
              <p className="text-sm text-tenue">Sin check-ins todavía.</p>
            ) : (
              <ul className="divide-y divide-linea">
                {[...historial].reverse().map((c) => (
                  <li key={c.id} className="flex items-start justify-between gap-3 py-2">
                    <div>
                      <p className="text-sm">
                        <span className="font-medium">{c.usuario}</span>{" "}
                        <span className="text-tenue">
                          {textoCheckIn(c.valor_registrado, krCompleto.tipo_medicion)}
                        </span>
                      </p>
                      {c.comentario_bloqueos && (
                        <p className="text-xs text-tenue">{c.comentario_bloqueos}</p>
                      )}
                      {corregible?.id === c.id && (
                        <div className="mt-1">
                          <CheckInAcciones checkIn={c} restaura={restaura} />
                        </div>
                      )}
                    </div>
                    <div className="flex flex-col items-end gap-1 whitespace-nowrap">
                      <SemaforoBadge estado={c.estado_semaforo} compact />
                      <span className="text-xs text-tenue">
                        {new Date(c.creado_at).toLocaleDateString("es-AR")}
                        {c.editado_at && " · editado"}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="space-y-6">
          <CheckInForm
            krId={krCompleto.id}
            valorActual={krCompleto.valor_actual}
            esHitos={esHitos}
          />
          <MargenForm
            krId={krCompleto.id}
            margenActual={krCompleto.margen_actual_pct}
            margenEsperado={krCompleto.margen_utilidad_esperado}
          />
        </div>
      </div>
    </div>
  );
}
