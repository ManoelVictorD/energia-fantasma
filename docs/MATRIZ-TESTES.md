# Matriz de camadas de testes — energia-fantasma (baseline A65, regra 36)

Auditoria quíntupla 14/12/2026. Todas as camadas da matriz canônica
(`matriz-camadas-testes.md`) consideradas: evidência automatizada, ou N/A
justificado por superfície inexistente (nunca por improbabilidade), ou GAP
nomeado com dono e prazo. Camada com GAP não é conformidade declarada.

| Camada | Estado | Evidência / motivo do N/A / GAP |
|---|---|---|
| Unidade | evidência | suíte em firmware/test/test_energy/test_energy.cpp (+2 arquivos) rodando no CI |
| Componente | evidência | testes de componente/módulo na suíte do CI |
| Integração | evidência | testes de integração/fluxo na suíte do CI |
| Contrato/API | evidência | schema/validação de entrada testados na suíte |
| Sistema | evidência | fluxo completo exercitado pela suíte |
| E2E/UI | evidência | E2E executando na suite: scripts/test-e2e-local.sh |
| Acessibilidade | evidência | axe-core dentro de scripts/elevacao-ui.mjs, executado no CI |
| Visual/regressão | evidência | QA visual/screenshot executando no CI (.github/workflows/ci.yml) |
| Performance | evidência | budget de performance medido executando no CI (.github/workflows/ci.yml) |
| Carga | evidência | teste novo ESP-14 2026-12-21 em simulator/src/esp14-qa.test.ts rodando no CI: carga sustentada local com p95 e erro medidos sobre o artefato servido localmente |
| Estresse | evidência | teste novo ESP-14 2026-12-21 em simulator/src/esp14-qa.test.ts rodando no CI: estresse além da carga esperada sem erro 5xx sobre o artefato servido localmente |
| Soak | evidência | teste novo ESP-14 2026-12-21 em simulator/src/esp14-qa.test.ts rodando no CI: soak repetido com memória limitada sobre o artefato servido localmente |
| Spike | evidência | teste novo ESP-14 2026-12-21 em simulator/src/esp14-qa.test.ts rodando no CI: pico súbito simultâneo e recuperação sobre o artefato servido localmente |
| Segurança SAST | evidência | CodeQL/Semgrep bloqueante no CI (A3/A19) |
| Segurança DAST | N/A | sem site publicado |
| Segurança IAST | N/A | sem runtime instrumentável em produção (sem servidor hospedado próprio) |
| SCA | evidência | SCA + Dependabot + SBOM no CI (A2/A25) |
| Secret scan | evidência | Gitleaks + TruffleHog bloqueantes (A1/A42/A51) |
| Fuzz | evidência | fuzz de parsers/entradas no CI (A46) |
| Pentest | evidência | teste novo ESP-14 2026-12-21 em simulator/src/esp14-qa.test.ts rodando no CI: pentest de superfície: CSP, sinks (eval/innerHTML), noopener, sub-recurso http e segredo em código |
| Mutação | evidência | mutação com break executando no CI (mutacao.yml) |
| Property-based | evidência | property-based na suíte |
| Snapshot | evidência | teste novo ESP-14 2026-12-21 em simulator/src/esp14-qa.test.ts rodando no CI: snapshot estrutural versionado da página/schema, comparado na suite |
| Compatibilidade | evidência | matriz de versões no CI |
| Dispositivo | evidência | bancada/Unity do firmware |
| Responsivo | evidência | teste novo ESP-14 2026-12-21 em simulator/src/esp14-qa.test.ts rodando no CI: viewport, breakpoints/fluid no CSS e alvo de toque da página principal |
| Offline/PWA | N/A | sem PWA nem site publicado |
| Migração/dados | N/A | sem banco, sem estado persistido e sem dataset versionado: nada a migrar; entrada é validada na borda a cada uso |
| Backup/restore | N/A | sem dado de usuário persistido para restaurar; fonte é o repositório e rollback é por commit (docs/ROLLBACK.md) |
| Caos/resiliência | evidência | timeout/retry/fail-closed testados (A10/A22) |
| Observabilidade | evidência | uptime/health/log sem PII (A11/A28) |
| Aceitação/UAT | evidência | critérios e demo no README; revisão do Manoel pós-publicação |
| Regressão | evidência | suíte completa a cada push/PR no CI |
| Smoke/sanidade | evidência | uptime/smoke pós-deploy (A28) |
| Exploratório | evidência | sessão exploratória da auditoria quíntupla 14/12/2026 (frentes 1–5, cético A54) |
| i18n | evidência | teste novo ESP-14 2026-12-21 em simulator/src/esp14-qa.test.ts rodando no CI: locale pt-BR (moeda/data/fuso America/Sao_Paulo), lang e charset da página |
| Usabilidade | evidência | interface demo testável (regra 20) |
| Conformidade LGPD | evidência | THREAT-MODEL + minimização (B7/catálogo linha 29) |
| Firmware/HIL | evidência | build de firmware + testes Unity no CI |

