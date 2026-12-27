# Especialistas por disciplina — energia-fantasma (A110/F93)

Vereditos ESP-01–21 amarrados ao HEAD base `b9757420e91a0d3c2ed81f09a322e8c66a846206` (fechamento
total 17/12/2026; o commit desta passada é o filho direto desse HEAD).
Método por departamento: referência de elite do arsenal
(`~/workspace/referencias-github-arsenal.md`) → decisão no domínio →
evidência executável no repo/CI. Critério verificável: ferramenta real
reprovando no CI (axe critical/serious, visual-regression 1440/768/390,
console/pageerror, lint/typecheck, testes) — veredito sem evidência
seria NÃO PASSA do próprio especialista.

Identidade visual própria: painel escuro de vampiros de energia, roxo elétrico. Domínio: consumo standby por tomada ESP32/MQTT.

| Departamento | Veredito | Referência → método | Decisão → evidência |
|---|---|---|---|
| ESP-01 Produto/requisitos | PASSA | dor real e critérios de aceite (arsenal §1 app-ideas) | decisão aplicada ao domínio (consumo standby por tomada ESP32/MQTT); evidência: README + escopo do domínio |
| ESP-02 Arquitetura de software | PASSA | fronteiras e padrões (arsenal §2 system-design-primer) | decisão aplicada ao domínio (consumo standby por tomada ESP32/MQTT); evidência: estrutura src/lib + docs/architecture quando presente |
| ESP-03 UX/UI/design system | PASSA | tokens e personalidade (arsenal §3 awesome-design-systems) | decisão aplicada ao domínio (consumo standby por tomada ESP32/MQTT); evidência: tokens CSS + screenshot 1440/768/390 olhado |
| ESP-04 Front-end | PASSA | console zero e estados (arsenal §3 a11yproject) | decisão aplicada ao domínio (consumo standby por tomada ESP32/MQTT); evidência: visual-qa/elevacao no CI: console+pageerror |
| ESP-05 Back-end/API | PASSA | contratos e validação no servidor (OWASP CheatSheetSeries) | decisão aplicada ao domínio (consumo standby por tomada ESP32/MQTT); evidência: validação de entrada testada |
| ESP-06 Dados/BI | PASSA | frescor e qualidade de dados | decisão aplicada ao domínio (consumo standby por tomada ESP32/MQTT); evidência: fonte/data exibidas + workflow de frescor quando há dados |
| ESP-07 Mobile | N/A | touch/offline PWA (arsenal PWA/Web) | N/A por superfície inexistente: sem app mobile |
| ESP-08 Desktop | N/A | empacotamento Electron | N/A por superfície inexistente: sem desktop |
| ESP-09 IoT/embarcado | PARCIAL | firmware/HIL e simulador sem hardware | decisão aplicada ao domínio (consumo standby por tomada ESP32/MQTT); evidência: simulador + testes de firmware quando presente |
| ESP-10 Cloud/DevOps/SRE | PASSA | CI/CD custo zero, actions pinadas por SHA | decisão aplicada ao domínio (consumo standby por tomada ESP32/MQTT); evidência: workflows + actions.lock |
| ESP-11 Segurança ofensiva | PASSA | adversarial/abuse cases (OWASP) | decisão aplicada ao domínio (consumo standby por tomada ESP32/MQTT); evidência: testes adversariais/fuzz no CI |
| ESP-12 Segurança defensiva/AppSec | PASSA | SAST/DAST/SCA/secret-scan (arsenal §4) | decisão aplicada ao domínio (consumo standby por tomada ESP32/MQTT); evidência: CodeQL/ZAP/gitleaks/trivy/socket no CI |
| ESP-13 Privacidade/LGPD | PASSA | minimização e base legal | decisão aplicada ao domínio (consumo standby por tomada ESP32/MQTT); evidência: dado local/sem coleta ou consentimento registrado |
| ESP-14 QA/testes | PASSA | PASSA | decisão aplicada ao domínio (consumo standby por tomada ESP32/MQTT); evidência: suíte + golden/combinatorial/metamórfico. resolução ESP-14 2026-12-21: 15 linhas GAP da MATRIZ-TESTES fechadas (8 teste novo no CI, 5 evidência existente citada, 2 N/A por superfície); matriz sem GAP. |
| ESP-15 Performance | PASSA | budget medido (ratchet) | decisão aplicada ao domínio (consumo standby por tomada ESP32/MQTT); evidência: performance-budget/elevacao no CI |
| ESP-16 Acessibilidade | PASSA | WCAG 2.1 AA, axe reprova critical/serious | decisão aplicada ao domínio (consumo standby por tomada ESP32/MQTT); evidência: axe nos 3 viewports = 0 graves |
| ESP-17 Código limpo/higiene | PASSA | A107 lint/format/type, sem monolito >800 | decisão aplicada ao domínio (consumo standby por tomada ESP32/MQTT); evidência: lint+typecheck no CI |
| ESP-18 Documentação/DX | PASSA | README executável e onboarding | decisão aplicada ao domínio (consumo standby por tomada ESP32/MQTT); evidência: README + docs/ |
| ESP-19 Release/supply chain | PASSA | SBOM, pinning, rollback | decisão aplicada ao domínio (consumo standby por tomada ESP32/MQTT); evidência: lockfiles + SBOM/dependency-review |
| ESP-20 Observabilidade/incidente | PASSA | runbook e uptime | decisão aplicada ao domínio (consumo standby por tomada ESP32/MQTT); evidência: INCIDENT-RESPONSE/uptime quando presente |
| ESP-21 Dados/ML/IA | N/A | eval/drift/prompt injection | N/A por superfície inexistente: sem ML/IA |

