// Exame de anomalia da telemetria (A183, ESP-09, ETSI EN 303 645 5.10-1).
import assert from "node:assert/strict";
import { test } from "node:test";
import { criarExameTelemetria } from "./telemetriaAnomalia.mjs";

const AGORA = Date.parse("2026-12-27T16:00:00.000Z");
const leitura = (extra = {}) => ({
  tomadaId: "tv-sala",
  potenciaW: 90,
  tensaoV: 127,
  correnteA: 0.71,
  ts: "2026-12-27T16:00:00.000Z",
  ...extra,
});

test("leitura normal passa sem desvio", () => {
  const exame = criarExameTelemetria();
  assert.equal(exame.examinar(leitura(), AGORA).anomalia, false);
  assert.equal(
    exame.examinar(leitura({ potenciaW: 95, correnteA: 0.75, ts: "2026-12-27T16:00:10.000Z" }), AGORA + 10_000).anomalia,
    false,
  );
});

test("salto de potencia implausivel entra em quarentena", () => {
  const exame = criarExameTelemetria();
  exame.examinar(leitura(), AGORA);
  const r = exame.examinar(
    leitura({ potenciaW: 9000, correnteA: 70, ts: "2026-12-27T16:00:10.000Z" }),
    AGORA + 10_000,
  );
  assert.equal(r.anomalia, true);
  assert.ok(r.desvios.some((d) => d.includes("salto")));
});

test("corrente incoerente com potencia e tensao e desvio", () => {
  const exame = criarExameTelemetria();
  const r = exame.examinar(leitura({ potenciaW: 1270, correnteA: 0.1 }), AGORA);
  assert.equal(r.anomalia, true);
  assert.ok(r.desvios.some((d) => d.includes("corrente")));
});

test("carimbo no futuro e desvio", () => {
  const exame = criarExameTelemetria();
  const r = exame.examinar(leitura({ ts: "2026-12-27T18:00:00.000Z" }), AGORA);
  assert.equal(r.anomalia, true);
});

test("mesmo carimbo com valor diferente e desvio", () => {
  const exame = criarExameTelemetria();
  exame.examinar(leitura(), AGORA);
  const r = exame.examinar(leitura({ potenciaW: 120, correnteA: 0.94 }), AGORA);
  assert.equal(r.anomalia, true);
});

test("rajada acima do ritmo declarado e desvio", () => {
  const exame = criarExameTelemetria();
  let ultimo = { anomalia: false };
  for (let i = 0; i < 130; i += 1) {
    ultimo = exame.examinar(
      leitura({ ts: new Date(AGORA + i * 100).toISOString() }),
      AGORA + i * 100,
    );
  }
  assert.equal(ultimo.anomalia, true);
});
