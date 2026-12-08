import { createClient } from "@/lib/supabase/server";
import type { HitoKr, KeyResult, ProyectoSolop } from "@/lib/types";
import { SolopClient } from "@/components/SolopClient";
import type { ConteoCheckIns } from "@/lib/kr-logic";

export default async function SolopPage() {
  const supabase = await createClient();

  // Los hitos viajan con el KR: el avance de un KR de hitos sale de su lista,
  // igual que en el Dashboard, Alineación y Colaborativos.
  const [{ data: proyectos, error }, { data: krs }] = await Promise.all([
    supabase.from("proyectos_solop").select("*").order("cliente"),
    supabase.from("key_results").select("*, hitos_kr ( * ), check_ins ( count )").order("titulo"),
  ]);

  if (error) {
    return (
      <p className="text-sm text-red-600">
        No se pudo cargar la Torre de Control: {error.message}
      </p>
    );
  }

  return (
    <SolopClient
      proyectos={(proyectos ?? []) as ProyectoSolop[]}
      krs={(krs ?? []) as (KeyResult & { hitos_kr: HitoKr[] } & ConteoCheckIns)[]}
    />
  );
}