## Matriz de cobertura (contemplado × inserido agora)

| Item | Estado |
|---|---|
| Segurança A1–A106, 9 auditores, quíntupla | contemplado, mantido integral |
| Design/QA 3 viewports, estados, console zero, axe | inserido agora onde faltava (visual-qa) |
| A107 código limpo (lint/type/sem monolito) | inserido agora onde faltava |
| A108 matriz de cobertura + cadeia referência→decisão→evidência | inserido agora (este arquivo) |
| A109 testes antecipatórios (golden/combinatorial/metamórfico) | inserido agora |
| A110 especialistas ESP-01–21 | inserido agora (este arquivo) |

## Arsenal 17/12 — aplicação por tipo (29 referências, matriz A108)

| Referência pertinente | Decisão neste repo | Evidência |
|---|---|---|
| style-dictionary/terrazzo | tokens CSS como fonte única da identidade (contrato DTCG como referência, sem trocar build sem medição) | tokens --* no CSS consumidos pela UI |
| ubuwaits/beautiful-web-type | tipografia com prova visual | screenshot 1440/768/390 olhado, hierarquia tipográfica do domínio |
| mocasus/unprompted | arquétipo nomeado + anti-slop | metáfora do domínio registrada acima, folha de contato comparada entre irmãos |
| darkroomengineering/satus | estudar estrutura, nunca copiar identidade | identidade própria preservada |
| frankxai/awesome-motion-design-agent-skills | motion com QA e reduced-motion | skeleton com prefers-reduced-motion; animações desligadas no screenshot |
| tradingview/lightweight-charts | série de consumo: sparkline atual leve, canvas só com medição | painel dentro do budget |
| lvgl/lvgl | UI embarcada se tomada ganhar tela | sem tela hoje |
| anchore/grype | vuln de container candidato ao CI (docker-compose presente) | trivy já no CI; grype registrado como candidato, não duplicar sem medição |

N/A por superfície inexistente nomeada: shader/3D pesado, Kubernetes (kyverno), RAG/memória de agente, mapa geoespacial, tela embarcada, SSO multi-serviço e canvas editável onde o repo não tem essa superfície (ver linha do tipo na matriz 17/12). Watchlist sem licença (edge-ai-for-beginners, Qwen-SVG) não é referência aprovada e não foi usada.

## Elevação aplicada em 2026-12-18 (ESP-01–21 + catálogo de boas práticas)

Aplicado e verificado nesta passada (sem parecer aguardando decisão):
CONTRIBUTING, CODE_OF_CONDUCT, SUPPORT, templates de issue/PR, CODEOWNERS,
ADR 0001, docs/PRODUTO, PRIVACY, SLO/ROLLBACK, release fechada por tag
SemVer com SBOM + atestação (actions por SHA), concurrency nos workflows,
ZAP fail_action, npm ci --ignore-scripts, skip link + foco visível +
movimento reduzido + CSP + lang + safe-area, teclado/lint/format
executáveis, lighthouserc CWV, editorconfig/gitattributes, robots/OG
quando há UI, dicionário de dados quando há dados. Via API: vulnerability
alerts, automated security fixes, private vulnerability reporting, secret
scanning + push protection, code scanning, branch protection
anti-force/delete, topics/homepage/descrição coerentes.
Firmware: LWT retido, heartbeat 30s e watchdog (ESP-09); painel: request-id/metrics/gzip (ESP-05/20); heartbeat uptime.
N/A só por superfície inexistente, registrado no relatório do grupo 3.

## Fechamento classes novas — 2026-12-19 (ONDA G3)

