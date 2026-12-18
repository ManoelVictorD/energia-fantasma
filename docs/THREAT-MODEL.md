# energia-fantasma — Modelo de Ameaça

## Ativos
- A telemetria de consumo da casa (revela rotina: quando há gente em casa,
  quando dormem — dado sensível por inferência, mesmo sem nome).
- A senha do Wi-Fi e as credenciais MQTT (firmware).
- A tarifa configurada e o histórico de eventos (o que foi medido, quando).
- A decisão do usuário de desligar aparelhos (o painel informa; ninguém
  desliga nada sozinho nesta versão).

## Atacantes e cenários

| Ameaça | Impacto | Controle |
|---|---|---|
| Alguém na rede local publica telemetria falsa | Painel mostra consumo errado; relatório de economia mente | O painel é informativo (não atua); validação de faixa descarta leitura absurda; broker com auth + só localhost no compose |
| Alguém publica comando falso no MQTT | Zera o acumulado ou muda o modo do simulador | Comandos por allowlist; `zerar_acumulado` só afeta acumulado (nunca desliga aparelho); broker com auth |
| Broker exposto à internet | Telemetria da casa e comandos acessíveis de fora | `listener 8883 127.0.0.1` (só TLS, sem listener em claro) + compose em 127.0.0.1 + `allow_anonymous false`; painel/simulador recusam `mqtt://` (ESP-09); documentado "nunca exponha" |
| Credencial MQTT/Wi-Fi vazada no repo | Acesso à rede local e ao broker | `secrets.h` e `.env` no `.gitignore`; só `.example` commitado; Gitleaks com histórico completo no CI; secret scanning + push protection |
| Tarifa maliciosa/inválida via API | Custo em R$ mente (ex.: tarifa negativa → custo negativo) | Validação server-side (0,01–10 R$/kWh); entrada fora da faixa → 400, nunca calculada |
| Telemetria malformada (JSON, tipo errado, potência absurda) | Crash do painel ou custo inflado | Validação de toda leitura antes de usar; dado ruim é descartado; acumulador ignora intervalo absurdo e valor fora da faixa; testes adversários |
| Dependência comprometida (supply chain) | Código malicioso no build | Lockfiles versionados; Dependabot; Trivy fs no CI; Actions fixadas por SHA + actions.lock; Semgrep SAST com SARIF |
| Sensor com leitura errada (burden errado, ruído) | Falso standby ou consumo inventado | Banda de standby + sustentação de 10 min; fail-safe: fora da faixa → evento de falha; calibração documentada |
| Interceptação do tráfego local | Leitura da rotina da casa | TLS 8883 com CA local no broker, painel, simulador e firmware (fail-closed sem CA; texto claro recusado); sem dado pessoal no payload |
| Falta de energia / MQTT fora do ar | Perda de telemetria | Firmware acumula localmente; painel serve o último estado e avisa; degradação graciosa, nunca crash |

## O que NÃO é ameaça deste projeto
- O projeto não guarda dado pessoal (sem nome, endereço ou telefone — só
  IDs de tomada e watts).
- O projeto não promete medição fiscal: a potência aparente do SCT-013 é
  uma estimativa, e o README/painel dizem isso.
- O projeto não desliga aparelhos sozinho: não há atuador nesta versão.

## Mapa OWASP (Top 10:2025 web + API Top 10:2023)
- A01 Broken Access Control — broker com auth; API local-only (127.0.0.1).
- A02 Security Misconfiguration — headers (CSP, nosniff, frame DENY); sem
  segredo em código; compose sem exposição externa.
- A03 Supply Chain — lockfiles, Dependabot, Trivy, SHA pins, actions.lock.
- A04 Cryptographic Failures — sem segredo em texto claro; credencial só em
  `.env`/`secrets.h` (não commitados). TLS no broker: roadmap (ver exceções).
- A05 Injection — validação de entrada em toda rota e em toda leitura MQTT;
  comando por allowlist; sem SQL.
