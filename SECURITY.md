# Política de Segurança — energia-fantasma

## Reportando uma vulnerabilidade

Encontrou um problema de segurança? **Não abra uma issue pública.**

Envie um e-mail para **victorduarterabelo@gmail.com** com o assunto
`[energia-fantasma] Vulnerabilidade` e:

1. Descrição do problema e o impacto que você vê;
2. Passos para reproduzir (se houver);
3. Versão/commit em que encontrou.

Prazo de resposta: até **5 dias úteis** para o primeiro retorno; correção de
itens críticos em até **30 dias**. Se o problema for confirmado, você será
creditado no CHANGELOG (se quiser).

## O que o projeto faz com os seus dados

- **Nada sai da sua casa.** Telemetria, eventos e tarifa ficam no seu
  computador/rede local (Mosquitto + arquivos em `panel/data/`). Não há conta
  em nuvem, telemetria externa ou envio de dados a terceiros.
- **Sem dado pessoal.** O projeto registra só IDs de tomada, watts, estados e
  eventos — nenhum nome, endereço, telefone ou identificador pessoal.
- **Consumo revela rotina.** Mesmo sem nome, o consumo de energia mostra
  quando há gente em casa. Por isso o broker usa usuário/senha, escuta só em
  localhost no compose e **nunca deve ser exposto à internet**.

## Medidas de segurança (resumo)

- MQTT com autenticação obrigatória; segredos só em `.env`/`secrets.h`
  (nunca commitados); Gitleaks + secret scanning + push protection.
- Validação de toda entrada (tarifa, comandos, telemetria); dado inválido é
  descartado, nunca executado.
- Headers de segurança no painel (CSP restritiva, nosniff, frame DENY).
- CI com auditoria de dependências, SAST (Semgrep), Trivy, Scorecard e
  Actions fixadas por SHA.
- Fail-safe: falha de sensor vira evento, nunca "normal" inventado.

Detalhes no modelo de ameaça: [`docs/THREAT-MODEL.md`](docs/THREAT-MODEL.md).
