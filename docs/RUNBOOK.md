# Runbook de operação: energia-fantasma

Procedimento derivado do README, dos workflows em `.github/workflows/`
e de `docs/SLO.md` e `docs/ROLLBACK.md` deste repositório. Nada aqui
foi inventado: sem endpoint, contato ou etapa que o repositório não
tenha.

## Escopo

Monitor de consumo por tomada com ESP32, MQTT e painel web, com simulador sem hardware. Os valores em reais são estimativas pela tarifa configurada e a medição com SCT-013 é de potência aparente, não medição fiscal. Não há workflow de Pages neste repositório: o painel roda local, servido pelo próprio projeto.

## Subida local

```bash
./scripts/gerar-senha-mosquitto.sh
docker compose up -d mosquitto
cd simulator && npm install && npm run sim -- --scenario noite
cd ../panel && npm install && npm run build && npm start
```

Segurança elétrica primeiro: nunca monte o circuito com a rede ligada; sensor SCT-013 tipo clip e, em dúvida, eletricista, como manda o README e `docs/fiacao.md`.

## Publicação

Push na branch principal dispara `ci.yml`, `canary-trava.yml`, `fuzz.yml`, `mutacao.yml`, `pre-commit.yml`, `scorecard.yml`, `secret-scan.yml` e `socket.yml`. O workflow `release.yml` cuida das releases. Não há publicação automática de site: quem opera sobe broker, simulador ou painel na própria rede.

## Saúde e verificação

O `docs/SLO.md` pede demonstração e serviço disponíveis e íntegros, com orçamento de erro mensal de 1% das verificações de uptime. Confira `uptime.yml`, o painel abrindo com console limpo, o broker Mosquitto aceitando só conexão autenticada e a tarifa configurada conferindo com a conta de luz do usuário.

## Incidente

- Painel sem dado: separe as camadas, sensor e ESP32, broker MQTT com autenticação, acumulador e painel. A decisão local mede e acumula mesmo sem Wi-Fi.
- Valor em reais estranho: confira a tarifa configurada antes de suspeitar da medição; o padrão do README é estimativa.
- Roteiro geral em `docs/INCIDENT-RESPONSE.md`.
- Registre o observado, o commit em produção e o horário antes de
  corrigir. Correção entra pelo fluxo normal, com CI verde, nunca por
  edição direta no artefato publicado.
- Vulnerabilidade ou segredo exposto nunca vai para issue pública:
  siga o canal privado de `SECURITY.md`.

## Rollback

- Identifique a última release ou tag boa em GitHub Releases.
- Restaure o artefato dela (imagem ou binário da release) sem tocar dado do usuário.
- Verifique depois: painel abrindo, console limpo e suíte verde no commit restaurado.
- Registre causa e correção no `CHANGELOG.md` antes de nova release.
- Exercite este roteiro a cada release maior, como pede
  `docs/ROLLBACK.md`.

## Contatos e papéis

- Mantenedor: conta `ManoelVictorD` no GitHub, dona do repositório.
- Dúvida de uso e bug: templates de issue do repositório, sem dado
  pessoal nem segredo, conforme `SUPPORT.md`.
- Segurança: somente o relato privado descrito em `SECURITY.md`.
- Não há plantão, telefone nem e-mail de suporte publicados neste
  repositório; não prometa prazo fora de `SUPPORT.md` e `docs/SLO.md`.
