#!/usr/bin/env bash
# energia-fantasma — gera os certificados TLS do broker MQTT local.
# Uso: ./scripts/gerar-certificados-mqtt.sh
#
# Gera uma CA local autoassinada + certificado do servidor Mosquitto
# (SAN: localhost, mosquitto, 127.0.0.1), TUDO local e gratuito (openssl).
# O broker passa a escutar SÓ em TLS (porta 8883, 127.0.0.1) — não há
# mais listener em texto claro. Painel, simulador e firmware usam o
# certificado da CA (MQTT_CA_FILE / MQTT_CA_CERT) para validar o broker.
#
# Os arquivos em mosquitto/certs/ NÃO são commitados (.gitignore):
# a chave privada da CA e do servidor nunca entram no repo. Quem clonar
# o projeto roda este script de novo e gera os seus próprios certificados.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CERTS_DIR="$ROOT/mosquitto/certs"
mkdir -p "$CERTS_DIR"
cd "$CERTS_DIR"

# CA local autoassinada (10 anos) — só assina o certificado do broker.
if [ ! -f ca.key ]; then
  openssl genrsa -out ca.key 4096 2>/dev/null
  openssl req -x509 -new -nodes -key ca.key -sha256 -days 3650 \
    -subj "/CN=energia-fantasma CA local/O=energia-fantasma" \
    -addext "basicConstraints=critical,CA:TRUE" \
    -addext "keyUsage=critical,keyCertSign,cRLSign" \
    -out ca.crt 2>/dev/null
  echo "CA criada: mosquitto/certs/ca.crt"
else
  echo "CA já existe — reutilizando mosquitto/certs/ca.crt"
fi

# Certificado do servidor (2 anos), com SAN para localhost/mosquitto/127.0.0.1.
openssl genrsa -out server.key 4096 2>/dev/null
openssl req -new -key server.key \
  -subj "/CN=localhost/O=energia-fantasma" -out server.csr 2>/dev/null
cat > server-san.cnf <<'EOF'
basicConstraints=CA:FALSE
keyUsage=digitalSignature,keyEncipherment
extendedKeyUsage=serverAuth
subjectAltName=DNS:localhost,DNS:mosquitto,IP:127.0.0.1
EOF
openssl x509 -req -in server.csr -CA ca.crt -CAkey ca.key -CAcreateserial \
  -days 730 -sha256 -extfile server-san.cnf -out server.crt 2>/dev/null
rm -f server.csr server-san.cnf ca.srl

chmod 600 ca.key server.key
chmod 644 ca.crt server.crt
echo "Certificado do servidor criado: mosquitto/certs/server.crt (válido 730 dias)"
echo "Verifique com: openssl x509 -in mosquitto/certs/server.crt -noout -text | grep -A1 'Subject Alternative Name'"
echo "O painel e o simulador usam a CA via MQTT_CA_FILE=mosquitto/certs/ca.crt"
echo "O firmware usa a CA via MQTT_CA_CERT em firmware/src/secrets.h"
