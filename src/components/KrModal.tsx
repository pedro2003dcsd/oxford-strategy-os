"use client";

import { useState } from "react";
import { useActionState } from "react";
import { createPortal } from "react-dom";
import clsx from "clsx";
import {
  createKeyResult,
  updateKeyResult,
  type FormActionState,
} from "@/app/(protected)/okrs/actions";
import { TIPOS_MEDICION } from "@/lib/types";
import { formatearParaInput } from "@/lib/numeros";
import { totalCheckIns, type ConteoCheckIns } from "@/lib/kr-logic";
import type {
  Cliente,
  HitoKr,
  KeyResult,
  OkrTrimestral,
  TipoMedicion,
} from "@/lib/types";

const inputClass =
  "w-full rounded-md border border-linea bg-panel px-2 py-1.5 text-sm";
const labelClass = "text-xs font-medium text-tenue";

const TIPO_LABELS: Record<TipoMedicion, string> = {
  porcentaje: "% Porcentaje",
  moneda: "$ Moneda",
  numerico: "# Numérico",
  hitos: "☑ Hitos",
};

type HitoRow = { id: string | null; titulo: string; key: number };

/** Objetivos agrupados por área, para que el desplegable se pueda recorrer
 * con la vista en vez de leyendo nueve títulos largos seguidos. */
function agruparPorArea(okrs: OkrTrimestral[]): [string, OkrTrimestral[]][] {
  const porArea = new Map<string, OkrTrimestral[]>();
  for (const o of okrs) {
    if (!porArea.has(o.area)) porArea.set(o.area, []);
    porArea.get(o.area)!.push(o);
  }
  return [...porArea.entries()].sort((a, b) => a[0].localeCompare(b[0], "es"));
}

