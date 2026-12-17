# Auditoria especializada — 9 auditores (17/12/2026)

Data: 2026-12-17 (passada das 05:30 -03). HEAD auditado: `e773a817e1afab4477f7e7591b190e967b123009`.
Método: captura desktop/tablet/mobile com `capturar.py` olhada com rubrica
(sobreposição, fora de card, corte, overflow, vazio preso, `[object`, datas
pt-BR), axe-core, assinatura de layout de `auditores.py` comparada aos
vizinhos do lote, percurso de usuário exercido no navegador, suíte do repo
antes/depois. Evidência bruta (screenshots, JSON de captura/axe/percurso,
assinaturas) em `hidden_files/auditoria-especializada-2026-12-17-0530/evidencia (goal seven-per-day-github-projects-program)/energia-fantasma/` e arquivos do lote na mesma pasta.

Nenhum defeito de código encontrado nesta passada. Painel capturado sem servidor (estado "sem conexão" íntegro, com ranking de standby de referência) e percurso do modo simulador exercido. Console da captura estática registra 404 de `/api/*` (backend ausente) — sem pageerror. Entrega: este registro com evidência.

| Auditor | Veredito | Evidência |
|---|---|---|
| AUD-01 design/personalidade | PASSA | Identidade própria: caça ao standby/vampiros de energia, fundo escuro com amarelo elétrico e roxo; assinatura × vizinhos máxima 0,129 (ci-guardiao) |
| AUD-02 layout visual | PASSA | Desktop/tablet/mobile olhados: overflowX=0, cartões sem sobreposição/corte, ranking legível |
| AUD-03 UX/navegação | PASSA | Percurso exercido: ligar modo simulador troca para "dados sintéticos" com cenário; estados sem dados/sem conexão explicados em pt-BR |
| AUD-04 acessibilidade/performance | PASSA | `test:ui-elevacao`: axe 0 violações graves, overflow 0px, budget 245.933/309.000 bytes, regressão visual 0,000% |
| AUD-05 front-end/console | PASSA | Sem pageerror e sem innerHTML; 404 de `/api/*` só na captura sem backend, com banner de reconexão automática |
| AUD-06 back-end/segurança | PASSA | Painel 7/7 (rate-limit 429 com Retry-After, Host forjado anti DNS-rebinding, TLS do firmware) + simulador 34/34; MQTT com certificados gerados por script |
| AUD-07 full-stack | PASSA | ESP32→MQTT→servidor→painel e simulador sem hardware; E2E local em `scripts/test-e2e-local.sh`; limitação: hardware real não exercido nesta passada |
| AUD-08 arsenal/referências | PASSA | arsenal consultado nesta passada: `referencias-github-arsenal.md` (a11yproject, OWASP CheatSheetSeries, awesome-design-systems) e `dashboards-modernos-referencias-ideias.md` (KPI com contexto, torre de controle) → decisão: KPI com contexto em R$/mês e ranking acionável (dashboards: "onde eu ajo?") → evidência: vampiros de energia com kWh, R$/mês e % na tela |
| AUD-09 cético independente | NÃO PASSA — aguardando cético independente | Outro agente re-audita do zero com a folha de contato |

Testes: painel 7/7, simulador 34/34, UI elevação OK (sem mudança de código).
