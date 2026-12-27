// Limitação adaptativa do cliente MQTT (A183, ESP-10) e partição de
// equivalência da tarifa (ISTQB 4.2.1, ESP-14).
// Partições da tarifa, sem sobreposição, incluindo inválidas:
// 1 número na faixa, 2 texto com vírgula, 3 texto com ponto,
// 4 abaixo do mínimo, 5 acima do máximo, 6 texto vazio,
// 7 texto não numérico, 8 tipo errado, 9 não finito. Cobertura: 9 de 9.
import { describe, expect, it } from "vitest";
import { validateTariff } from "./energyMath";
import { LimitacaoAdaptativaMqtt } from "./limitacaoAdaptativa";

describe("limitação adaptativa MQTT (A183)", () => {
  it("sem recusas, tudo passa", () => {
    const lim = new LimitacaoAdaptativaMqtt({ sorteio: () => 0.99 });
    for (let i = 0; i < 20; i += 1) {
      expect(lim.permitirPublicar()).toBe(true);
      lim.registrarAceito();
    }
    expect(lim.contadores()).toEqual({ tentados: 20, aceitos: 20 });
  });

  it("recusa do broker derruba a probabilidade e barra localmente", () => {
    const lim = new LimitacaoAdaptativaMqtt({ sorteio: () => 0.5 });
    expect(lim.permitirPublicar()).toBe(true);
    lim.registrarRecusado();
    expect(lim.probabilidadeAceitar()).toBe(0);
    expect(lim.permitirPublicar()).toBe(false);
  });

  it("janela nova zera os contadores", () => {
    let t = 0;
    const lim = new LimitacaoAdaptativaMqtt({
      janelaMs: 60_000,
      agora: () => t,
      sorteio: () => 0.5,
    });
    lim.permitirPublicar();
    lim.registrarRecusado();
    t = 60_000;
    expect(lim.probabilidadeAceitar()).toBe(1);
    expect(lim.permitirPublicar()).toBe(true);
  });
});

describe("partição de equivalência da tarifa (A183)", () => {
  it("partição 1: número dentro da faixa", () => {
    expect(validateTariff(0.85)).toEqual({ ok: true, value: 0.85 });
  });
  it("partição 2: texto com vírgula decimal", () => {
    expect(validateTariff("0,92")).toEqual({ ok: true, value: 0.92 });
  });
  it("partição 3: texto com ponto decimal", () => {
    expect(validateTariff("1.10")).toEqual({ ok: true, value: 1.1 });
  });
  it("partição 4: abaixo do mínimo, incluindo zero e negativo", () => {
    expect(validateTariff(0).ok).toBe(false);
    expect(validateTariff(-1).ok).toBe(false);
    expect(validateTariff(0.001).ok).toBe(false);
  });
  it("partição 5: acima do máximo", () => {
    expect(validateTariff(10.01).ok).toBe(false);
    expect(validateTariff(999).ok).toBe(false);
  });
  it("partição 6: texto vazio", () => {
    expect(validateTariff("").ok).toBe(false);
    expect(validateTariff("   ").ok).toBe(false);
  });
  it("partição 7: texto não numérico", () => {
    expect(validateTariff("oitenta centavos").ok).toBe(false);
  });
  it("partição 8: tipo errado", () => {
    expect(validateTariff(null).ok).toBe(false);
    expect(validateTariff(undefined).ok).toBe(false);
    expect(validateTariff({}).ok).toBe(false);
  });
  it("partição 9: não finito", () => {
    expect(validateTariff(Number.NaN).ok).toBe(false);
    expect(validateTariff(Number.POSITIVE_INFINITY).ok).toBe(false);
  });
  it("fronteiras exatas da faixa são aceitas", () => {
    expect(validateTariff(0.01).ok).toBe(true);
    expect(validateTariff(10).ok).toBe(true);
  });
});