export function KrModal({
  okrsTrimestrales,
  okrFijo,
  clientes = [],
  kr,
  hitos,
  triggerLabel,
  triggerClassName,
}: {
  okrsTrimestrales?: OkrTrimestral[];
  /** Cuando el alta sale de la fila de un objetivo, no hay nada que elegir. */
  okrFijo?: OkrTrimestral;
  clientes?: Cliente[];
  /** El conteo de check-ins es opcional: si viene y es 0, el valor actual
   * es el 0 por defecto y no se muestra como medición. */
  kr?: KeyResult & Partial<ConteoCheckIns>;
  hitos?: HitoKr[];
  triggerLabel: string;
  triggerClassName: string;
}) {
  const isEdit = !!kr;
  const [open, setOpen] = useState(false);
  const [tipo, setTipo] = useState<TipoMedicion>(kr?.tipo_medicion ?? "porcentaje");
  const tipoInicial = kr?.tipo_medicion ?? "porcentaje";
  const [clienteId, setClienteId] = useState(kr?.cliente_id ?? "");
  const [hitoRows, setHitoRows] = useState<HitoRow[]>([]);
  const [nextKey, setNextKey] = useState(0);

  function openModal() {
    const base = (hitos ?? [])
      .slice()
      .sort((a, b) => a.orden - b.orden)
      .map((h, i) => ({ id: h.id, titulo: h.titulo, key: i }));
    setHitoRows(base);
    setNextKey(base.length);
    setTipo(kr?.tipo_medicion ?? "porcentaje");
    setClienteId(kr?.cliente_id ?? "");
    setOpen(true);
  }

  const action = isEdit ? updateKeyResult.bind(null, kr.id) : createKeyResult;
  const [state, formAction, pending] = useActionState<FormActionState, FormData>(
    async (prev, formData) => {
      const result = await action(prev, formData);
      if (!result?.error) setOpen(false);
      return result;
    },
    undefined
  );

  return (
    <>
      <button type="button" onClick={openModal} className={triggerClassName}>
        {triggerLabel}
      </button>
      {/* Portal a document.body: el `world` del mapa está transformado y sería
          el containing block de un `position: fixed` descendiente. Con el
          portal el overlay es siempre relativo al viewport. */}
      {open && createPortal(
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          // Aunque el portal vive en document.body, los eventos de React
          // propagan por el árbol: este overlay es hijo de una fila de KR
          // (onClick → seleccionarKr) dentro de una tarjeta del mapa
          // (onPointerDown → drag/pan). Cortamos pointerdown y click acá para
          // que la interacción del modal no toque el mapa; el backdrop sigue
          // cerrando porque se resuelve en este mismo nodo.
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-linea bg-panel p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold">
                {isEdit ? "Editar Key Result" : "Nuevo Key Result"}
              </h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-md p-1 text-tenue hover:text-foreground"
                aria-label="Cerrar"
              >
                ✕
              </button>
            </div>

            <form action={formAction} className="space-y-3">
              {!isEdit && !okrFijo && (
                <div className="space-y-1">
                  <label className={labelClass}>OKR trimestral</label>
                  {/* Agrupado por área y con la marca de colaborativo. Antes
                      era una lista plana de nueve títulos largos: alguien
                      buscó su objetivo colaborativo, lo tuvo primero en la
                      lista y no lo reconoció, porque nada lo distinguía. */}
                  <select
                    name="okr_trimestral_id"
                    required
                    className={inputClass}
                    defaultValue=""
                  >
                    <option value="" disabled>
                      Elegí un OKR trimestral
                    </option>
                    {agruparPorArea(okrsTrimestrales ?? []).map(([area, lista]) => (
                      <optgroup
                        key={area}
                        label={area}
                        className="bg-panel font-semibold text-tenue"
                      >
                        {lista.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.es_colaborativo ? "🤝 " : ""}
                            {o.titulo} ({o.trimestre} {o.anio})
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>
              )}

              {okrFijo && (
                <input type="hidden" name="okr_trimestral_id" value={okrFijo.id} />
              )}

              <div className="space-y-1">
                <label className={labelClass}>Título del KR</label>
                <input
                  name="titulo"
                  required
                  defaultValue={kr?.titulo ?? ""}
                  className={inputClass}
                />
              </div>

              <div className="space-y-1">
                <label className={labelClass}>Tipo de medición</label>
                <div className="flex flex-wrap gap-1 rounded-lg bg-linea/60 p-1">
                  {TIPOS_MEDICION.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTipo(t)}
                      className={clsx(
                        "rounded-md px-2.5 py-1 text-xs font-medium transition",
                        tipo === t
                          ? "bg-panel text-foreground shadow-sm  "
                          : "text-tenue hover:text-foreground"
                      )}
                    >
                      {TIPO_LABELS[t]}
                    </button>
                  ))}
                </div>
                <input type="hidden" name="tipo_medicion" value={tipo} />
              </div>

              {tipo !== "hitos" ? (
                <div className="grid grid-cols-3 gap-2">
                  <div className="space-y-1">
                    <label className={labelClass}>Valor inicial</label>
                    <input
                      name="valor_inicial"
                      type="text"
                      inputMode="decimal"
                      defaultValue={formatearParaInput(kr?.valor_inicial ?? 0, tipoInicial)}
                      className={inputClass}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className={labelClass}>Meta</label>
                    <input
                      name="valor_meta"
                      type="text"
                      inputMode="decimal"
                      required
                      defaultValue={kr ? formatearParaInput(kr.valor_meta, tipoInicial) : ""}
                      className={inputClass}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className={labelClass}>Valor actual</label>
                    <input
                      type="number"
                      disabled
                      value={
                        kr?.check_ins && totalCheckIns({ check_ins: kr.check_ins }) === 0
                          ? ""
                          : (kr?.valor_actual ?? 0)
                      }
                      placeholder="Sin medición"
                      title="Se actualiza con cada check-in"
                      className={clsx(inputClass, "opacity-50")}
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <label className={labelClass}>Checklist de hitos</label>
                  {hitoRows.map((row, i) => (
                    <div key={row.key} className="flex items-center gap-2">
                      <input type="hidden" name="hito_id" value={row.id ?? ""} />
                      <input
                        name="hito_titulo"
                        defaultValue={row.titulo}
                        placeholder={`Hito ${i + 1}`}
                        className={inputClass}
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setHitoRows((rows) => rows.filter((r) => r.key !== row.key))
                        }
                        className="shrink-0 rounded-md px-2 py-1 text-sm text-tenue hover:text-red-600"
                        aria-label="Eliminar hito"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setHitoRows((rows) => [
                        ...rows,
                        { id: null, titulo: "", key: nextKey },
                      ]);
                      setNextKey((k) => k + 1);
                    }}
                    className="rounded-md border border-dashed border-linea-fuerte px-3 py-1.5 text-xs font-medium text-tenue hover:border-oxford/50 hover:text-foreground border-linea"
                  >
                    + Agregar hito
                  </button>
                </div>
              )}

              <div className="space-y-2">
                <div className="space-y-1">
                  <label className={labelClass}>Cliente asociado (opcional)</label>
                  {/* Desplegable y no texto libre: con el trigger que resuelve
                      el cliente por nombre, un "Bati" tipeado acá creaba una
                      cuenta nueva en silencio. */}
                  <select
                    name="cliente_id"
                    value={clienteId}
                    onChange={(e) => setClienteId(e.target.value)}
                    className={inputClass}
                  >
                    <option value="">Sin cliente asociado</option>
                    {clientes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nombre}
                      </option>
                    ))}
                  </select>
                </div>

                {/* El margen esperado es de rentabilidad de cuenta. En un KR
                    sin cliente no significa nada, y mostrarlo siempre con un
                    65 por defecto se leía como si fuera la meta del KR. */}
                {clienteId && (
                  <div className="space-y-1">
                    <label className={labelClass}>
                      Margen esperado de la cuenta (%)
                    </label>
                    <input
                      name="margen_utilidad_esperado"
                      type="number"
                      step="any"
                      defaultValue={kr?.margen_utilidad_esperado ?? 65}
                      className={inputClass}
                    />
                    <p className="text-xs text-tenue">
                      Es la rentabilidad esperada del cliente, no la meta de
                      este Key Result.
                    </p>
                  </div>
                )}
              </div>

              {state?.error && <p className="text-sm text-red-600">{state.error}</p>}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded-md border border-linea px-3 py-1.5 text-sm font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={pending}
                  className="rounded-md bg-oxford px-3 py-1.5 text-sm font-medium text-white transition hover:bg-oxford-fuerte disabled:opacity-50"
                >
                  {pending
                    ? "Guardando…"
                    : isEdit
                      ? "Guardar cambios"
                      : "Crear Key Result"}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
