# energia-fantasma

> **⚠ AVISO — LEIA PRIMEIRO:** os valores em R$ deste projeto são
> **ESTIMATIVAS** com base na tarifa configurada (padrão: R$ 0,85/kWh,
> estimativa ANEEL para a tarifa residencial média sem impostos, dez/2026).
> **Confira a tarifa com impostos na sua conta de luz** e ajuste no painel —
> cada distribuidora cobra um valor diferente e a conta soma ICMS, PIS/COFINS
> e bandeira tarifária. A medição com SCT-013 é de potência aparente: boa
> para ver o fantasma, não é medição fiscal.
>
> **SEGURANÇA ELÉTRICA:** este projeto mede corrente na rede (127/220 V).
> Tensão de rede MATA. Nunca monte o circuito com a rede ligada; use sensor
> SCT-013 tipo "clip" e, em dúvida, chame um eletricista. Ver
> [`docs/fiacao.md`](docs/fiacao.md).

![CI](https://github.com/ManoelVictorD/energia-fantasma/actions/workflows/ci.yml/badge.svg)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

Monitor de consumo por tomada — caçe o standby e veja a economia em R$.
ESP32, MQTT, painel web e **simulador sem hardware**.

## A dor

Aparelhos em standby consomem energia 24 h e ninguém vê. O consumo fantasma
pode ser 5–10% da conta de luz — o videogame em modo repouso, o decodificador
acordado a noite toda, o relógio do micro-ondas, o carregador esquecido na
tomada. Ver é o primeiro passo para cortar: o energia-fantasma mede o consumo
de cada tomada, mostra o custo em R$ e diz quanto você economiza desligando.

## Como rodar em 5 minutos (sem hardware — simulador)

```bash
# 1. (Opcional) Suba o broker MQTT local com autenticação
./scripts/gerar-senha-mosquitto.sh   # cria mosquitto/passwd (não commitado)
docker compose up -d mosquitto

# 2. Rode o simulador (tomadas virtuais, cenário de madrugada: só o fantasma)
cd simulator && npm install && npm run sim -- --scenario noite

# 3. Em outro terminal, suba o painel
cd ../panel && npm install && npm run build && npm start
# Abra http://127.0.0.1:3000
```

Sem broker, o simulador roda em modo seco e imprime a telemetria no terminal —
e o painel tem um **modo simulador ligável na interface** (dados sintéticos,
claramente marcados), então dá para ver tudo sem instalar nada além do Node.

Outros cenários: `--scenario normal` · `--scenario noite` (só o fantasma) ·
`--scenario ferias` (casa vazia, só a geladeira) · `--scenario sensor-fault`
(falha de sensor simulada — o painel mostra "falha", nunca finge que está
tudo bem).

## O que você vê no painel

- **Consumo ao vivo por tomada** (W agora, estado ligado/em standby/desligado)
  e gráfico de potência.
- **Custo em R$** — agora, hoje e estimado no mês, na tarifa configurada
  (editável; padrão R$ 0,85/kWh — estimativa ANEEL, ver abaixo).
- **Ranking de "vampiros de energia"** — quem mais suga em standby, por mês.
- **Relatório de economia** com 4 cenários: desligar à noite (8 h), régua com
  interruptor (100% do standby), desligar no fim de semana, desligar ao sair
  de casa (12 h) — cada um com kWh/mês, R$/mês e R$/ano.
- **Modo simulador** ligável na interface, com cenários normal/noite/férias.

Exemplo (perfis sintéticos do simulador, tarifa R$ 0,85/kWh): o fantasma de 5
tomadas soma ~15,2 kWh/mês ≈ **R$ 12,90/mês (R$ 155/ano)** — e a régua com
interruptor elimina 100% disso. A sua casa é diferente: meça com o sensor.

## A tarifa (fonte)

A tarifa padrão (R$ 0,85/kWh) é a **estimativa da ANEEL para a tarifa
residencial média brasileira sem impostos em dezembro de 2026**
(InfoTarifas/ANEEL, repercutida em dez/2026; a mediana nacional nas tarifas
homologadas da ANEEL era de R$ 0,80/kWh sem impostos, base de 07/12/2026).
Ela é um **valor editável** — nunca uma verdade fixa: cada distribuidora cobra
um valor diferente e a conta ainda soma ICMS, PIS/COFINS e bandeira tarifária.
**Confira a tarifa com impostos na sua conta de luz** e ajuste no painel.

## Com hardware (ESP32)

1. Monte conforme [`docs/fiacao.md`](docs/fiacao.md) e
   [`docs/lista-materiais.md`](docs/lista-materiais.md) (~R$ 200 para 4
   tomadas; ~R$ 90 para 1 tomada).
2. Crie o usuário/senha do broker: `./scripts/gerar-senha-mosquitto.sh`.
3. Copie `firmware/src/secrets.h.example` para `firmware/src/secrets.h` e
   preencha Wi-Fi e broker (nunca commite o `secrets.h`).
4. `cd firmware && pio run -e esp32dev -t upload` (ou `pio run` só para
   compilar). Calibre o SCT-013 com um alicate amperímetro — ver
   [`docs/fiacao.md`](docs/fiacao.md).

## Arquitetura

```
SCT-013 (até 4 tomadas)              Mosquitto (Docker, local, COM AUTH)
  └─ ESP32 (PlatformIO, C++) ──MQTT──► energia-fantasma/telemetria (retain)
       ├─ detecção de standby ──► energia-fantasma/eventos
       ├─ acumulador de energia (kWh total / standby / ativo)
       └─ decisão local (mede e acumula mesmo sem Wi-Fi)
                                        │
Painel (Fastify + React) ◄──────────────┘  • consumo ao vivo, custo em R$,
Simulador (TS, mesmos tópicos/formatos) ──► • ranking de vampiros, relatório
                                              de economia, modo simulador
```

Standby = potência entre 0,5 W e 15 W sustentada por 10 min (com histerese).
Leitura fora da faixa (0–10.000 W) é descartada e vira evento de falha.
Detalhes em [`docs/architecture.md`](docs/architecture.md) e
[`docs/THREAT-MODEL.md`](docs/THREAT-MODEL.md).

## Tópicos MQTT

| Tópico | Conteúdo |
|---|---|
| `energia-fantasma/telemetria` (retain) | `{tomadas: [{tomadaId, nome, potenciaW, tensaoV, correnteA, estado, ts}], potenciaTotalW, standbyTotalW, ts, cenario}` |
| `energia-fantasma/eventos` | `{tipo, detalhe, ts}` |
| `energia-fantasma/comando` | `{acao: "modo_noite" \| "modo_normal" \| "modo_ferias" \| "zerar_acumulado"}` e `{"acao":"tarifa","valor":0.95}` |

## Testes

```bash
cd simulator && npm test        # 32 testes Vitest (energia, custo, standby, simulador)
cd ../firmware && pio test -e native   # 9 testes C++ (energia, standby, RMS)
cd ../firmware && pio run -e esp32dev # compila o firmware (sem hardware)
cd ../panel && npm run build    # build do painel React
```

## Segurança

- MQTT no padrão seguro (ESP-09): TLS 8883 com CA local + usuário/senha
  (nunca broker aberto sem auth, sem listener em texto claro; painel e
  simulador recusam `mqtt://` e falham fechados sem CA); broker só em
  localhost no compose — nunca exponha à internet.
- Sem segredo no código: Wi-Fi e MQTT via `secrets.h`/`.env` (`.gitignore`).
- Toda entrada validada (tarifa 0,01–10 R$/kWh, comandos por allowlist,
  telemetria com faixa física) — dado ruim é descartado, nunca quebra nada.
- Fail-safe: sensor falhou → evento de falha, nunca "normal" inventado.
- O painel NÃO desliga aparelhos sozinho: não há atuador nesta versão — o
  corte é você, guiado pelo relatório.
- Reporte de vulnerabilidades: ver [`SECURITY.md`](SECURITY.md).
- **Canary token (A49):** tripwire de detecção — https://canarytokens.com/articles/static/3br3x5q5dcrrn9ejc6j35fhy0/index.html — se alguém acessar essa URL, um alerta vai para o e-mail de monitoramento do mantenedor.

## Roadmap

- Suporte a PZEM-004T (tensão + corrente + fator de potência por tomada).
- Relé de corte opt-in por tomada (desligar o standby pelo painel, com
  confirmação — nunca automático por padrão).
- Histórico mensal persistido (hoje o acumulado é por sessão) e exportação CSV.
- Alerta no WhatsApp quando um vampiro novo aparece.


Matriz de camadas de testes (baseline A65): [docs/MATRIZ-TESTES.md](docs/MATRIZ-TESTES.md).

## Como usar

Abra o `index.html` da demonstração (link no topo) ou sirva a pasta com qualquer servidor estático local.

Testes: rode a suíte do repositório antes de qualquer mudança (comando no `package.json`/CI). Contribuição: veja `CONTRIBUTING.md`.
