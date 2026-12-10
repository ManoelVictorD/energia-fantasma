#!/usr/bin/env bash
# energia-fantasma — teste end-to-end LOCAL, sem Docker.
# Uso: ./scripts/test-e2e-local.sh
#
# Exercita o fluxo COMPLETO, de verdade:
#   simulador → (MQTT/TLS 8883) → Mosquitto local → (MQTT/TLS 8883) → painel
#   → GET /api/state (telemetria chegando) → GET /api/relatorio (números
#   corretos) → POST /api/command (o simulador recebe o comando).
# E os negativos: TLS sem CA falha, texto claro na 1883 é recusado e a
# rajada na API retorna 429 com Retry-After (rate limiting).
#
# Requisitos: mosquitto + mosquitto-clients instalados
# (sudo apt install mosquitto mosquitto-clients) e Node 24.24.0 em
# ~/workspace/tools/node-24.24.0. Nada é instalado por este script.
# Certificados e senha são gerados se ainda não existirem (locais, nunca
# commitados). Tudo é limpo no fim (trap) — nenhum processo fica no ar.
set -uo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
NODE_DIR="$HOME/workspace/tools/node-24.24.0/bin"
export PATH="$NODE_DIR:$PATH"
PANEL_PORT="${PANEL_PORT:-3101}"
MQTT_PASS_TEST="${MQTT_PASS_TEST:-}"
FAIL=0
PIDS=""

fail() { echo "FALHOU: $1"; FAIL=1; }
ok() { echo "OK: $1"; }

cleanup() {
  for pid in $PIDS; do kill "$pid" 2>/dev/null || true; done
  wait 2>/dev/null || true
}
trap cleanup EXIT

command -v mosquitto >/dev/null 2>&1 || { echo "ERRO: mosquitto não instalado (sudo apt install mosquitto mosquitto-clients)."; exit 1; }
command -v mosquitto_pub >/dev/null 2>&1 || { echo "ERRO: mosquitto-clients não instalado."; exit 1; }
[ -x "$NODE_DIR/node" ] || { echo "ERRO: Node 24.24.0 não encontrado em $NODE_DIR."; exit 1; }

# 1. Certificados TLS (gera se não existirem).
if [ ! -f "$ROOT/mosquitto/certs/ca.crt" ]; then
  "$ROOT/scripts/gerar-certificados-mqtt.sh" >/dev/null || exit 1
fi

# 2. Senha do broker (só cria se não existir — nunca sobrescreve a real).
if [ ! -f "$ROOT/mosquitto/passwd" ]; then
  MQTT_PASS_TEST="$(openssl rand -base64 24)"
  mosquitto_passwd -b -c "$ROOT/mosquitto/passwd" energia "$MQTT_PASS_TEST"
  echo "Senha de TESTE criada para o usuário 'energia' (mosquitto/passwd, não commitada)."
else
  # A senha de teste vem do .env (MQTT_PASS) ou do ambiente.
  MQTT_PASS_TEST="${MQTT_PASS_TEST:-$(grep -E '^MQTT_PASS=' "$ROOT/.env" 2>/dev/null | cut -d= -f2- || true)}"
  [ -n "$MQTT_PASS_TEST" ] || { echo "ERRO: mosquitto/passwd já existe mas não sei a senha — defina MQTT_PASS_TEST ou MQTT_PASS no .env."; exit 1; }
fi

# 3. Config local do Mosquitto (a do repo usa caminhos de container).
# `user root` SÓ aqui: o mosquitto baixa privilégio para o usuário
# `mosquitto` por padrão e não leria os arquivos 600 do projeto.
TMPDIR_E2E="$(mktemp -d)"
sed -e "s|/mosquitto/certs|$ROOT/mosquitto/certs|g" \
    -e "s|/mosquitto/config/passwd|$ROOT/mosquitto/passwd|g" \
    "$ROOT/mosquitto/mosquitto.conf" > "$TMPDIR_E2E/mosquitto.conf"
