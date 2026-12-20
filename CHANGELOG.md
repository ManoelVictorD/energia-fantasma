# Changelog

Todas as mudanças relevantes deste projeto são registradas aqui
(formato inspirado em Keep a Changelog; datas em America/Sao_Paulo).

## [Não publicado]

### Segurança
- Acessibilidade (20/12/2026): skip link real no HTML servido, com âncora para o conteúdo principal focável; a verificação de teclado agora exige a âncora e o alvo, não só a classe no CSS.

- **Exemplo alinhado ao padrão seguro (ESP-09, 2026-12-18):** o
  `.env.example` sugeria `mqtt://127.0.0.1:1883` enquanto o broker só
  escuta TLS na 8883 — seguindo o exemplo, painel/simulador não
  conectavam ou o usuário era induzido a reabrir listener em texto
  claro. Agora o exemplo é `mqtts://127.0.0.1:8883` com
  `MQTT_CA_FILE=mosquitto/certs/ca.crt`, os exemplos do simulador
  idem, e painel/simulador **recusam** broker `mqtt://` em texto claro
  (fail-closed, como já faziam sem CA). Regressão em
  `panel/server/firmware-tls.test.mjs`; THREAT-MODEL e README
  atualizados (TLS no broker já existia — saiu do roadmap).