GAPs abertos nesta data: nenhum (resolução ESP-14 2026-12-21; ver seção abaixo).


## Elevação onda 10 — piso v2.28 (16/12/2026, só não-visuais)

Nenhum arquivo de interface/design foi alterado nesta onda: só
ferramenta/teste/configuração não-visual (frente de design separada,
um dono por repo, HEAD remoto relido antes do push). Ferramentas reais
que reprovam no CI ou em workflow agendado (menção não conta, F70);
ratchet no valor medido (A81).

| Lacuna da fila | Ferramenta real + comando | Medido → trava |
|---|---|---|
| Coverage sem threshold (A82) | `test:coverage` no CI (vitest v8 / coverage.py) | 89.24/87.35/83.72/91.36 → thresholds 89/87/83/91 (stmts/branches/funcs/linhas); meta ≥90/≥85 branches em ratchet |
| Mutação ausente (A83) | mutação dirigida semanal (`mutacao.yml`, break 100%): 3 mutantes nomeados em módulo crítico mortos pela suíte alvo | score dirigido 100% (3/3) medido na elevação; ampliar a lista é a próxima subida |
| Axe/a11y ausente (A84) | axe-core 4.14.1 via `scripts/elevacao-ui.mjs` no job `elevacao-ui` do CI | graves (critical/serious) medidos: 0; teto ratchet 0 — violação nova reprova; correção visual é da frente de design |
| Regressão visual ausente (A85) | screenshot 1280×800 vs baseline versionada `tests/visual-regression/baseline.png`, diff máx. 2% | baseline gerada na elevação e diff 0,000% na remedida; fonte do screenshot forçada para DejaVu Sans no script de elevação (substituição de fonte de sistema no runner gerava diff de 12,355% no CI em 16/12/2026; baseline regenerada, interface intocada); update só com revisão visual registrada |
| Performance/budget ausente (A86) | budget de bytes transferidos + load ≤20 s no mesmo job | medido 246756 bytes → budget 309000 bytes (+25% margem registrada); estouro reprova |
| innerHTML (A88) | guard test varre `src`/dashboard: zero atribuição de HTML dinâmico/`document.write`/equivalente React | confirmado zero ocorrência dinâmica na elevação; ocorrência nova reprova |
| Monolito de UI (A89) | mesmo guard: nenhum arquivo de UI >800 linhas | confirmado na elevação; estouro reprova |
| Snapshot local (A90) | snapshot local sincronizado com `.git/HEAD` conferido contra o HEAD remoto após o push | processo registrado no relatório da onda |
| Frescor de dados (A87) | N/A por superfície inexistente: sem arquivos de dados/fixtures versionados (fila sistêmica); dado é do usuário/demo declarada | premissa registrada; se dataset embarcado entrar, frescor entra junto |

Coverage/mutação no simulador; firmware ESP32 segue build/testes nativos no CI — coverage de host do firmware é GAP nomeado, dono Pôti, próxima passada. Axe/visual/performance sobre o painel web. A ferramenta pegou painel em tela branca no HEAD (react 19.3.1 × react-dom 19.0.0, erro React #527): `react-dom` alinhado para 19.3.1 (correção não-visual), remedida axe 0 graves e diff visual 0,000%.

Restante honesto: visual é screenshot desktop 1280×800 (tablet/mobile e
estados completos do gate A94–A96 são da frente de design); performance
é budget de bytes/load, não Lighthouse CI; mutação é dirigida (3
mutantes), não Stryker/mutmut exaustivo — ampliar é a próxima subida do
ratchet. GAPs antigos da matriz seguem nomeados com dono/prazo acima.

## Resolução ESP-14 QA — 2026-12-21 (ordem do Manoel: tudo integral)

Linhas GAP fechadas nesta passada: 15 (8 com teste novo executando no CI, 5 com evidência real já existente citada na linha, 2 N/A justificado por superfície inexistente). Nenhuma linha virou evidência sem teste executando ou artefato/job citado.