echo "user root" >> "$TMPDIR_E2E/mosquitto.conf"

mosquitto -c "$TMPDIR_E2E/mosquitto.conf" > "$TMPDIR_E2E/mosquitto.log" 2>&1 &
PIDS="$PIDS $!"
for _ in $(seq 1 20); do
  (echo > /dev/tcp/127.0.0.1/8883) 2>/dev/null && break
  sleep 0.5
done
grep -q "Opening ipv4 listen socket on port 8883" "$TMPDIR_E2E/mosquitto.log" \
  && ok "broker Mosquitto no ar em TLS 8883" \
  || { fail "broker não subiu"; cat "$TMPDIR_E2E/mosquitto.log"; exit 1; }

# 4. Negativos do TLS (antes de qualquer cliente legítimo).
if mosquitto_pub -h 127.0.0.1 -p 8883 -u energia -P "$MQTT_PASS_TEST" -t 'teste/tls' -m 'x' 2>/dev/null; then
  fail "TLS sem CA aceitou conexão (deveria falhar)"
else
  ok "TLS sem CA é rejeitado"
fi
if mosquitto_pub -h 127.0.0.1 -p 1883 -u energia -P "$MQTT_PASS_TEST" -t 'teste/tls' -m 'x' 2>/dev/null; then
  fail "texto claro na 1883 aceitou conexão (deveria recusar)"
else
  ok "texto claro na porta 1883 é recusado (só TLS 8883)"
fi
mosquitto_pub -h 127.0.0.1 -p 8883 --cafile "$ROOT/mosquitto/certs/ca.crt" --tls-version tlsv1.2 \
  -u energia -P "$MQTT_PASS_TEST" -t 'teste/tls' -m 'tls-funciona' \
  && ok "publicação TLS com CA funciona (mosquitto_pub)" \
  || fail "publicação TLS com CA falhou"

# 5. Painel (com broker TLS) + build do front se necessário.
if [ ! -f "$ROOT/panel/dist/index.html" ]; then
  (cd "$ROOT/panel" && npm run build >/dev/null 2>&1) || { fail "build do painel"; exit 1; }
fi
(cd "$ROOT/panel" && MQTT_BROKER=mqtts://127.0.0.1:8883 MQTT_USER=energia MQTT_PASS="$MQTT_PASS_TEST" \
  MQTT_CA_FILE="$ROOT/mosquitto/certs/ca.crt" PORT="$PANEL_PORT" HOST=127.0.0.1 \
  node server/server.mjs > "$TMPDIR_E2E/panel.log" 2>&1 &)
PIDS="$PIDS $!"
for _ in $(seq 1 20); do
  curl -fsS "http://127.0.0.1:$PANEL_PORT/api/health" >/dev/null 2>&1 && break
  sleep 0.5
done
curl -fsS "http://127.0.0.1:$PANEL_PORT/api/health" | grep -q '"ok":true' \
  && ok "painel responde /api/health" \
  || { fail "painel não responde"; cat "$TMPDIR_E2E/panel.log"; exit 1; }

# 6. Simulador publicando de verdade (cenário noite: só o fantasma).
(cd "$ROOT/simulator" && MQTT_BROKER=mqtts://127.0.0.1:8883 MQTT_USER=energia MQTT_PASS="$MQTT_PASS_TEST" \
  MQTT_CA_FILE="$ROOT/mosquitto/certs/ca.crt" \
  npx tsx src/cli.ts --scenario noite > "$TMPDIR_E2E/sim.log" 2>&1 &)
PIDS="$PIDS $!"
sleep 10
grep -q "simulador conectado ao broker mqtts://127.0.0.1:8883" "$TMPDIR_E2E/sim.log" \
  && ok "simulador conectado ao broker por TLS" \
  || { fail "simulador não conectou por TLS"; cat "$TMPDIR_E2E/sim.log"; }