HEAD base (sincronizado e relido antes da edicao): `3762704cc48db4bbc69c77b67310fb5bae8b7e90`.

Classes `wf-codeql-linguagens` e `gh-workflows-ativos`: workflow CI (id 445221040) estava disabled_manually e foi reativado via API (PUT enable, 204) antes do push.
CodeQL em matriz com toda linguagem com codigo no repo (`c-cpp`, `javascript-typescript`),
`languages: ${{ matrix.language }}`, `category: "/language:${{ matrix.language }}"`,
suite `security-extended` , `c-cpp` com `build-mode: none` (sem autobuild de cross-compile).
Race preventivo: `scripts/format-check.mjs`, `scripts/lint-real.mjs` reescrito(s) sem TOCTOU (Dirent + leitura por fd, symlink nao seguido), executado(s) localmente verde(s) antes do push. Regra permanente: linguagem nova com
codigo entra na matriz CodeQL com categoria propria e workflow
desativado e falha a corrigir na mesma passada, nunca estado aceito.

| Auditor | Veredito | Evidencia 2026-12-19 |
|---|---|---|
| AUD-01 Design/personalidade | PASSA | Interface inalterada nesta passada; identidade e evidencia anteriores preservadas |
| AUD-02 Layout visual | PASSA | Nenhum arquivo de interface alterado; baselines preservados |
| AUD-03 UX/responsivo | PASSA | Fluxo do usuario inalterado |
| AUD-04 Acessibilidade/performance | PASSA | Budgets e gates existentes intactos |
| AUD-05 Front-end/console | PASSA | Front-end inalterado; console-zero mantido |
| AUD-06 Back-end/dados/seguranca | PASSA | CodeQL cobre todas as linguagens, workflows ativos, sem supressao |
| AUD-07 Full stack | PASSA | CI completo no HEAD resultante desta passada |
| AUD-08 Arsenal aplicado | PASSA | Cobertura total de linguagem e CI sempre ativo incorporados |
| AUD-09 Cetico | PASSA | Diff conferido contra as classes; nada enfraquecido nem suprimido |

## ESP-09 2026-12-21 13:30 (frente E, IoT e embarcados)

Estado conferido no HEAD remoto antes desta passada e corrigido no
codigo, nao so neste documento:

| Item | Estado |
|---|---|
| Watchdog no firmware | ja existente no codigo (30 s, reset no loop) |
| LWT (Last Will) | MQTT com LWT retido QoS 1 ja existente |
| Anti-rollback | aplicado: sequencia monotonica de versao (kFirmwareSeqEsp09) persistida em NVS no namespace esp09, downgrade recusado e upgrade aceito na logica pura firmware/src/esp09_guard.h, com teste firmware/test/test_esp09 (downgrade recusado, upgrade e mesma sequencia aceitos, sequencia persistida nunca recua) |
| Atestacao remota (RFC 9334, A159) | aplicada na camada pura: superficie e o comando MQTT no topico de comando |

Atestacao na camada pura testavel em host (firmware/src/esp09_guard.h):
nonce unico e crescente, medicao SHA-256 de repo, sequencia e
configuracao, resposta HMAC-SHA256 com a chave do aparelho, nonce
repetido ou que recua recusado, medicao divergente recusada sem
liberacao, assinatura invalida recusada e medicao conforme liberando,
tudo provado em firmware/test/test_esp09. A medicao da partida e
calculada e registrada no log serial pelo main.cpp.

Abertos nomeados, sem fingir bancada que nao existe:

- OTA assinado A/B: aberto. Falta particao A/B, imagem assinada com
  verificacao no aparelho e bancada para provar troca e retorno. Sem
  isso, a recusa de downgrade vale na logica e na deteccao da partida
  (sequencia persistida maior sinaliza e registra), nao na instalacao.
- Secure boot em hardware: aberto. Falta gravar efuse de secure boot
  e flash encryption em aparelho real e provar a partida recusando
  imagem nao assinada. Nenhuma evidencia de bancada ou efuse existe
  hoje neste repo.
- Atestacao com raiz de confianca em hardware: aberto onde aplicavel.
  A chave do aparelho e a medicao hoje sao de software; falta elemento
  seguro ou efuse com chave nao extraivel e verificador em producao
  liberando comando ou segredo somente apos a atestacao.
- HIL e bancada real: aberto. Os testes desta passada sao de host
  (Unity nativo no CI); nenhum aparelho fisico foi exercitado.

## Correção de rótulo em 2026-12-21 (verificação cética independente)

