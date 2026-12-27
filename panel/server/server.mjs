/**
 * energia-fantasma — painel web (Fastify).
 *
 * - Assina energia-fantasma/telemetria (retain) e energia-fantasma/eventos
 *   no Mosquitto (com usuário/senha — nunca broker aberto sem auth).
 * - Sem broker, funciona em modo demonstração: o front-end tem um gerador
 *   local de dados sintéticos (claramente marcado) e o servidor aceita
 *   telemetria local validada em POST /api/telemetria (só localhost —
 *   o servidor escuta em 127.0.0.1 por padrão).
 * - API: GET /api/health, /api/state, /api/history, /api/events,
 *   GET /api/relatorio, GET/POST /api/tarifa, POST /api/command,
 *   POST /api/telemetria.
 * - Eventos e tarifa persistidos em data/ (append-only local, sem nuvem).
 * - Segurança: headers (CSP restritiva, nosniff, frame DENY...), limite
 *   de payload (100 KB), timeout de conexão, validação de TODA entrada
 *   (tarifa, comando, telemetria) antes de usar, erro genérico sem vazar
 *   detalhe interno, logs sem credencial. Nenhum dado pessoal é registrado.
 * - MQTT fora do ar: o painel continua servindo o último estado conhecido
 *   e avisa — degradação graciosa, nunca crash (baseline A10/A22).
 */
import { createRequire } from "node:module";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import Fastify from "fastify";
import { criarExameTelemetria } from "./telemetriaAnomalia.mjs";

const require = createRequire(import.meta.url);
const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
const DATA_DIR = join(ROOT, "data");
const EVENTS_FILE = join(DATA_DIR, "events.json");
const CONFIG_FILE = join(DATA_DIR, "config.json");

const BROKER = process.env.MQTT_BROKER ?? "";
const MQTT_USER = process.env.MQTT_USER ?? "";
const MQTT_PASS = process.env.MQTT_PASS ?? "";
const MQTT_CA_FILE = process.env.MQTT_CA_FILE ?? "";
const PORT = Number(process.env.PORT ?? 3000);
const HOST = process.env.HOST ?? "127.0.0.1";

// Tarifa padrão: estimativa ANEEL ~R$ 0,85/kWh sem impostos (dez/2026) —
// valor EDITÁVEL; confira a tarifa com impostos na sua conta de luz.
const DEFAULT_TARIFF = 0.85;
const TARIFF_MIN = 0.01;
const TARIFF_MAX = 10;
const OUTLET_MAX_W = 10000;
const MAX_HISTORY = 300;
const MAX_EVENTS = 500;
const BODY_LIMIT = 100 * 1024; // 100 KB (baseline A20)

const VALID_COMMANDS = new Set(["modo_noite", "modo_normal", "modo_ferias", "zerar_acumulado"]);
const KNOWN_OUTLETS = new Set([
  "tv-sala",
  "videogame",
  "decodificador",
  "microondas",
  "carregador",
  "geladeira",
]);
// Potência de standby de referência (W) — mesma tabela do simulador; usada
// pelo relatório quando ainda não há histórico medido.
const STANDBY_REF_W = {
  "tv-sala": 1.2,
  videogame: 11,
  decodificador: 8.5,
  microondas: 3.2,
  carregador: 0.6,
  geladeira: 0,
};
const STANDBY_HOURS_DAY = {
  "tv-sala": 19,
  videogame: 22,
  decodificador: 18,
  microondas: 23.75,
  carregador: 21,
  geladeira: 0,
};
const OUTLET_NAMES = {
  "tv-sala": "TV da sala",
  videogame: "Videogame (modo repouso)",
  decodificador: "Decodificador / TV a cabo",
  microondas: "Micro-ondas (relógio)",
  carregador: "Carregador de celular",
  geladeira: "Geladeira",
};

