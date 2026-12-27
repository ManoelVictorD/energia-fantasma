# SLO e recuperação — energia-fantasma

- **Objetivo:** demonstração/serviço disponível e íntegro; orçamento
  de erro mensal de 1% das verificações de uptime (quando há uptime).
- **Detecção:** workflow de uptime/console do CI; falha abre alerta e
  só fecha com recuperação verificada, nunca por silêncio.
- **Recuperação:** rollback pela release anterior (docs/ROLLBACK.md);
  dado local do usuário não é tocado pela recuperação.
- **Revisão:** SLO e orçamento revistos a cada rotação de especialistas.

## Limitação adaptativa do cliente MQTT (2026-12-27, A183)

Cliente coberto: o simulador publicando telemetria e eventos no
Mosquitto. Janela declarada de 60 segundos, K igual a 2, probabilidade
de aceitar igual a max(0, (aceitos menos 2 vezes recusados) dividido
por tentados mais 1). Com o broker recusando tudo, a probabilidade
zera após a primeira recusa e as publicações seguintes são recusadas
no próprio processo, sem pacote na rede, até a janela virar. O ritmo
normal do cenário é de poucas mensagens por minuto, então o limitador
só aparece sob sobrecarga real do broker. O firmware publica no mesmo
ritmo declarado e a rajada acima de 120 por minuto é tratada como
anomalia no painel.
