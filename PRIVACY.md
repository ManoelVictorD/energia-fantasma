# Privacidade — energia-fantasma

- **Telemetria de terceiros: nenhuma.** Sem analytics, pixel ou fonte
  externa rastreável na demonstração.
- **Dado local fica local.** O que a interface guarda no navegador
  (localStorage/IndexedDB, quando usa) serve só ao funcionamento no
  próprio dispositivo, com expiração e caminho de apagar/exportar na
  própria interface quando há dado do usuário.
- **Minimização:** só o campo necessário à tarefa; nada de CPF, senha
  ou dado sensível em log, URL ou armazenamento em claro.
- **Base legal e finalidade:** execução da tarefa pedida pelo usuário;
  nenhum compartilhamento com terceiros além do serviço que o próprio
  usuário configurar explicitamente.
- **Direitos:** apagar os dados locais do navegador encerra o
  tratamento local; dúvidas pelo canal do SECURITY.md.

## Programa de governança em privacidade (LGPD, art. 50, 2026-12-27)

O dado deste produto é o consumo elétrico por tomada, e ele revela
rotina da casa: horário de acordar, de sair e de voltar. Regras de
boas práticas: coleta só das tomadas cadastradas pelo dono, retenção
local no painel da própria casa, tarifa e histórico sem sair da rede
doméstica e nenhuma telemetria para terceiro.

Salvaguardas da avaliação de riscos: broker MQTT só com TLS e
credencial por aparelho, painel escutando em loopback por padrão,
exame de anomalia da telemetria com quarentena de leitura desviada e
comando do painel restrito a lista fechada de ações. Quem tem acesso
físico ao painel vê a rotina da casa, então o programa trata o painel
como dado sensível de fato, mesmo sem nome de pessoa.

Plano de incidente: credencial MQTT vazada se resolve trocando a
senha do aparelho e revogando a antiga no Mosquitto, com o evento de
anomalia como pista de uso indevido. Efetividade demonstrável:
histórico e eventos só em arquivos locais do painel, testes do exame
de anomalia no CI e revisão do programa a cada rotação.
