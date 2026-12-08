# Teste adversário (A21) — energia-fantasma

Verificação adversária executada em 2026-12-08 (07:2x -03) contra o código
atual, com broker TLS real (aedes 1.2.0 em `/tmp/mqtt-e2e/`, certificados do
projeto em `mosquitto/certs/`). O Mosquitto binário não pôde ser instalado
na VM (listas de pacotes desatualizadas, `apt-get update` travado); o
broker aedes com os mesmos certificados é o substituto documentado —
`scripts/test-e2e-local.sh` continua sendo o roteiro com Mosquitto para
quem tiver o binário instalado.

## Vetores testados e resultado

| # | Vetor | Resultado |
|---|-------|-----------|
| 1 | TLS sem CA — cliente MQTT sem `ca` conecta em `mqtts://127.0.0.1:8883` | REJEITADO (handshake falha: "unable to verify the first certificate") |
| 2 | Texto claro na porta 1883 | RECUSADO (nada escuta em 1883) |
| 3 | Painel sem `MQTT_CA_FILE` com broker `mqtts://` | NÃO CONECTA (falha fechada, log explícito, segue em modo demonstração) |
| 4 | Simulador sem `MQTT_CA_FILE` com broker `mqtts://` | NÃO CONECTA (falha fechada, segue em modo seco) |
| 5 | Painel e simulador com `MQTT_CA_FILE=mosquitto/certs/ca.crt` | CONECTAM por TLS; telemetria chega (cenário noite, standby 23,3 W, 6 tomadas) |
| 6 | Telemetria inválida (tomada desconhecida, potência negativa, fora do range) | Rejeitada pela validação (testes do simulador 32/32) |
| 7 | Comando inválido via MQTT (`acao` fora da lista) e JSON malformado | Ignorado pelo simulador |
| 8 | POST `/api/command` com ação inválida | 400 |
| 9 | Rajada de 150 GETs em `/api/health` (limite 120/min) | 34 respostas 429 com `Retry-After: 45` |
| 10 | Rajada de POSTs (limite 30/min) | 429 com `Retry-After` (coberto por `panel/server/rateLimit.test.mjs`, 4/4) |
| 11 | Certificados: CA válida até 2036-12-05; cert do servidor CN=localhost, SAN localhost/mosquitto/127.0.0.1, válido até 2028-12-07 | Verificado com `openssl x509` |
| 12 | Firmware sem `MQTT_CA_CERT` (fallback `#else WiFiClient`) | Código existe, mas o broker não escuta texto claro — não conecta. Revisão futura: remover o fallback. |

## O que foi corrigido nesta passada

- Rate limiting real em `panel/server/server.mjs` (hook `onRequest` em
  `/api/*`, baldes separados GET/POST por IP, 120 GET/min e 30 POST/min,
  429 + `Retry-After` + `X-RateLimit-*`). Antes o arquivo de teste existia
  mas não havia nenhum código de limitação no servidor.
- `panel/package.json`: script `test` (`node --test server/rateLimit.test.mjs`,
  4/4 passando) e passo de teste do painel no CI.
- CA passada ao cliente MQTT no painel e no simulador
  (`MQTT_CA_FILE`, `readFileSync`), com falha fechada sem CA.
- Bug real encontrado e corrigido: `POST /api/command` era aceito mas
  nunca publicado no broker — o cliente MQTT era criado fora do
  `createServer()` e a rota lia uma variável nula. Agora `setMqttClient()`
  liga o cliente ao servidor (comando `modo_noite` confirmado no
  simulador via MQTT).

## Execução do end-to-end

```bash
bash /tmp/mqtt-e2e/run-e2e.sh   # broker aedes TLS + painel + simulador
# Saída final: "E2E: TUDO PASSOU (TLS + telemetria + relatorio + comando + rate limiting)"
```

Relatório do painel no teste: R$ 12,91/mês a R$ 0,85/kWh, 4 cenários.
