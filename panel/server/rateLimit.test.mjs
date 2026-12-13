/**
 * energia-fantasma — testes do rate limiting da API do painel.
 *
 * Roda com `npm test` no painel (node:test, sem dependência extra).
 * Os limites vêm de env para o teste rodar rápido: janela de 500 ms,
 * 5 GET/min e 2 POST/min por IP. Em produção os padrões são 120 GET/min
 * e 30 POST/min por janela de 60 s (ver server.mjs).
 *
 * O que é verificado:
 * - rajada de GET acima do limite → 429 com Retry-After e X-RateLimit-*;
 * - rajada de POST acima do limite → 429 com Retry-After;
 * - depois que a janela reseta, as requisições voltam a passar (200);
 * - os baldes de GET e POST são independentes.
 */
import test from "node:test";
import assert from "node:assert/strict";

process.env.RATE_LIMIT_WINDOW_MS = "500";
process.env.RATE_LIMIT_GET = "5";
process.env.RATE_LIMIT_POST = "2";

const { createServer } = await import("./server.mjs");

// Cada teste usa um IP próprio (remoteAddress do inject): o rate limiting
// é por IP e os testes do node:test rodam em paralelo — sem IPs distintos
// eles compartilhariam o mesmo balde e interfeririam uns nos outros.
async function burst(app, method, url, n, ip) {
  const statuses = [];
  let last;
  for (let i = 0; i < n; i++) {
    last = await app.inject({ method, url, remoteAddress: ip });
    statuses.push(last.statusCode);
  }
  return { statuses, last };
}

test("rajada de GET acima do limite → 429 com Retry-After", async () => {
  const { app } = createServer();
  const { statuses, last } = await burst(app, "GET", "/api/health", 7, "127.0.0.11");
  assert.deepEqual(statuses.slice(0, 5), [200, 200, 200, 200, 200]);
  assert.equal(statuses[5], 429);
  assert.equal(statuses[6], 429);
  assert.ok(last.headers["retry-after"], "429 precisa de Retry-After");
  assert.ok(Number(last.headers["retry-after"]) >= 1);
  assert.equal(last.headers["x-ratelimit-limit"], "5");
  assert.equal(last.headers["x-ratelimit-remaining"], "0");
  const body = last.json();
  assert.match(body.error, /muitas requisições/);
  await app.close();
});

test("rajada de POST acima do limite → 429 com Retry-After", async () => {
  const { app } = createServer();
  const { statuses, last } = await burst(app, "POST", "/api/tarifa", 4, "127.0.0.12");
  // Os 2 primeiros POSTs passam da barreira de rate limiting (podem dar
  // 400 por corpo vazio — o que importa aqui é NÃO serem 429).
  assert.ok(statuses[0] !== 429);
  assert.ok(statuses[1] !== 429);
  assert.equal(statuses[2], 429);
  assert.equal(statuses[3], 429);
  assert.ok(last.headers["retry-after"]);
  assert.equal(last.headers["x-ratelimit-limit"], "2");
  await app.close();
});

test("baldes de GET e POST são independentes", async () => {
  const { app } = createServer();
  // Esgota o balde de POST sem tocar no de GET.
  await burst(app, "POST", "/api/tarifa", 3, "127.0.0.13");
  const res = await app.inject({ method: "GET", url: "/api/health", remoteAddress: "127.0.0.13" });
  assert.equal(res.statusCode, 200);
  await app.close();
});

test("depois que a janela reseta, as requisições voltam a passar", async () => {
  const { app } = createServer();
  await burst(app, "GET", "/api/health", 6, "127.0.0.14");
  const blocked = await app.inject({ method: "GET", url: "/api/health", remoteAddress: "127.0.0.14" });
  assert.equal(blocked.statusCode, 429);
  await new Promise((r) => setTimeout(r, 600));
  const ok = await app.inject({ method: "GET", url: "/api/health", remoteAddress: "127.0.0.14" });
  assert.equal(ok.statusCode, 200);
  assert.equal(ok.headers["x-ratelimit-remaining"], "4");
  await app.close();
});

test("Host forjado é recusado (anti DNS-rebinding, auditoria 13/12)", async () => {
  const { app } = createServer();
  const evil = await app.inject({ method: "GET", url: "/api/health", remoteAddress: "127.0.0.15", headers: { host: "evil.example" } });
  assert.equal(evil.statusCode, 403);
  const ok = await app.inject({ method: "GET", url: "/api/health", remoteAddress: "127.0.0.15", headers: { host: "127.0.0.1:3000" } });
  assert.equal(ok.statusCode, 200);
  await app.close();
});
