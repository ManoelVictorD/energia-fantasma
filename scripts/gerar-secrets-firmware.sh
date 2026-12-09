#!/usr/bin/env bash
# energia-fantasma — gera firmware/src/secrets.h a partir do `.env` + CA local.
# Uso: ./scripts/gerar-secrets-firmware.sh
#
# Lê do `.env` (raiz do projeto): WIFI_SSID, WIFI_PASSWORD, MQTT_BROKER,
# MQTT_USER, MQTT_PASS. A porta é sempre 8883 (TLS) e a CA é o conteúdo
# completo de mosquitto/certs/ca.crt (gerada com
# ./scripts/gerar-certificados-mqtt.sh).
#
# O arquivo gerado NÃO é commitado (.gitignore) — ele contém a senha do
# Wi-Fi e a credencial MQTT. Nunca compartilhe o secrets.h.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ENV_FILE="$ROOT/.env"
CA_FILE="$ROOT/mosquitto/certs/ca.crt"
OUT="$ROOT/firmware/src/secrets.h"

if [ ! -f "$ENV_FILE" ]; then
  echo "ERRO: .env não encontrado — copie .env.example para .env e preencha." >&2
  exit 1
fi
if [ ! -f "$CA_FILE" ]; then
  echo "ERRO: CA não encontrada em mosquitto/certs/ca.crt — rode ./scripts/gerar-certificados-mqtt.sh primeiro." >&2
  exit 1
fi

# Lê uma chave do .env (ignora comentário e aspas ao redor do valor).
read_env() {
  local key="$1"
  local val
  val="$(grep -E "^${key}=" "$ENV_FILE" | tail -n 1 | cut -d= -f2- || true)"
  val="${val%\"}"; val="${val#\"}"
  val="${val%\'}"; val="${val#\'}"
  printf '%s' "$val"
}

WIFI_SSID="$(read_env WIFI_SSID)"
WIFI_PASSWORD="$(read_env WIFI_PASSWORD)"
MQTT_BROKER="$(read_env MQTT_BROKER)"
MQTT_USER="$(read_env MQTT_USER)"
MQTT_PASS="$(read_env MQTT_PASS)"

# MQTT_BROKER no .env é uma URL (mqtts://host:8883) — o firmware precisa
# só do host. Extrai o host da URL; sem URL, usa o valor como está.
MQTT_HOST="$MQTT_BROKER"
MQTT_HOST="${MQTT_HOST#mqtts://}"
MQTT_HOST="${MQTT_HOST#mqtt://}"
MQTT_HOST="${MQTT_HOST%%:*}"
MQTT_HOST="${MQTT_HOST%%/*}"

missing=0
for pair in "WIFI_SSID:$WIFI_SSID" "WIFI_PASSWORD:$WIFI_PASSWORD" "MQTT_HOST:$MQTT_HOST" "MQTT_USER:$MQTT_USER" "MQTT_PASS:$MQTT_PASS"; do
  key="${pair%%:*}"; val="${pair#*:}"
  if [ -z "$val" ]; then echo "ERRO: $key vazio no .env." >&2; missing=1; fi
done
if [ "$missing" = "1" ]; then exit 1; fi

{
  echo "// energia-fantasma — segredos do firmware (GERADO — NÃO COMMITE)."
  echo "// Gerado por ./scripts/gerar-secrets-firmware.sh a partir do .env + CA local."
  echo "#pragma once"
  echo ""
  printf '#define WIFI_SSID "%s"\n' "$WIFI_SSID"
  printf '#define WIFI_PASSWORD "%s"\n' "$WIFI_PASSWORD"
  printf '#define MQTT_BROKER "%s"\n' "$MQTT_HOST"
  echo "#define MQTT_PORT 8883"
  printf '#define MQTT_USER "%s"\n' "$MQTT_USER"
  printf '#define MQTT_PASSWORD "%s"\n' "$MQTT_PASS"
  echo ""
  echo "// Certificado da CA local (mosquitto/certs/ca.crt)."
  echo "// (constante, não #define: um #define não pode atravessar linhas —"
  echo "// o raw string multi-linha como macro não compila.)"
  echo "#define MQTT_CA_CERT_PRESENT 1"
  echo 'static const char MQTT_CA_CERT[] = R"PEM('
  cat "$CA_FILE"
  echo ')PEM";'
} > "$OUT"

echo "secrets.h gerado em firmware/src/secrets.h (não commitado)."
echo "Broker TLS: $MQTT_HOST:8883 — o ESP32 valida a cadeia com a CA local."