- A06 Insecure Design — fail-safe (falha de sensor → evento, nunca "normal");
  sem atuador automático.
- A07 Authentication Failures — MQTT com usuário/senha; sem auth caseira no
  painel (serviço local).
- A08 Integrity Failures — SBOM na release; CI verde obrigatório.
- A09 Logging/Alerting — logs sem credencial; eventos persistidos localmente.
- A10 Mishandling of Exceptional Conditions — erro em validação/autorização
  resulta em negação/descarte, nunca em liberação (fail-closed); MQTT fora
  do ar degrada com aviso, nunca crash.
- API Top 10:2023 — BOLA: telemetria só das tomadas conhecidas; rate limiting
  aplicado em todas as rotas `/api/*` (ver `docs/TESTE-ADVERSARIO.md`).

## Exceções registradas (baseline — regra 23)
| # | Item | Justificativa | Risco | Gatilho de revisita | Prazo |
|---|---|---|---|---|---|
| E1 | TLS no broker MQTT local — RESOLVIDO em 2026-12-08 | Config TLS reposta (`mosquitto/mosquitto.conf`: listener 8883 + cafile/certfile/keyfile, sem listener 1883) e `docker-compose.yml` com `mqtts://mosquitto:8883` + volume de certs; painel e simulador passam a CA e falham fechados sem ela; firmware com `WiFiClientSecure` + `setCACert` (ramo verificado com `pio run -e esp32dev` SUCCESS); end-to-end com o Mosquitto real 2.0.21 passou em 2026-12-08 (TLS sem CA rejeitado, texto claro recusado, telemetria + comando + rate limiting OK) — ver `docs/TESTE-ADVERSARIO.md` | Alguém na rede local lê a telemetria (rotina da casa) | — | — |
| E2 | Rate limiting na API do painel — RESOLVIDO em 2026-12-08 | Hook `onRequest` em `/api/*` com baldes GET/POST por IP (120 GET/min, 30 POST/min), 429 + `Retry-After`; rajada ao vivo de 150 GETs retornou 34×429; teste `panel/server/rateLimit.test.mjs` 4/4 e passo no CI — ver `docs/TESTE-ADVERSARIO.md` | DoS local por processo da própria máquina | Se o painel ganhar exposição em rede ou auth multiusuário | — |

> Nota: o firmware FOI compilado localmente nesta versão (`pio run -e esp32dev`
> — SUCCESS; `pio test -e native` — 9/9), então não há exceção de build local.
>
> Nota (auditoria de dependências, 2026-12-08): o `npm audit --audit-level=high`
> NÃO completou localmente — o endpoint da npm (`/-/npm/v1/security/advisories/bulk`)
> deu timeout de rede duas vezes (inclusive com `--fetch-timeout=120000`), por
> limitação da rede/proxy deste ambiente, não por achado. No lugar, a verificação
> local foi feita na GitHub Advisory Database (via API): 109 pacotes de runtime
> + 95 pacotes de dev conferidos um a um — nenhum com vulnerabilidade
> HIGH/CRITICAL conhecida após as correções. A verificação encontrou e CORRIGIU
> na mesma passada (regra 23): fastify 5.2.1 → 5.12.8 (vários HIGH, ex.:
> GHSA-667r-xxjv-c9mm, GHSA-p68q-wchp-6fh7, GHSA-hwr6-493r-vm6h, GHSA-9q9j-q6p8-xq58),
> vite 6.0.3 → 6.4.6 (HIGH GHSA-587h-7wmj-h5pm e GHSA-p9ff-h696-f583),
> vitest 2.1.8 → 3.2.7 (CRITICAL GHSA-9crc-q9x8-hgqq e GHSA-5xrq-8626-4rwp) e
> `overrides` de tinypool → 2.1.2 (CRITICAL GHSA-5gmw-xhrv-c9v3 e
> GHSA-85c8-ppgw-ccpr; o vitest 3 ainda depende de tinypool 1.x, por isso o
> override). Dois advisories HIGH encontrados foram RETIRADOS pelos autores
> (esbuild GHSA-gv7w-rqvm-qjhr e picomatch GHSA-fc5q-39xc-vjpf) — não são
> achados. O job `audit` do CI (`npm audit --audit-level=high`, bloqueante) é
> a verificação autoritativa e roda na rede do GitHub — se ele falhar, o main
> não fica verde.

