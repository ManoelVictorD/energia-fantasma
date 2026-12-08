import { describe, expect, it } from "vitest";
import {
  classifyInstant,
  costBRL,
  DEFAULT_TARIFF_BRL_PER_KWH,
  formatBRL,
  formatKwh,
  kwhFromWatts,
  OutletAccumulator,
  rankVampires,
  savingsReport,
  StandbyTracker,
  TARIFF_SOURCE,
  validateReading,
  validateTariff,
} from "./energyMath";

describe("kwhFromWatts / costBRL", () => {
  it("100 W por 10 h = 1 kWh", () => {
    expect(kwhFromWatts(100, 10)).toBeCloseTo(1, 10);
  });
  it("custo: 1 kWh a R$ 0,85 = R$ 0,85", () => {
    expect(costBRL(1, 0.85)).toBeCloseTo(0.85, 10);
  });
  it("rejeita valores negativos e não-finitos (nunca NaN no painel)", () => {
    expect(kwhFromWatts(-5, 10)).toBe(0);
    expect(kwhFromWatts(100, -1)).toBe(0);
    expect(kwhFromWatts(Number.NaN, 10)).toBe(0);
    expect(costBRL(Number.NaN, 0.85)).toBe(0);
    expect(costBRL(10, Number.POSITIVE_INFINITY)).toBe(0);
  });
  it("tarifa padrão é 0,85 com fonte ANEEL citada", () => {
    expect(DEFAULT_TARIFF_BRL_PER_KWH).toBe(0.85);
    expect(TARIFF_SOURCE).toContain("ANEEL");
  });
  it("formatBRL usa pt-BR", () => {
    expect(formatBRL(12.9)).toContain("12,90");
    expect(formatBRL(Number.NaN)).toBe("R$ 0,00");
    expect(formatKwh(1.5)).toContain("1,50");
  });
});

describe("validateTariff (adversário)", () => {
  it("aceita número e string com vírgula", () => {
    expect(validateTariff(0.85)).toEqual({ ok: true, value: 0.85 });
    expect(validateTariff("0,95")).toEqual({ ok: true, value: 0.95 });
    expect(validateTariff("1.10")).toEqual({ ok: true, value: 1.1 });
  });
  it("rejeita tarifa negativa, zero, NaN, infinito e texto", () => {
    expect(validateTariff(-0.5).ok).toBe(false);
    expect(validateTariff(0).ok).toBe(false);
    expect(validateTariff(Number.NaN).ok).toBe(false);
    expect(validateTariff(Number.POSITIVE_INFINITY).ok).toBe(false);
    expect(validateTariff("grátis").ok).toBe(false);
    expect(validateTariff("").ok).toBe(false);
    expect(validateTariff(null).ok).toBe(false);
    expect(validateTariff(undefined).ok).toBe(false);
    expect(validateTariff({}).ok).toBe(false);
  });
  it("rejeita tarifa absurda (> R$ 10/kWh) e aceita o teto", () => {
    expect(validateTariff(999).ok).toBe(false);
    expect(validateTariff(10)).toEqual({ ok: true, value: 10 });
    expect(validateTariff(0.01)).toEqual({ ok: true, value: 0.01 });
  });
});

describe("validateReading (adversário — dado de sensor malformado)", () => {
  const known = new Set(["tv", "videogame"]);
  it("aceita leitura válida", () => {
    const r = validateReading(
      { tomadaId: "tv", potenciaW: 95, tensaoV: 127, correnteA: 0.75, ts: "2026-12-08T02:00:00.000Z" },
      known,
    );
    expect(r.ok).toBe(true);
  });
  it("aceita leitura mínima (só campos obrigatórios)", () => {
    expect(
      validateReading({ tomadaId: "tv", potenciaW: 0, ts: "2026-12-08T02:00:00.000Z" }, known).ok,
    ).toBe(true);
  });
  it("rejeita potência negativa, absurda, NaN e string", () => {
    const base = { tomadaId: "tv", ts: "2026-12-08T02:00:00.000Z" };
    expect(validateReading({ ...base, potenciaW: -1 }, known).ok).toBe(false);
    expect(validateReading({ ...base, potenciaW: 99999 }, known).ok).toBe(false);
    expect(validateReading({ ...base, potenciaW: Number.NaN }, known).ok).toBe(false);
    expect(validateReading({ ...base, potenciaW: "95" }, known).ok).toBe(false);
    expect(validateReading({ ...base }, known).ok).toBe(false);
  });
  it("rejeita tomada desconhecida, ts inválido e tipos errados", () => {
    expect(
      validateReading({ tomadaId: "forno", potenciaW: 10, ts: "2026-12-08T02:00:00.000Z" }, known)
        .ok,
    ).toBe(false);
    expect(
      validateReading({ tomadaId: "tv", potenciaW: 10, ts: "ontem" }, known).ok,
    ).toBe(false);
    expect(validateReading(null, known).ok).toBe(false);
    expect(validateReading("texto", known).ok).toBe(false);
    expect(validateReading([], known).ok).toBe(false);
    expect(
      validateReading({ tomadaId: "tv", potenciaW: 10, tensaoV: 9999, ts: "2026-12-08T02:00:00.000Z" }, known)
        .ok,
    ).toBe(false);
    expect(
      validateReading({ tomadaId: "tv", potenciaW: 10, correnteA: -2, ts: "2026-12-08T02:00:00.000Z" }, known)
        .ok,
    ).toBe(false);
  });
});