# 7. Telemetria chegou ao painel?
STATE="$(curl -fsS "http://127.0.0.1:$PANEL_PORT/api/state")"
echo "$STATE" | node -e "
let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{
const j=JSON.parse(s);
const t=j.telemetry;
if(!t){console.error('sem telemetria');process.exit(1);}
if(t.cenario!=='noite'){console.error('cenario='+t.cenario);process.exit(1);}
if(!(t.standbyTotalW>0)){console.error('standbyTotalW='+t.standbyTotalW);process.exit(1);}
if(!Array.isArray(t.tomadas)||t.tomadas.length<5){console.error('tomadas='+JSON.stringify(t.tomadas));process.exit(1);}
console.log('telemetria no painel: cenario='+t.cenario+' standbyTotalW='+t.standbyTotalW+' tomadas='+t.tomadas.length);
});" && ok "telemetria do simulador chegou ao painel (cenário noite, standby > 0)" \
  || fail "telemetria não chegou ao painel como esperado"

# 8. Relatório correto (tarifa padrão R$ 0,85/kWh → ~R$ 12,91/mês).
# Sem `curl | node` (o Scorecard sinaliza downloadThenRun sem hash): a
# resposta é gravada em arquivo temporário e validada a partir dele — o
# "download" é do próprio servidor local de teste, nunca código externo.
curl -fsS "http://127.0.0.1:$PANEL_PORT/api/relatorio" -o "$TMPDIR_E2E/relatorio.json"
node -e "
let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{
const j=JSON.parse(s);
if(Math.abs(j.totalReaisMes-12.91)>0.02){console.error('totalReaisMes='+j.totalReaisMes);process.exit(1);}
if(j.cenarios.length!==4){console.error('cenarios='+j.cenarios.length);process.exit(1);}
console.log('relatorio: totalReaisMes='+j.totalReaisMes+' totalReaisAno='+j.totalReaisAno+' cenarios='+j.cenarios.length);
});" < "$TMPDIR_E2E/relatorio.json" && ok "relatório correto (R\$ 12,91/mês a R\$ 0,85/kWh)" \
  || fail "relatório incorreto"

# 9. Comando painel → simulador (via MQTT).
curl -fsS -X POST "http://127.0.0.1:$PANEL_PORT/api/command" \
  -H 'Content-Type: application/json' -d '{"acao":"modo_noite"}' | grep -q '"ok":true' \
  && ok "POST /api/command aceito" \
  || fail "POST /api/command falhou"
sleep 3
grep -q "comando recebido: modo_noite" "$TMPDIR_E2E/sim.log" \
  && ok "simulador recebeu o comando modo_noite via MQTT" \
  || fail "simulador não recebeu o comando"

# 10. Rate limiting ao vivo (rajada → 429 com Retry-After).
GOT_429="$(for _ in $(seq 1 150); do curl -s -o /dev/null -w '%{http_code}\n' "http://127.0.0.1:$PANEL_PORT/api/health"; done | grep -c '^429$')"
RETRY_AFTER="$(curl -s -D - -o /dev/null "http://127.0.0.1:$PANEL_PORT/api/health" | grep -i '^retry-after:' | tr -d '\r' || true)"
if [ "$GOT_429" -gt 0 ] && [ -n "$RETRY_AFTER" ]; then
  ok "rate limiting ao vivo: $GOT_429 respostas 429 na rajada ($RETRY_AFTER)"
else
  fail "rate limiting ao vivo não disparou (429=$GOT_429, retry-after='$RETRY_AFTER')"
fi

rm -rf "$TMPDIR_E2E"
if [ "$FAIL" = "1" ]; then echo "E2E LOCAL: FALHOU (ver itens acima)."; exit 1; fi
echo "E2E LOCAL: TUDO PASSOU (TLS + telemetria + relatório + comando + rate limiting)."
