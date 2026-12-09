# Resposta a Incidente — energia-fantasma

Plano curto para os 5 cenários mais prováveis (baseline A26). O projeto é
local (broker MQTT + painel na mesma máquina, sem nuvem, sem conta) — o
primeiro passo de qualquer cenário é **isolar localmente** (parar o
serviço afetado) antes de investigar.

## 1. Credencial do broker vazada (usuário/senha MQTT)

1. Parar o broker: `docker compose stop mosquitto` (ou matar o processo local).
2. Gerar nova senha: `./scripts/gerar-senha-mosquitto.sh` (regrava
   `mosquitto/passwd`, que não é commitado).
3. Atualizar `MQTT_USER`/`MQTT_PASS` no ambiente do painel e do simulador.
4. Subir o broker de novo e conferir o log: conexões só do usuário novo.
5. Se a senha vazou num commit, girar também `SERVER_SECRET` do painel e
   revisar o histórico com Gitleaks (`gitleaks detect --source . --no-git`).

## 2. Broker comprometido / telemetria adulterada

1. Parar broker + painel (`docker compose down`).
2. Comparar `mosquitto/mosquitto.conf` com o repo (`git status`): qualquer
   listener fora de `127.0.0.1:1883`/`8883` ou `allow_anonymous true` é
   adulteração — restaurar do repo.
3. Regenerar os certificados (`scripts/gerar-certificados-mqtt.sh`) e a
   senha (cenário 1) — a CA antiga não é mais confiável.
4. Conferir `panel/data/events.json` e o relatório de economia contra o
   consumo real das tomadas; descartar leituras do período comprometido.
5. Subir tudo e rodar o e2e (`bash /tmp/mqtt-e2e/run-e2e.sh` ou
   `scripts/test-e2e-local.sh`) antes de voltar a confiar na telemetria.

## 3. Painel sob abuso (rajada de requisições / tentativa de comando)

1. O rate limiting (120 GET/min, 30 POST/min por IP, 429 + `Retry-After`)
   já segura a rajada — conferir o log do painel pelos 429.
2. Se o abuso vier de um IP específico, bloquear no firewall da máquina
   (o painel só escuta em `127.0.0.1:3000` — abuso externo exige que
   alguém tenha exposto a porta; fechar a exposição).
3. Se um comando indevido chegou a uma tomada, desligar a tomada pelo
   painel e revisar `panel/data/events.json` (quem/o quê/quando).
4. Girar `MQTT_PASS` e `SERVER_SECRET` se houver suspeita de sessão
   roubada.

## 4. Firmware com falha (tomada não responde / standby errado)

1. Conferir o log do broker: a tomada publica telemetria? Se não, o
   problema é rede/Wi-Fi, não segurança.
2. Rodar os testes do firmware (`pio test -e native`) e comparar o
   comportamento de standby com o simulador (`simulator/`, mesmas regras).
3. Se a falha for de segurança (ex.: aceita comando sem autenticação),
   tratar como cenário 2 (regenerar credenciais) e corrigir o firmware
   antes de republicar.
4. Nunca publicar firmware novo sem `pio run -e esp32dev` + `pio test -e
   native` verdes.

## 5. Exposição acidental (porta ou dado publicado sem querer)

1. Fechar a exposição na hora (`docker compose down` ou remover o
   mapeamento de porta) — **substituição primeiro**: nunca apagar o
   serviço sem a versão correta já no ar.
2. Verificar o que vazou: `docker compose ps` (portas publicadas),
   `mosquitto.conf` (listeners), `panel/data/events.json` (dados).
3. Se telemetria ou credencial vazou para fora da máquina, girar a senha
   do broker e os certificados (cenários 1 e 2).
4. Registrar o ocorrido no `docs/THREAT-MODEL.md` (seção de exceções)
   com causa, correção e trava para não repetir.

## Contatos e registros

- Dono/operador: Manoel Victor Duarte (único operador).
- Registro: abrir issue no repositório com o cenário, a hora, o que foi
  feito e o que ficou pendente — nada de incidente sem registro.
- Após qualquer incidente, re-rodar o CI completo no `main` e o e2e
  local antes de declarar o sistema íntegro de novo.
