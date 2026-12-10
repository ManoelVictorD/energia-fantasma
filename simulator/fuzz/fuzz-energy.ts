// fuzz-energy.ts — fuzzing da validação de leituras de sensor (A46, baseline v2.9).
//
// Entrada NÃO CONFIÁVEL: leituras de tomada vindas de fora (MQTT, HTTP,
// arquivo) e tarifas digitadas no painel. A propriedade prova que
// `validateReading` / `validateTariff` nunca lançam exceção, para QUALQUER
// valor JSON, e que leituras aceitas respeitam as faixas documentadas em
// `src/energyMath.ts` (potência 0–10000 W, tarifa 0,01–10 R$/kWh); as funções
// de cálculo e formatação nunca devolvem NaN nem lançam exceção.
// Erros de validação documentados: leitura fora do formato ou da faixa
// devolve `{ ok: false, error }` com mensagem em pt-BR — nunca exceção.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  costBRL,
  formatBRL,
  formatKwh,
  kwhFromWatts,
  validateReading,
  validateTariff,
} from "../src/energyMath";

const RUNS = Number(
  (
    globalThis as {
      process?: { env?: Record<string, string | undefined> };
    }
  ).process?.env?.["FUZZ_RUNS"] ?? 1000,
);

const KNOWN_IDS = new Set(["T1", "T2"]);

describe("fuzzing da validação de leituras (A46)", () => {
  it("validateReading nunca lança e só aceita leituras dentro das faixas", () => {
    fc.assert(
      fc.property(fc.jsonValue(), (raw) => {
        const result = validateReading(raw);
        if (result.ok) {
          expect(typeof result.reading.tomadaId).toBe("string");
          expect(result.reading.tomadaId.length).toBeGreaterThanOrEqual(1);
          expect(result.reading.tomadaId.length).toBeLessThanOrEqual(64);
          expect(Number.isFinite(result.reading.potenciaW)).toBe(true);
          expect(result.reading.potenciaW).toBeGreaterThanOrEqual(0);
          expect(result.reading.potenciaW).toBeLessThanOrEqual(10000);
        } else {
          expect(typeof result.error).toBe("string");
          expect(result.error.length).toBeGreaterThan(0);
        }
      }),
      { numRuns: RUNS },
    );
  });

  it("validateReading com ids conhecidos só aceita tomadas conhecidas", () => {
    fc.assert(
      fc.property(fc.jsonValue(), (raw) => {
        const result = validateReading(raw, KNOWN_IDS);
        if (result.ok) {
          expect(KNOWN_IDS.has(result.reading.tomadaId)).toBe(true);
        }
      }),
      { numRuns: RUNS },
    );
  });

  it("validateTariff nunca lança e só aceita tarifas dentro da faixa", () => {
    fc.assert(
      fc.property(fc.jsonValue(), (raw) => {
        const result = validateTariff(raw);
        if (result.ok) {
          expect(result.value).toBeGreaterThanOrEqual(0.01);
          expect(result.value).toBeLessThanOrEqual(10);
        } else {
          expect(typeof result.error).toBe("string");
          expect(result.error.length).toBeGreaterThan(0);
        }
      }),
      { numRuns: RUNS },
    );
  });

  it("cálculos e formatos nunca lançam nem devolvem NaN", () => {
    fc.assert(
      fc.property(
        fc.oneof(
          fc.double({ noNaN: true, min: -1e6, max: 1e6 }),
          fc.constant(Number.NaN),
          fc.constant(Number.POSITIVE_INFINITY),
          fc.constant(Number.NEGATIVE_INFINITY),
        ),
        fc.oneof(
          fc.double({ noNaN: true, min: -1e6, max: 1e6 }),
          fc.constant(Number.NaN),
          fc.constant(Number.POSITIVE_INFINITY),
          fc.constant(Number.NEGATIVE_INFINITY),
        ),
        (a, b) => {
          expect(Number.isNaN(kwhFromWatts(a, b))).toBe(false);
          expect(kwhFromWatts(a, b)).toBeGreaterThanOrEqual(0);
          expect(Number.isNaN(costBRL(a, b))).toBe(false);
          expect(costBRL(a, b)).toBeGreaterThanOrEqual(0);
          expect(typeof formatBRL(a)).toBe("string");
          expect(formatBRL(a).length).toBeGreaterThan(0);
          expect(typeof formatKwh(a)).toBe("string");
          expect(formatKwh(a).length).toBeGreaterThan(0);
        },
      ),
      { numRuns: RUNS },
    );
  });
});