export function validateTariff(input) {
  let value;
  if (typeof input === "number") value = input;
  else if (typeof input === "string") {
    const trimmed = input.trim().replace(",", ".");
    if (trimmed === "") return { ok: false, error: "tarifa vazia" };
    value = Number(trimmed);
  } else return { ok: false, error: "tarifa deve ser um número" };
  if (!Number.isFinite(value)) return { ok: false, error: "tarifa inválida" };
  if (value < TARIFF_MIN) return { ok: false, error: `tarifa deve ser ao menos R$ ${TARIFF_MIN.toFixed(2)}/kWh` };
  if (value > TARIFF_MAX) return { ok: false, error: `tarifa deve ser no máximo R$ ${TARIFF_MAX.toFixed(2)}/kWh` };
  return { ok: true, value: Math.round(value * 10000) / 10000 };
}

export function validateReading(input) {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return { ok: false, error: "leitura deve ser um objeto" };
  }
  if (typeof input.tomadaId !== "string" || !KNOWN_OUTLETS.has(input.tomadaId)) {
    return { ok: false, error: "tomadaId desconhecido" };
  }
  if (typeof input.potenciaW !== "number" || !Number.isFinite(input.potenciaW)) {
    return { ok: false, error: "potenciaW deve ser um número" };
  }
  if (input.potenciaW < 0 || input.potenciaW > OUTLET_MAX_W) {
    return { ok: false, error: `potenciaW fora da faixa (0 a ${OUTLET_MAX_W} W)` };
  }
  if (input.tensaoV !== undefined) {
    if (typeof input.tensaoV !== "number" || !Number.isFinite(input.tensaoV) || input.tensaoV < 0 || input.tensaoV > 300) {
      return { ok: false, error: "tensaoV fora da faixa (0 a 300 V)" };
    }
  }
  if (input.correnteA !== undefined) {
    if (typeof input.correnteA !== "number" || !Number.isFinite(input.correnteA) || input.correnteA < 0 || input.correnteA > 50) {
      return { ok: false, error: "correnteA fora da faixa (0 a 50 A)" };
    }
  }
  if (typeof input.ts !== "string" || Number.isNaN(Date.parse(input.ts))) {
    return { ok: false, error: "ts inválido (esperado ISO 8601)" };
  }
  return { ok: true, reading: { ...input } };
}

export function buildReport(tariff) {
  // Relatório de economia a partir da tabela de referência (mesmos valores
  // do simulador). Quando houver histórico medido, o painel usa o medido;
  // sem histórico, usa a referência — sempre marcado como estimativa.
  const defs = [
    { id: "noite", nome: "Desligar à noite", descricao: "Desligue os aparelhos da tomada (ou da régua) ao dormir, 8 h por dia sem standby.", horasPorDia: 8 },
    { id: "regua", nome: "Régua com interruptor", descricao: "Uma régua com interruptor corta 100% do standby de tudo que está nela, com um clique.", horasPorDia: 24 },
    { id: "fim-de-semana", nome: "Desligar no fim de semana", descricao: "Desligue tudo quando sair no fim de semana (2 dias por semana).", horasPorDia: (2 / 7) * 24 },
    { id: "ausencia", nome: "Desligar ao sair de casa", descricao: "Desligue ao sair para o trabalho, 12 h por dia sem standby.", horasPorDia: 12 },
  ];
  let standbyWattsAvg = 0;
  let totalKwhMes = 0;
  for (const id of Object.keys(STANDBY_REF_W)) {
    if (id === "geladeira") continue;
    standbyWattsAvg += (STANDBY_REF_W[id] * STANDBY_HOURS_DAY[id]) / 24;
    totalKwhMes += (STANDBY_REF_W[id] * STANDBY_HOURS_DAY[id] * 30) / 1000;
  }
  const cenarios = defs.map((d) => {
    const kwhMes = (standbyWattsAvg * d.horasPorDia * 30) / 1000;
    const reaisMes = kwhMes * tariff;
    return {
      id: d.id,
      nome: d.nome,
      descricao: d.descricao,
      horasPorDia: Math.round(d.horasPorDia * 100) / 100,
      kwhMes: Math.round(kwhMes * 1000) / 1000,
      reaisMes: Math.round(reaisMes * 100) / 100,
      reaisAno: Math.round(reaisMes * 12 * 100) / 100,
    };
  });
  const totalReaisMes = totalKwhMes * tariff;
  return {
    cenarios,
    totalStandbyKwhMes: Math.round(totalKwhMes * 1000) / 1000,
    totalReaisMes: Math.round(totalReaisMes * 100) / 100,
    totalReaisAno: Math.round(totalReaisMes * 12 * 100) / 100,
    aviso:
      "Valores estimados com base na tarifa configurada. Confira a tarifa na sua conta de luz.",
  };
}

