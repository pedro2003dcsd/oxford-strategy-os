import { describe, expect, it } from "vitest";
import { progresoPct, resumenMedicionKr } from "./kr-logic";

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
});
