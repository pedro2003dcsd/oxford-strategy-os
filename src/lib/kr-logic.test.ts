import { describe, expect, it } from "vitest";
import {
  numerarKrsPorObjetivo,
  ordenarKrsPorNumero,
  pctHitosCumplidos,
  progresoPct,
  resumenMedicionKr,
  textoCheckIn,
} from "./kr-logic";

const porcentaje = {
  tipo_medicion: "porcentaje" as const,
  valor_inicial: 20,
  valor_meta: 80,
  valor_actual: 60,
  hitos_kr: [],
};

describe("medición y avance de KR", () => {
  it("distingue valor registrado del recorrido desde el punto inicial", () => {
    expect(resumenMedicionKr(porcentaje)).toBe("60% / 80%");
    expect(progresoPct(porcentaje)).toBe(67);
  });

  it("conserva la regla para una meta descendente", () => {
    expect(progresoPct({ ...porcentaje, tipo_medicion: "numerico", valor_inicial: 45, valor_meta: 25, valor_actual: 35 })).toBe(50);
  });

  it("limita el recorrido entre cero y cien", () => {
    expect(progresoPct({ ...porcentaje, valor_actual: 10 })).toBe(0);
    expect(progresoPct({ ...porcentaje, valor_actual: 90 })).toBe(100);
  });

  it("conserva la regla para punto inicial igual a la meta", () => {
    expect(progresoPct({ ...porcentaje, valor_inicial: 80, valor_actual: 80 })).toBe(100);
    expect(progresoPct({ ...porcentaje, valor_inicial: 80 })).toBe(0);
  });

  it("calcula hitos desde la lista, sin usar el valor numérico guardado", () => {
    const kr = { ...porcentaje, tipo_medicion: "hitos" as const, valor_actual: 100,
      hitos_kr: [{ cumplido: true }, { cumplido: false }, { cumplido: false }] };
    expect(resumenMedicionKr(kr)).toBe("1 / 3 hitos cumplidos");
    expect(progresoPct(kr)).toBe(33);
    expect(progresoPct({ ...kr, hitos_kr: [] })).toBe(0);
    expect(progresoPct({ ...kr, hitos_kr: [{ cumplido: true }] })).toBe(100);
  });

  it("numérico: misma fórmula de recorrido y lectura sin unidad", () => {
    const kr = { ...porcentaje, tipo_medicion: "numerico" as const, valor_inicial: 0, valor_meta: 40, valor_actual: 10 };
    expect(resumenMedicionKr(kr)).toBe("10 / 40");
    expect(progresoPct(kr)).toBe(25);
  });

  it("monetario: formato en pesos y recorrido desde el punto inicial", () => {
    const kr = { ...porcentaje, tipo_medicion: "moneda" as const, valor_inicial: 1_000_000, valor_meta: 3_000_000, valor_actual: 1_500_000 };
    expect(resumenMedicionKr(kr)).toMatch(/1\.500\.000 \/ .*3\.000\.000/);
    expect(progresoPct(kr)).toBe(25);
  });

  it("descendente: pasarse de la meta queda en 100 y empeorar en 0", () => {
    const kr = { ...porcentaje, tipo_medicion: "numerico" as const, valor_inicial: 45, valor_meta: 25 };
    expect(progresoPct({ ...kr, valor_actual: 20 })).toBe(100);
    expect(progresoPct({ ...kr, valor_actual: 50 })).toBe(0);
    expect(progresoPct({ ...kr, valor_actual: 45 })).toBe(0);
    expect(progresoPct({ ...kr, valor_actual: 25 })).toBe(100);
  });

  it("hitos: el valor guardado por un check-in viejo no infla el avance", () => {
    // Caso real del bug: meta guardada 3 (o 1) y valor_actual 33 del check-in
    // express. La fórmula numérica daba 100%; la lista dice 1 de 3.
    const kr = { tipo_medicion: "hitos" as const, valor_inicial: 0, valor_meta: 3, valor_actual: 33,
      hitos_kr: [{ cumplido: true }, { cumplido: false }, { cumplido: false }] };
    expect(progresoPct(kr)).toBe(33);
    expect(progresoPct({ ...kr, valor_meta: 1 })).toBe(33);
    expect(resumenMedicionKr({ ...kr, hitos_kr: [] })).toBe("0 / 0 hitos cumplidos");
  });
});

describe("check-ins de KR de hitos", () => {
  it("no interpreta el número guardado en un check-in de hitos", () => {
    expect(textoCheckIn(67, "hitos")).toBe("hizo un check-in");
    expect(textoCheckIn(3, "hitos")).toBe("hizo un check-in");
    expect(textoCheckIn(67, "porcentaje")).toBe("registró 67%");
  });

  it("calcula el % de hitos cumplidos", () => {
    expect(pctHitosCumplidos([])).toBe(0);
    expect(pctHitosCumplidos([{ cumplido: true }, { cumplido: true }, { cumplido: false }])).toBe(67);
  });
});

describe("orden de los KR dentro de un objetivo", () => {
  it("lista por número aunque la consulta los traiga en otro orden", () => {
    const krs = [
      { id: "c", okr_trimestral_id: "o", created_at: "2026-03-01" },
      { id: "a", okr_trimestral_id: "o", created_at: "2026-01-01" },
      { id: "b", okr_trimestral_id: "o", created_at: "2026-02-01" },
    ];
    const numero = numerarKrsPorObjetivo(krs);
    expect(ordenarKrsPorNumero(krs, numero).map((k) => k.id)).toEqual(["a", "b", "c"]);
  });
});
