import { describe, expect, it } from "vitest";
import { OUTLET_PROFILES, phantomTotals } from "./profiles";
import { Simulator, VALID_COMMANDS } from "./simulator";

describe("perfis das tomadas (dados sintéticos documentados)", () => {
  it("tem 6 tomadas, uma sempre ligada (geladeira, não é vampiro)", () => {
    expect(OUTLET_PROFILES).toHaveLength(6);
    expect(OUTLET_PROFILES.filter((p) => p.sempreLigada)).toHaveLength(1);
    expect(OUTLET_PROFILES.find((p) => p.tomadaId === "geladeira")?.sempreLigada).toBe(true);
  });
  it("o videogame é o maior vampiro; o fantasma total é ~15 kWh/mês", () => {
    const totals = phantomTotals(0.85);
    // Soma manual: 1,2×19 + 11×22 + 8,5×18 + 3,2×23,75 + 0,6×21 = 506,4 Wh/dia
    expect(totals.kwhMes).toBeCloseTo(15.19, 1);
    expect(totals.reaisMes).toBeCloseTo(12.91, 1);
    const vg = OUTLET_PROFILES.find((p) => p.tomadaId === "videogame")!;
    expect(vg.standbyW).toBeGreaterThan(10);
  });
});

describe("Simulator", () => {
  it("publica telemetria válida para todas as tomadas no cenário normal", () => {
    const published: Array<{ topic: string; payload: string }> = [];
    const sim = new Simulator({
      scenario: "normal",
      startHour: 20, // 20h: TV, videogame e decodificador em uso
      now: () => Date.parse("2026-12-08T20:00:00.000Z"),
      publish: (topic, payload) => published.push({ topic, payload }),
    });
    const t = sim.readOnce();
    expect(t.tomadas).toHaveLength(6);
    expect(t.potenciaTotalW).toBeGreaterThan(100); // aparelhos ligados + geladeira
    const tv = t.tomadas.find((x) => x.tomadaId === "tv-sala")!;
    expect(tv.estado).toBe("ligado");
    expect(tv.potenciaW).toBeGreaterThan(50);
    expect(published.some((p) => p.topic === "energia-fantasma/telemetria")).toBe(true);
  });
  it("cenário noite: tudo em standby, só a geladeira ligada", () => {
    const sim = new Simulator({
      scenario: "noite",
      startHour: 3,
      now: () => Date.parse("2026-12-08T03:00:00.000Z"),
    });
    const t = sim.readOnce();
    const vampiros = t.tomadas.filter((x) => x.tomadaId !== "geladeira");
    expect(vampiros.every((x) => x.potenciaW <= 15)).toBe(true);
    expect(t.standbyTotalW).toBeGreaterThan(20); // ~24 W de fantasma
    expect(t.standbyTotalW).toBeLessThan(40);
  });
  it("cenário férias: tudo desligado, só a geladeira consome", () => {
    const sim = new Simulator({
      scenario: "ferias",
      startHour: 12,
      now: () => Date.parse("2026-12-08T12:00:00.000Z"),
    });
    const t = sim.readOnce();
    const vampiros = t.tomadas.filter((x) => x.tomadaId !== "geladeira");
    expect(vampiros.every((x) => x.potenciaW === 0)).toBe(true);
    expect(t.potenciaTotalW).toBeGreaterThan(0); // geladeira
  });
  it("cenário sensor-fault: a tomada com falha NÃO entra na telemetria e gera evento", () => {
    const sim = new Simulator({
      scenario: "sensor-fault",
      startHour: 20,
      now: () => Date.parse("2026-12-08T20:00:00.000Z"),
    });
    const t = sim.readOnce();
    expect(t.tomadas.some((x) => x.tomadaId === "videogame")).toBe(false);
    expect(t.tomadas.every((x) => x.potenciaW >= 0)).toBe(true);
    expect(sim.events.some((e) => e.tipo === "falha")).toBe(true);
  });
  it("standby sustentado gera evento (demonstração acelerada)", () => {
    let now = Date.parse("2026-12-08T03:00:00.000Z");
    const sim = new Simulator({
      scenario: "noite",
      startHour: 3,
      now: () => now,
    });
    for (let i = 0; i < 8; i++) {
      now += 2000;
      sim.readOnce();
    }
    expect(sim.events.some((e) => e.tipo === "standby")).toBe(true);
  });
  it("comandos válidos mudam o cenário; comando desconhecido não muda nada", () => {
    const sim = new Simulator({ scenario: "normal", now: () => 0 });
    expect(VALID_COMMANDS.has("modo_noite")).toBe(true);
    expect(sim.handleCommand("modo_noite")).toContain("noite");
    expect(sim.currentScenario).toBe("noite");
    expect(sim.handleCommand("abrir_tudo")).toContain("desconhecida");
    expect(sim.currentScenario).toBe("noite");
    sim.handleCommand("modo_ferias");
    expect(sim.currentScenario).toBe("ferias");
    sim.handleCommand("modo_normal");
    expect(sim.currentScenario).toBe("normal");
  });
  it("leituras são determinísticas (mesmo tick, mesma potência)", () => {
    const mk = () =>
      new Simulator({ scenario: "normal", startHour: 20, now: () => Date.parse("2026-12-08T20:00:00.000Z") });
    const a = mk();
    const b = mk();
    expect(a.readOnce()).toEqual(b.readOnce());
  });
});
