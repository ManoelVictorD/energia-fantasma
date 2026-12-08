#!/usr/bin/env bash
# energia-fantasma — gera o arquivo de senhas do Mosquitto.
# Uso: ./scripts/gerar-senha-mosquitto.sh [usuario]
# O arquivo mosquitto/passwd NÃO é commitado (.gitignore).
# Precisa do `mosquitto_passwd` local ou do Docker.
set -euo pipefail

USER_NAME="${1:-energia}"
PASSWD_FILE="$(cd "$(dirname "$0")/.." && pwd)/mosquitto/passwd"

if command -v mosquitto_passwd >/dev/null 2>&1; then
  mosquitto_passwd -c "$PASSWD_FILE" "$USER_NAME"
elif command -v docker >/dev/null 2>&1; then
  docker run --rm -v "$(dirname "$PASSWD_FILE"):/mosquitto/config" \
    eclipse-mosquitto:2.0.21 mosquitto_passwd -c /mosquitto/config/passwd "$USER_NAME"
else
  echo "ERRO: instale mosquitto_passwd ou Docker para gerar a senha." >&2
  exit 1
fi

echo "Senha criada para o usuário '$USER_NAME' em mosquitto/passwd (não commitado)."
echo "Use as mesmas credenciais em MQTT_USER/MQTT_PASS (.env) no painel, no simulador e no firmware."