export function createServer({ mqttClient = null, clock = () => new Date() } = {}) {
  const exameTelemetria = criarExameTelemetria();
  const app = Fastify({
    logger: process.env.LOG_JSON === '1' ? { redact: ['req.headers.authorization', 'req.headers["x-api-key"]'] } : false, // ESP-20 log JSON opt-in sem PII/segredo
    genReqId: (req) => { const h = req.headers['x-request-id']; return typeof h === 'string' && /^[A-Za-z0-9-]{1,64}$/.test(h) ? h : Math.random().toString(36).slice(2, 10); },
    bodyLimit: BODY_LIMIT,
    connectionTimeout: 30_000,
    trustProxy: false,
  });
  // Cliente MQTT ativo (mutável): a execução direta conecta DEPOIS de
  // criar o servidor, então a rota /api/command lê esta variável —
  // sem ela o comando era aceito mas nunca publicado no broker.
  let liveMqttClient = mqttClient;

  // Rate limiting da API (baseline B8 — completo, em TODAS as rotas /api/*).
  // Baldes separados por IP e por método: GET e POST têm limites próprios.
  // Padrão: 120 GET/min e 30 POST/min por IP, janela de 60 s. Acima do
  // limite: 429 + Retry-After + X-RateLimit-*. O front estático não é
  // limitado. Limites configuráveis por env (usado pelos testes).
  const RATE_WINDOW_MS = Number(process.env.RATE_LIMIT_WINDOW_MS ?? 60_000);
  const RATE_GET = Number(process.env.RATE_LIMIT_GET ?? 120);
  const RATE_POST = Number(process.env.RATE_LIMIT_POST ?? 30);
  const rateBuckets = new Map();

  // Observabilidade (ESP-05/20): request-id em toda resposta + métricas RED básicas.
  const metricas = { requisicoes: 0, erros5xx: 0 };
  app.addHook('onRequest', async (request, reply) => {
    metricas.requisicoes += 1;
    void reply.header('x-request-id', request.id);
  });
  app.addHook('onResponse', async (_request, reply) => {
    if (reply.statusCode >= 500) metricas.erros5xx += 1;
  });

  // Compressão gzip (ESP-05/15) sem dependência nova: só corpo textual
  // >1 KB, quando o cliente aceita e ainda não há content-encoding.
  app.addHook('onSend', async (request, reply, payload) => {
    const aceita = String(request.headers['accept-encoding'] ?? '').includes('gzip');
    const tipo = String(reply.getHeader('content-type') ?? '');
    if (aceita && typeof payload === 'string' && payload.length > 1024 &&
        /(json|text|javascript|css)/.test(tipo) && !reply.getHeader('content-encoding')) {
      const { gzipSync } = await import('node:zlib');
      void reply.header('content-encoding', 'gzip');
      void reply.header('vary', 'Accept-Encoding');
      reply.removeHeader('content-length');
      return gzipSync(payload);
    }
    return payload;
  });

  app.addHook("onRequest", async (req, reply) => {
    // Anti DNS-rebinding (auditoria 13/12): painel local sem auth só
    // aceita Host localhost/127.0.0.1 — site malicioso com DNS
    // rebinding não dispara /api/command nem lê o estado.
    const hostHeader = String(req.headers.host ?? "").toLowerCase();
    const hostname = hostHeader.startsWith("[")
      ? hostHeader.slice(0, hostHeader.indexOf("]") + 1)
      : hostHeader.split(":")[0];
    if (hostname !== "127.0.0.1" && hostname !== "localhost" && hostname !== "[::1]") {
      return reply.code(403).send({ error: "host não permitido" });
    }
    if (!req.raw.url.startsWith("/api/")) return;
    const method = req.method === "POST" ? "POST" : "GET";
    const limit = method === "POST" ? RATE_POST : RATE_GET;
    const key = `${req.ip}:${method}`;
    const now = Date.now();
    if (rateBuckets.size > 10000) {
      for (const [k, b] of rateBuckets) if (now >= b.resetAt) rateBuckets.delete(k);
      while (rateBuckets.size > 10000 && !rateBuckets.has(key)) rateBuckets.delete(rateBuckets.keys().next().value);
    }
    let bucket = rateBuckets.get(key);
    if (!bucket || now >= bucket.resetAt) {
      bucket = { count: 0, resetAt: now + RATE_WINDOW_MS };
      rateBuckets.set(key, bucket);
    }
    bucket.count += 1;
    const remaining = Math.max(0, limit - bucket.count);
    const resetSec = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
    reply.header("X-RateLimit-Limit", String(limit));
    reply.header("X-RateLimit-Remaining", String(remaining));
    reply.header("X-RateLimit-Reset", String(resetSec));
    if (bucket.count > limit) {
      reply.header("Retry-After", String(resetSec));
      return reply.code(429).send({ error: "muitas requisições, tente novamente em instantes" });
    }
  });

  // Headers de segurança (baseline A7) em TODAS as respostas.
  // onSend recebe (request, reply, payload) e DEVE devolver o payload.
  app.addHook("onSend", async (_req, reply, payload) => {
    reply.header("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
    reply.header("X-Content-Type-Options", "nosniff");
    reply.header("X-Frame-Options", "DENY");
    reply.header("Referrer-Policy", "no-referrer");
    reply.header("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    reply.header("Cross-Origin-Opener-Policy", "same-origin");
    return payload;
  });

  // Erro genérico, sem vazar detalhe interno (baseline A8).
  app.setErrorHandler((error, _req, reply) => {
    const status = error.statusCode && error.statusCode < 500 ? error.statusCode : 500;
    if (status >= 500) {
      reply.code(500).send({ error: "erro interno, tente novamente" });
    } else {
      reply.code(status).send({ error: error.message ?? "requisição inválida" });
    }
  });

  let tariff = DEFAULT_TARIFF;
  let lastTelemetry = null;
  let history = [];
  let events = [];
  const accumulators = new Map(); // tomadaId -> { totalKwh, standbyKwh, lastTsMs }

  if (existsSync(CONFIG_FILE)) {
    try {
      const cfg = JSON.parse(readFileSync(CONFIG_FILE, "utf-8"));
      const v = validateTariff(cfg.tarifa);
      if (v.ok) tariff = v.value;
    } catch {
      // Config inválida: mantém o padrão (nunca quebra).
    }
  }
  if (existsSync(EVENTS_FILE)) {
    try {
      const parsed = JSON.parse(readFileSync(EVENTS_FILE, "utf-8"));
      if (Array.isArray(parsed)) events = parsed.filter((e) => e && typeof e.tipo === "string");
    } catch {
      events = [];
    }
  }

  function persistConfig() {
    try {
      mkdirSync(DATA_DIR, { recursive: true });
      writeFileSync(CONFIG_FILE, JSON.stringify({ tarifa: tariff }, null, 2));
    } catch {
      // Persistência é melhor-esforço; a tarifa em memória continua valendo.
    }
  }

  function persistEvents() {
    try {
      mkdirSync(DATA_DIR, { recursive: true });
      writeFileSync(EVENTS_FILE, JSON.stringify(events.slice(-MAX_EVENTS), null, 2));
    } catch {
      // Melhor-esforço (ver persistConfig).
    }
  }

  function addEvent(tipo, detalhe) {
    const ev = { tipo, detalhe, ts: clock().toISOString() };
    events.push(ev);
    if (events.length > MAX_EVENTS) events = events.slice(-MAX_EVENTS);
    persistEvents();
    return ev;
  }

  function accumulate(tomada) {
    const acc = accumulators.get(tomada.tomadaId) ?? { totalKwh: 0, standbyKwh: 0, lastTsMs: null };
    const tsMs = Date.parse(tomada.ts);
    if (acc.lastTsMs !== null && Number.isFinite(tsMs)) {
      const dtHours = (tsMs - acc.lastTsMs) / 3_600_000;
      if (dtHours > 0 && dtHours <= 1) {
        const kwh = (tomada.potenciaW * dtHours) / 1000;
        acc.totalKwh += kwh;
        if (tomada.estado === "standby") acc.standbyKwh += kwh;
      }
    }
    if (Number.isFinite(tsMs)) acc.lastTsMs = tsMs;
    accumulators.set(tomada.tomadaId, acc);
  }

  function onTelemetry(payload) {
    let data;
    try {
      data = JSON.parse(payload.toString());
    } catch {
      return; // Telemetria malformada: descartada, nunca quebra o painel.
    }
    if (typeof data !== "object" || data === null || !Array.isArray(data.tomadas)) return;
    const tomadas = [];
    for (const raw of data.tomadas) {
      const check = validateReading(raw);
      if (!check.ok) continue; // leitura inválida descartada, as demais seguem
      // Exame de anomalia (A183, ESP-09): leitura com desvio de seguranca
      // entra em quarentena e vira evento, sem acumular nem virar estado.
      const exame = exameTelemetria.examinar(check.reading, clock().getTime());
      if (exame.anomalia) {
        addEvent("anomalia", `${check.reading.tomadaId}: ${exame.desvios.join("; ")}`);
        continue;
      }
      const t = { ...check.reading, nome: OUTLET_NAMES[check.reading.tomadaId] ?? check.reading.tomadaId };
      t.estado = raw.estado === "ligado" || raw.estado === "standby" ? raw.estado : "desligado";
      if (typeof raw.potenciaW === "number" && raw.potenciaW >= 0.5 && raw.potenciaW <= 15) t.estado = "standby";
      else if (typeof raw.potenciaW === "number" && raw.potenciaW > 15) t.estado = "ligado";
      else t.estado = "desligado";
      tomadas.push(t);
      accumulate(t);
    }
    if (tomadas.length === 0) return;
    const potenciaTotalW = Math.round(tomadas.reduce((a, t) => a + t.potenciaW, 0) * 10) / 10;
    const standbyTotalW = Math.round(
      tomadas.filter((t) => t.estado === "standby").reduce((a, t) => a + t.potenciaW, 0) * 10,
    ) / 10;
    lastTelemetry = {
      tomadas,
      potenciaTotalW,
      standbyTotalW,
      ts: typeof data.ts === "string" ? data.ts : clock().toISOString(),
      cenario: typeof data.cenario === "string" ? data.cenario : "normal",
      receivedAt: clock().toISOString(),
    };
    history.push(lastTelemetry);
    if (history.length > MAX_HISTORY) history = history.slice(-MAX_HISTORY);
  }

  function onEvent(payload) {
    try {
      const ev = JSON.parse(payload.toString());
      if (typeof ev.tipo !== "string" || typeof ev.detalhe !== "string") return;
      events.push({ tipo: ev.tipo.slice(0, 64), detalhe: ev.detalhe.slice(0, 280), ts: ev.ts ?? clock().toISOString() });
      if (events.length > MAX_EVENTS) events = events.slice(-MAX_EVENTS);
      persistEvents();
    } catch {
      // Evento malformado: ignorado.
    }
  }

  if (mqttClient) {
    mqttClient.on("message", (topic, payload) => {
      if (topic === "energia-fantasma/telemetria") onTelemetry(payload);
      if (topic === "energia-fantasma/eventos") onEvent(payload);
    });
    mqttClient.subscribe?.("energia-fantasma/telemetria");
    mqttClient.subscribe?.("energia-fantasma/eventos");
  }

  function acumulado() {
    return [...KNOWN_OUTLETS].map((id) => {
      const acc = accumulators.get(id) ?? { totalKwh: 0, standbyKwh: 0 };
      return {
        tomadaId: id,
        nome: OUTLET_NAMES[id],
        totalKwh: Math.round(acc.totalKwh * 10000) / 10000,
        standbyKwh: Math.round(acc.standbyKwh * 10000) / 10000,
        custoTotal: Math.round(acc.totalKwh * tariff * 100) / 100,
        custoStandby: Math.round(acc.standbyKwh * tariff * 100) / 100,
      };
    });
  }

  app.get('/api/metrics', async () => ({ ...metricas, uptime_s: Math.round(process.uptime()) }));
  app.get("/api/health", async () => ({
    ok: true,
    broker: BROKER || "não configurado (modo demonstração)",
    mqtt: mqttClient ? "conectado" : "sem broker",
    state: lastTelemetry ? "com dados" : "sem dados",
  }));

  app.get("/api/state", async () => ({
    telemetry: lastTelemetry,
    events: events.slice(-20).reverse(),
    tarifa: tariff,
    acumulado: acumulado(),
  }));

  app.get("/api/history", async () => ({ history: history.slice(-120) }));

  app.get("/api/events", async () => ({ events: events.slice(-100).reverse() }));

  app.get("/api/relatorio", async () => buildReport(tariff));

  app.get("/api/tarifa", async () => ({ tarifa: tariff }));

  app.post("/api/tarifa", async (req, reply) => {
    const body = req.body ?? {};
    const v = validateTariff(body.tarifa);
    if (!v.ok) return reply.code(400).send({ error: v.error });
    tariff = v.value;
    persistConfig();
    addEvent("tarifa", `tarifa configurada: R$ ${tariff.toFixed(2)}/kWh`);
    return { ok: true, tarifa: tariff };
  });

  app.post("/api/command", async (req, reply) => {
    const { acao } = req.body ?? {};
    if (typeof acao !== "string" || !VALID_COMMANDS.has(acao)) {
      return reply.code(400).send({ error: "ação inválida", validas: [...VALID_COMMANDS] });
    }
    if (acao === "zerar_acumulado") {
      accumulators.clear();
      history = [];
      addEvent("comando", "acumulado zerado pelo painel");
      return { ok: true, acao, via: "local" };
    }
    const payload = JSON.stringify({ acao, ts: clock().toISOString() });
    if (liveMqttClient) liveMqttClient.publish?.("energia-fantasma/comando", payload);
    addEvent("comando", `comando enviado pelo painel: ${acao}`);
    return { ok: true, acao, via: liveMqttClient ? "mqtt" : "local (sem broker)" };
  });

  // Ingestão local de telemetria (só localhost — o servidor escuta em
  // 127.0.0.1 por padrão). Usada pelos testes e pela demonstração sem
  // broker. Toda leitura é validada antes de entrar no estado.
  app.post("/api/telemetria", async (req, reply) => {
    const body = req.body ?? {};
    if (!Array.isArray(body.tomadas)) {
      return reply.code(400).send({ error: "esperado { tomadas: [...] }" });
    }
    if (body.tomadas.length > 32) {
      return reply.code(400).send({ error: "muitas tomadas (máximo 32)" });
    }
    onTelemetry(JSON.stringify(body));
    return { ok: true, recebidas: body.tomadas.length };
  });

  // Front-end React (build em dist/).
  const dist = join(ROOT, "dist");
  if (existsSync(join(dist, "index.html"))) {
    const fastifyStatic = require("@fastify/static");
    app.register(fastifyStatic, { root: dist, prefix: "/" });
    app.setNotFoundHandler((req, reply) => {
      if (req.raw.url.startsWith("/api/")) return reply.code(404).send({ error: "rota não encontrada" });
      return reply.sendFile("index.html");
    });
  } else {
    app.get("/", async () => ({
      aviso: "painel React ainda não compilado, rode `npm run build` em panel/",
      api: ["/api/health", "/api/state", "/api/events", "/api/history", "/api/relatorio", "/api/tarifa"],
    }));
  }

  return { app, onTelemetry, onEvent, addEvent, validateTariff, validateReading, buildReport, setMqttClient: (c) => { liveMqttClient = c; }, getState: () => ({ lastTelemetry, events, history, tariff }) };
}

// Execução direta: `node server/server.mjs`
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { app, onTelemetry, onEvent, setMqttClient } = createServer();
  let mqttClient = null;
  if (BROKER) {
    const mqtt = await import("mqtt").catch(() => null);
    if (mqtt) {
      const options = {};
      if (MQTT_USER) options.username = MQTT_USER;
      if (MQTT_PASS) options.password = MQTT_PASS;
      // TLS com verificação da CA local (baseline B3 — falha fechada):
      // broker mqtts:// SEMPRE valida a cadeia com a CA do projeto.
      // Sem o arquivo da CA, o painel NÃO conecta (nunca conecta sem
      // verificação) e segue em modo demonstração.
      let canConnect = true;
      if (!BROKER.startsWith("mqtts://")) {
        // Padrão seguro (ESP-09): texto claro recusado — credencial e
        // telemetria nunca viajam sem TLS (o broker só escuta 8883).
        console.error("MQTT: broker em texto claro recusado, use mqtts://127.0.0.1:8883 com MQTT_CA_FILE (falha fechada)");
        canConnect = false;
      } else if (BROKER.startsWith("mqtts://")) {
        if (!MQTT_CA_FILE || !existsSync(MQTT_CA_FILE)) {
          console.error("MQTT: broker mqtts sem arquivo da CA (MQTT_CA_FILE), sem conexão (falha fechada)");
          canConnect = false;
        } else {
          options.ca = readFileSync(MQTT_CA_FILE);
        }
      }
      if (!canConnect) {
        mqttClient = null;
      } else {
        mqttClient = mqtt.default.connect(BROKER, options);
      }
      if (mqttClient) {
        setMqttClient(mqttClient);
        mqttClient.on("connect", () => console.log(`energia-fantasma: painel conectado ao broker ${BROKER}`));
        mqttClient.on("error", (err) => {
          // Broker fora do ar: o painel continua no ar com o último estado.
          console.error("MQTT (painel segue sem broker):", err.message);
        });
        mqttClient.on("message", (topic, payload) => {
          if (topic === "energia-fantasma/telemetria") onTelemetry(payload);
          if (topic === "energia-fantasma/eventos") onEvent(payload);
        });
        mqttClient.subscribe("energia-fantasma/telemetria");
        mqttClient.subscribe("energia-fantasma/eventos");
      }
    } else {
      console.warn("energia-fantasma: pacote mqtt não instalado no painel, modo demonstração");
    }
  }
  await app.listen({ port: PORT, host: HOST });
  console.log(`energia-fantasma: painel ouvindo em ${HOST}:${PORT}${BROKER ? "" : " (sem broker, modo demonstração)"}`);
}
