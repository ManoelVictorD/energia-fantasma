#!/usr/bin/env bash
# energia-fantasma — verificação do ambiente (baseline A22: previsibilidade).
# Uso: ./scripts/setup-env.sh
# Confere as ferramentas necessárias e informa o que falta — nunca assume
# que algo instalado sobreviveu a uma troca de VM.
set -uo pipefail

NODE_DIR="$HOME/workspace/tools/node-24.24.0/bin"
FAIL=0

check() {
  if [ "$2" = "ok" ]; then echo "OK   $1"; else echo "FALTA $1 — $3"; FAIL=1; fi
}

if [ -x "$NODE_DIR/node" ]; then
  VER="$("$NODE_DIR/node" --version)"
  if [ "$VER" = "v24.24.0" ]; then check "Node $VER" ok ""; else check "Node $VER" falta "esperado v24.24.0 em $NODE_DIR"; fi
else
  check "Node 24.24.0" falta "esperado em $NODE_DIR"
fi

command -v docker >/dev/null 2>&1 && check "Docker" ok "" || check "Docker" falta "necessário para o broker Mosquitto (ou use o painel em modo demonstração)"
command -v pio >/dev/null 2>&1 && check "PlatformIO (pio)" ok "" || check "PlatformIO (pio)" falta "instale com: pip3 install platformio (firmware compila no CI mesmo sem pio local)"
command -v gitleaks >/dev/null 2>&1 && check "Gitleaks" ok "" || check "Gitleaks" falta "baixe em /tmp/gitleaks-energia-fantasma (ver README)"

if [ "$FAIL" = "1" ]; then
  echo "Ambiente INCOMPLETO — veja os itens FALTA acima."
  exit 1
fi
echo "Ambiente OK."
