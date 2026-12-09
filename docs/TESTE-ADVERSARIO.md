# Teste adversário (A21) — energia-fantasma

Verificação adversária executada em 2026-12-08 (07:2x -03) contra o código
atual, com broker TLS real (aedes 1.2.0 em `/tmp/mqtt-e2e/`, certificados do
projeto em `mosquitto/certs/`). O Mosquitto binário não estava instalado
na VM na 1ª passada (listas de pacotes desatualizadas, `apt-get update`
travado); o broker aedes com os mesmos certificados foi o substituto
documentado. **Atualização 08/12 ~09:2x -03:** o binário do Mosquitto
apareceu na VM (2.0.18) e sumiu de novo numa troca de VM — a config TLS
do broker (`mosquitto/mosquitto.conf`, listener 8883 + cafile/certfile/
keyfile) e o `MQTT_BROKER=mqtts://` no compose foram repostos nesta
passada, e o TLS do firmware foi implementado de verdade (antes só
existia no gerador de `secrets.h`, sem uso no `main.cpp`). O end-to-end
com o Mosquitto real está sendo executado com o binário reinstalado via
apt — ver seção "Execução do end-to-end" abaixo.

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
| 12 | Firmware com `secrets.h` gerado (CA presente) | Compila com `WiFiClientSecure` + `setCACert(MQTT_CA_CERT)` — verificado localmente (`pio run -e esp32dev` SUCCESS nos dois ramos: com e sem `secrets.h`); sem `secrets.h` usa o cliente sem TLS mas o broker só escuta TLS — não conecta (falha fechada). Bug real achado nesta passada: o gerador de `secrets.h` emitia a CA como `#define` multi-linha (não compila — macro termina na 1ª linha); corrigido para constante `MQTT_CA_CERT[]` + flag `MQTT_CA_CERT_PRESENT` |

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
bash scripts/test-e2e-local.sh   # broker Mosquitto real + painel + simulador
# Saída final (2026-12-08 ~11:1x -03, Mosquitto 2.0.21 compilado da fonte —
# o binário some a cada troca de VM e o apt estava sem índice):
# "E2E LOCAL: TUDO PASSOU (TLS + telemetria + relatorio + comando + rate limiting)"
```

12 checks OK com o Mosquitto real: broker TLS 8883 no ar; TLS sem CA
rejeitado; texto claro na 1883 recusado; publicação TLS com CA funciona;
painel responde `/api/health`; simulador conectado por TLS; telemetria
chegou (cenário noite, standby 23,8 W, 6 tomadas); relatório correto
(R$ 12,91/mês, R$ 154,96/ano); comando `modo_noite` recebido pelo
simulador via MQTT; rate limiting ao vivo (34×429 com `Retry-After: 46`).
O mesmo roteiro passou antes com o broker aedes 1.2.0 (substituto
documentado quando não havia binário do Mosquitto).