## Disposições do OSSF Scorecard (alertas de maturidade, não de vulnerabilidade)

Os alertas abaixo são do Scorecard e medem **maturidade de processo**,
não vulnerabilidades no código. Estão documentados aqui com o motivo,
não ignorados:

- **SASTID:** o SAST (Semgrep) roda no CI em todo push e o relatório
  SARIF é enviado ao code scanning. Job CodeQL (`security-extended`,
  `javascript-typescript`) adicionado em 08/12 — o CodeQL é a ferramenta
  que o Scorecard reconhece no check SAST (nos repos irmãos do lote o
  SASTID fechou com o job CodeQL em push direto, sem PR). Se o SASTID
  não fechar na próxima análise do Scorecard, a hipótese "só detecta
  com PR merged" fica confirmada e esta disposição volta a valer.
- **CodeReviewID:** não há processo de revisão por PR — o repo é
  individual e os pushes são diretos do dono. Não é um defeito de
  segurança do código; é uma decisão de fluxo documentada.
- **MaintainedID:** o repo foi criado em 07/12/2026 (1 dia na auditoria
  de 08/12) — o Scorecard exige 90 dias de histórico. Desaparece com o
  tempo; não há ação a tomar.
- **FuzzingID:** não há integração com OSS-Fuzz nem fuzzer contínuo —
  não aplicável a este projeto; a cobertura é feita por testes
  adversários e testes de unidade do firmware/simulador/painel.
- **CIIBestPracticesID:** o projeto não tem o selo de melhores práticas
  da OpenSSF (CII). Pode ser buscado no futuro; não bloqueia nada.
- **PinnedDependenciesID — `containerImage` (corrigido, 08/12/2026):**
  os dois `FROM node:24.24.0-alpine` do `panel/Dockerfile` foram
  fixados por digest (`@sha256:116b80…`, o digest da tag no Docker
  Hub), fechando os dois alertas; a imagem do Mosquitto no compose
  também foi fixada por digest
  (`eclipse-mosquitto:2.0.21@sha256:94f5a3d7…`) na auditoria de 08/12.
- **PinnedDependenciesID — `pipCommand` (resolvido, 08/12/2026):** o
  workflow não tem mais nenhum comando `pip install` — o Semgrep é
  instalado só via `pipx install semgrep==1.188.0` (pin de versão) e o
  fallback `pip install` foi removido do `ci.yml`. Sem comando pip, o
  sub-item não se aplica e o alerta do Scorecard fechou. (O porquê de
  não usar `requirements.txt` com hash: o semgrep 1.188.0, o mais
  recente, exige `mcp==1.29.0` exato, e fixar esse hash criaria um
  alerta HIGH do Dependabot — GHSA-qx49, corrigido só no mcp 1.30.0.
  Não foi usado arquivo `requirements.txt` com hash neste repo.)
- **PinnedDependenciesID — `downloadThenRun` em
  `scripts/test-e2e-local.sh:132` (corrigido, 08/12/2026):** o Scorecard
  sinalizava o padrão `curl … | node -e` como "baixar e executar". Era
  um falso positivo (o `curl` buscava `http://127.0.0.1:$PANEL_PORT/
  api/relatorio` — o painel local que o próprio script subiu — e o
  `node -e` só fazia o parse do JSON), mas o padrão foi removido mesmo
  assim no commit `6c0c4d7`: a resposta agora vai para um arquivo
  temporário antes da validação. O alerta deve fechar no próximo
  rescan do Scorecard.
