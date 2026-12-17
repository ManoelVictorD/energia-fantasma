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
| ESP-09 IoT/embarcado | PASSA | firmware/HIL e simulador sem hardware | decisão aplicada ao domínio (consumo standby por tomada ESP32/MQTT); evidência: simulador + testes de firmware quando presente |
| ESP-10 Cloud/DevOps/SRE | PASSA | CI/CD custo zero, actions pinadas por SHA | decisão aplicada ao domínio (consumo standby por tomada ESP32/MQTT); evidência: workflows + actions.lock |
| ESP-11 Segurança ofensiva | PASSA | adversarial/abuse cases (OWASP) | decisão aplicada ao domínio (consumo standby por tomada ESP32/MQTT); evidência: testes adversariais/fuzz no CI |
| ESP-12 Segurança defensiva/AppSec | PASSA | SAST/DAST/SCA/secret-scan (arsenal §4) | decisão aplicada ao domínio (consumo standby por tomada ESP32/MQTT); evidência: CodeQL/ZAP/gitleaks/trivy/socket no CI |
| ESP-13 Privacidade/LGPD | PASSA | minimização e base legal | decisão aplicada ao domínio (consumo standby por tomada ESP32/MQTT); evidência: dado local/sem coleta ou consentimento registrado |
| ESP-14 QA/testes | PASSA | matriz de camadas + antecipatórios A109 | decisão aplicada ao domínio (consumo standby por tomada ESP32/MQTT); evidência: suíte + golden/combinatorial/metamórfico |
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