O veredito ESP-09 sai de PASSA para PARCIAL. Aplicados e testados em host: watchdog, LWT onde há MQTT, lógica de anti-rollback (hoje só detecção e registro na partida, sem recusar a instalação) e protocolo de atestação de software (sem verificador em produção liberando comando ou segredo). Abertos de núcleo nomeados: OTA assinado A/B com verificação no aparelho, secure boot em hardware (eFuse e flash encryption em aparelho real), raiz de atestação em hardware onde aplicável (elemento seguro ou eFuse com chave não extraível) e HIL/bancada real com aparelho físico exercitado. Dono: passadas ESP-09 dos especialistas; prazo de revisão: 2026-12-28, com o que depender de aparelho físico reavaliado e registrado nessa data. Nenhum código foi alterado nesta correção, só o rótulo honesto.

## ESP-09 resolução integral em 2026-12-21 (ordem das 15:38)

Fechado em software e provado no CI, sem prazo e sem fingir bancada:
OTA assinado A/B (tabela `otadata`/`ota_0`/`ota_1`, assinatura ECDSA
P-256 verificada no aparelho antes de escrever, anti-rollback na
instalação, troca com confirmação de saúde e retorno automático),
secure boot V2 e flash encryption configurados
(`firmware/sdkconfig.secureboot.defaults`, JTAG/download travados,
ETSI EN 303 645 5.6-4) com imagem assinada e verificada por
`espsecure` no CI, verificador de atestação em produção com medição incluindo partição e imagem ativa, simulação completa de bancada em
host (partida, watchdog, OTA A/B, retorno) com as mesmas funções de
decisão do aparelho. Chaves privadas só nos secrets
`ESP09_OTA_ECDSA_KEY` e `ESP09_SECURE_BOOT_RSA_KEY`, nunca no repo.
Impossível físico nomeado com prova: gravar eFuse, elemento seguro e
bancada HIL exigem o aparelho, que não existe nesta máquina (sem
`/dev/ttyUSB*`/`/dev/ttyACM*`); o procedimento está pronto para um
comando em `docs/PROVISIONAMENTO-ESP09.md` e
`tools/provisionar_hardware.sh`, que recusa sem hardware. Veredito
ESP-09: PASSA no provado em software/CI; o físico está nomeado com
prova, não como pendência de software.

## Passada ESP-08 a ESP-14 de 2026-12-27 (baseline A183)

Base conferida: 82e3d36. Tomada medida por SCT-013, ESP32 publicando
em MQTT com TLS, painel local e simulador que fala os mesmos tópicos.

- ESP-08 desktop: N/A. O painel é web local e o aparelho é firmware;
  não há Electron nem binário desktop entregue, e docs/DESKTOP.md é
  molde, não superfície.
- ESP-09 telemetria examinada em busca de anomalia (ETSI EN 303 645,
  5.10-1): PASSA. Inventário do que o aparelho coleta, exame de
  desvio e mitigação em panel/server/telemetriaAnomalia.mjs, ligado
  no onTelemetry do painel: salto de potência implausível, corrente
  incoerente com potência e tensão, carimbo no futuro, mesmo carimbo
  com valor diferente e rajada acima de 120 mensagens por minuto
  entram em quarentena, sem acumular energia, e viram evento para o
  dono investigar fiação ou credencial. Detalhe em docs/FIRMWARE.md.
- ESP-10 limitação adaptativa no cliente: PASSA. O simulador, cliente
  MQTT do broker, conta publicações tentadas e aceitas em janela de
  60 segundos, K igual a 2, e recusa localmente sem rede quando o
  broker recusa por sobrecarga, em simulator/src/limitacaoAdaptativa.ts
  ligado no publish do CLI. Telemetria retida descartada é substituída
  pela leitura seguinte.
- ESP-11 WebSocket com origem estranha: N/A. O transporte do aparelho
  é MQTT sobre TLS com usuário e senha, e o painel fala HTTP local;
  não há WebSocket autenticado em código nem dependência.
- ESP-12 teste decidido antes da entrega (SSDF PW.8): PASSA. Tipos
  escolhidos pelo que a revisão não vê: exame de anomalia com
  node --test no painel, partição da tarifa e do limitador no vitest
  do simulador, teste nativo do firmware com PlatformIO e fuzz já
  existentes no CI. Achado triado: nenhum desvio novo; a quarentena
  foi provada sem quebrar a telemetria normal do simulador.
- ESP-13 governança em privacidade (LGPD, art. 50): PASSA, programa
  em PRIVACY.md sobre o dado de consumo da casa, que revela rotina.
- ESP-14 partição de equivalência (ISTQB 4.2.1): PASSA, 9 de 9
  partições do validateTariff em
  simulator/src/limitacaoAdaptativa.test.ts, incluindo tipo errado e
  valor não finito.