- **VulnerabilitiesID:** reflete os alertas do Dependabot. Correção da
  auditoria de 08/12: o simulador estava em vitest 3.2.7 com 3 alertas
  MEDIUM abertos (GHSA-82fw-gwwq-j7x9 em vitest e @vitest/mocker,
  GHSA-qxg6-89mg-rqv8 em @vitest/mocker). Corrigido: vitest `3.2.7 →
  ^4.1.12` (o 4.1.12 cobre os dois GHSAs, corrigidos em 4.1.11 e
  4.1.12), @vitest/mocker 4.1.12 no lock, 32/32 testes do simulador +
  typecheck verdes. **Os 3 alertas já fecharam** (Dependabot: 0
  abertos, conferido ao vivo em 08/12). Se um novo alerta surgir, o
  Dependabot abre PR e a correção segue a regra 23.

## A5 — secret scanning avançado (indisponível na conta pessoal)

Os controles `secret_scanning_non_provider_patterns` e
`secret_scanning_validity_checks` (baseline A5) **não existem para
este repositório**: o GitHub só os oferece para repositórios de
**organização** no plano Team com Secret Protection. Verificado em
08/12/2026 por API (PATCH sem efeito) e pela interface web — as opções
não aparecem nas configurações do repositório, porque a conta é
pessoal. **Compensação vigente:** o Gitleaks roda no CI com varredura
de histórico completo e cobre segredos genéricos (o que os padrões
não-provedores cobririam); o secret scanning e o push protection do
GitHub estão ativos. Ligar esses dois controles exigiria transferir o
repositório para uma organização no GitHub Team (plano pago) — decisão
do Manoel, não tomada aqui.

## Auditoria 08/12 — conformidade (regras 1–23 + baseline)

- **A15 (branch protection):** ativa no `main`, verificada via API em 08/12 — exige os jobs do CI (test, firmware, audit, gitleaks, trivy, semgrep, codeql, sbom, lockfile, zizmor), sem exigir PR.
- **A26 (plano de incidente):** criado em `docs/INCIDENT-RESPONSE.md` (5 cenários: credencial vazada, broker comprometido, painel sob abuso, firmware com falha, exposição acidental) — antes não existia nenhum plano documentado.
- **A3 (SBOM):** o job `sbom` já existia no CI; os 3 alertas do Dependabot do simulador foram fechados com o bump do vitest (ver VulnerabilitiesID acima).
- **A32 (runtime):** Node 24.24.0 fixado no CI (×3) e nos `engines`; sem Python como runtime.
  - **Passada 2 (09/12/2026):** a passada 1 marcou "engines sem versão
    Node identificável" olhando só o `package.json` da raiz — ele era um
    stub sem `engines` (só `panel/` e `simulator/` tinham). O runtime já
    era pinado onde roda (setup-node 24.24.0 ×3 + check de versão no job
    de testes + `engines` nos dois pacotes); mesmo assim o `engines:
    {node: >=24.24.0}` foi adicionado também ao `package.json` da raiz
    nesta passada, para o item ficar identificável em qualquer leitura.
- **A17 (SHA pins):** actions fixadas por SHA + `actions.lock`; imagens por digest (panel + Mosquitto).
- **Item contestado (hash pinning do Semgrep):** neste repo o Semgrep já era instalado por pin de versão (`pipx install semgrep==1.188.0`, com fallback pip) e nunca houve arquivo de requirements — a posição documentada aqui (pin de versão como mitigação) é a mesma adotada pela auditoria dupla nos demais repos do lote. Alternativa documentada no lote: fixar o Python 3.12 no CI via setup-python + manter o arquivo — decisão pendente do Manoel/pai.
- **E1 (TLS do broker):** ver a correção na tabela de exceções acima — o lado broker está pendente de reposição pelo executor dedicado (item rastreado, não dado como concluído).

## Divulgação
Ver `SECURITY.md`.

- **Canary token (A49):** PLANTADA 11/12 — URL: https://canarytokens.com/articles/static/3br3x5q5dcrrn9ejc6j35fhy0/index.html, alerta para victorduarterabelo@gmail.com (tipo URL, nunca credencial). Se ela for acessada, alguém está bisbilhotando o repositório.
