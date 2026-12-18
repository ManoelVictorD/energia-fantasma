// A69 — regressão do achado A62 da auditoria quíntupla 14/12/2026:
// o firmware não pode ter caminho MQTT em texto claro nem anônimo.
// Teste estático sobre o fonte (o build PlatformIO roda no CI próprio).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const main = readFileSync(join(raiz, "firmware", "src", "main.cpp"), "utf8");
const exemplo = readFileSync(join(raiz, "firmware", "src", "secrets.h.example"), "utf8");
const envExemplo = readFileSync(join(raiz, ".env.example"), "utf8");
const cliSimulador = readFileSync(join(raiz, "simulator", "src", "cli.ts"), "utf8");
const servidorPainel = readFileSync(join(raiz, "panel", "server", "server.mjs"), "utf8");

test("firmware só tem cliente TLS (sem WiFiClient em texto claro)", () => {
  assert.ok(!main.includes("#include <WiFiClient.h>"));
  assert.ok(!/static WiFiClient\s/.test(main));
  assert.ok(main.includes("WiFiClientSecure"));
  assert.ok(!main.includes(".setInsecure("));
});

test("padrão seguro: porta 8883 e falha fechada sem CA/credencial", () => {
  assert.ok(!main.includes("1883"));
  assert.ok(!exemplo.includes("1883"));
  assert.ok(exemplo.includes("8883"));
  assert.ok(main.includes("#error"));
});

test("exemplo .env alinhado ao broker só-TLS 8883 (ESP-09)", () => {
  // O .env.example sugeria mqtt://127.0.0.1:1883 contra um broker que
  // só escuta 8883 TLS: não conectava e induzia a reabrir texto claro.
  assert.ok(envExemplo.includes("MQTT_BROKER=mqtts://127.0.0.1:8883"));
  assert.ok(envExemplo.includes("MQTT_CA_FILE="));
  assert.ok(!/^MQTT_BROKER=mqtt:\/\//m.test(envExemplo));
  assert.ok(!cliSimulador.includes("mqtt://localhost:1883"));
});

test("painel e simulador recusam broker em texto claro (fail-closed)", () => {
  assert.ok(servidorPainel.includes('!BROKER.startsWith("mqtts://")'));
  assert.ok(cliSimulador.includes('!broker.startsWith("mqtts://")'));
});
