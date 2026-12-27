# Firmware — molde ESP-09

Watchdog ligado, LWT/ultima vontade no broker, OTA assinado com
rollback A/B, TLS fail-closed (sem texto puro com credencial/comando),
heartbeat periodico e HIL/bancada documentados antes de campo.
Item que o hardware atual nao suporta fica registrado aqui com o
motivo fisico, nunca como excecao silenciosa.

## Telemetria do aparelho e exame de anomalia (2026-12-27, A183)

Inventário do que o ESP32 coleta e publica em
energia-fantasma/telemetria, com retenção: por tomada, tomadaId,
potenciaW, tensaoV, correnteA, estado e ts, mais eventos em
energia-fantasma/eventos e presença em energia-fantasma/status.
Nenhum dado pessoal, nenhum identificador de pessoa, nenhuma escuta de
ambiente: só potência elétrica das tomadas cadastradas.

Exame de desvio (ETSI EN 303 645, provisão 5.10, item 5.10-1), feito
no painel ao receber cada leitura, em
panel/server/telemetriaAnomalia.mjs: salto maior que 4000 W entre
leituras vizinhas da mesma tomada, corrente fora de 35 por cento do
esperado por potência e tensão, carimbo mais de 5 minutos no futuro,
mesmo carimbo com valor diferente e rajada acima de 120 mensagens por
minuto. Mitigação registrada: a leitura anômala fica em quarentena,
não acumula energia nem vira estado, e o desvio vira evento visível
para o dono conferir a fiação do SCT-013 ou trocar a credencial MQTT
do aparelho. Leitura normal do simulador e do firmware passa sem
desvio, provado em panel/server/telemetriaAnomalia.test.mjs.