describe("classifyInstant + StandbyTracker", () => {
  it("classifica desligado / standby / ligado", () => {
    expect(classifyInstant(0)).toBe("desligado");
    expect(classifyInstant(0.4)).toBe("desligado");
    expect(classifyInstant(0.5)).toBe("standby");
    expect(classifyInstant(11)).toBe("standby");
    expect(classifyInstant(15)).toBe("standby");
    expect(classifyInstant(15.1)).toBe("ligado");
    expect(classifyInstant(1200)).toBe("ligado");
    expect(classifyInstant(Number.NaN)).toBe("desligado");
    expect(classifyInstant(-3)).toBe("desligado");
  });
  it("só confirma standby após o tempo sustentado (tempo virtual)", () => {
    let now = 0;
    const tracker = new StandbyTracker(10 * 60 * 1000, () => now);
    expect(tracker.observe(11).state).toBe("desligado");
    now += 9 * 60 * 1000;
    expect(tracker.observe(11).state).toBe("desligado");
    now += 60 * 1000;
    const r = tracker.observe(11);
    expect(r.state).toBe("standby");
    expect(r.transition).toContain("standby sustentado");
  });
  it("pico curto na banda não vira standby; sair da banda reseta", () => {
    let now = 0;
    const tracker = new StandbyTracker(10 * 60 * 1000, () => now);
    tracker.observe(11);
    now += 5 * 60 * 1000;
    tracker.observe(0); // desligou antes de confirmar
    now += 5 * 60 * 1000;
    expect(tracker.observe(11).state).toBe("desligado");
  });
  it("standby sai com histerese quando liga de verdade", () => {
    let now = 0;
    const tracker = new StandbyTracker(1000, () => now);
    tracker.observe(11);
    now += 2000;
    expect(tracker.observe(11).state).toBe("standby");
    // 16 W ainda é standby (histerese: só sai acima de 18 W).
    expect(tracker.observe(16).state).toBe("standby");
    expect(tracker.observe(95).state).toBe("ligado");
  });
});

describe("OutletAccumulator", () => {
  it("acumula energia por intervalo e separa standby de ativo", () => {
    const acc = new OutletAccumulator();
    const t0 = Date.parse("2026-12-08T00:00:00.000Z");
    acc.addSample(1000, t0);
    acc.addSample(1000, t0 + 3_600_000); // 1 h a 1000 W = 1 kWh ativo
    acc.addSample(10, t0 + 7_200_000); // 1 h a 10 W = 0,01 kWh standby
    const t = acc.totals();
    expect(t.totalKwh).toBeCloseTo(1.01, 10);
    expect(t.activeKwh).toBeCloseTo(1, 10);
    expect(t.standbyKwh).toBeCloseTo(0.01, 10);
  });
  it("ignora amostra fora de ordem e intervalo absurdo (nunca infla o custo)", () => {
    const acc = new OutletAccumulator();
    const t0 = Date.parse("2026-12-08T00:00:00.000Z");
    acc.addSample(1000, t0);
    acc.addSample(1000, t0 - 1000); // fora de ordem
    acc.addSample(1000, t0 + 2 * 3_600_000); // intervalo de 2 h > teto de 1 h
    expect(acc.totals().totalKwh).toBe(0);
  });
  it("ignora potência inválida", () => {
    const acc = new OutletAccumulator();
    const t0 = Date.parse("2026-12-08T00:00:00.000Z");
    acc.addSample(1000, t0);
    acc.addSample(-50, t0 + 3_600_000);
    expect(acc.totals().totalKwh).toBe(0);
  });
});

describe("rankVampires", () => {
  it("ordena pelo maior custo mensal e soma 100% de participação", () => {
    const rank = rankVampires(
      [
        { tomadaId: "tv", nome: "TV", standbyW: 1.2, standbyHoursPerDay: 19 },
        { tomadaId: "vg", nome: "Videogame", standbyW: 11, standbyHoursPerDay: 22 },
        { tomadaId: "gel", nome: "Geladeira", standbyW: 0, standbyHoursPerDay: 0, sempreLigada: true },
      ],
      0.85,
    );
    expect(rank).toHaveLength(2); // geladeira não é vampiro
    expect(rank[0].tomadaId).toBe("vg");
    expect(rank[0].custoMes).toBeCloseTo(11 * 22 * 30 * 0.85 / 1000, 2);
    const total = rank.reduce((a, r) => a + r.participacaoPct, 0);
    expect(total).toBeCloseTo(100, 6);
  });
  it("lista vazia não quebra", () => {
    expect(rankVampires([], 0.85)).toEqual([]);
  });
});

describe("savingsReport", () => {
  const outlets = [
    { tomadaId: "tv", nome: "TV", standbyW: 1.2, standbyHoursPerDay: 19 },
    { tomadaId: "vg", nome: "Videogame", standbyW: 11, standbyHoursPerDay: 22 },
  ];
  it("tem 4 cenários e a régua economiza mais que a noite", () => {
    const rep = savingsReport(outlets, 0.85);
    expect(rep.cenarios).toHaveLength(4);
    const noite = rep.cenarios.find((c) => c.id === "noite")!;
    const regua = rep.cenarios.find((c) => c.id === "regua")!;
    expect(regua.reaisMes).toBeGreaterThan(noite.reaisMes);
    expect(regua.reaisMes).toBeCloseTo(rep.totalReaisMes, 2);
    expect(noite.reaisMes).toBeCloseTo(rep.totalReaisMes / 3, 2); // 8h de 24h
    expect(rep.totalReaisAno).toBeCloseTo(rep.totalReaisMes * 12, 1); // arredondamento de centavos
  });
  it("sem vampiros, economia é zero (nunca número inventado)", () => {
    const rep = savingsReport([], 0.85);
    expect(rep.totalReaisMes).toBe(0);
    expect(rep.cenarios.every((c) => c.reaisMes === 0)).toBe(true);
  });
});
