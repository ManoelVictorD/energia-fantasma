# energia-fantasma — Arquitetura

## Validação da dor (6 perguntas — seção 8 de `conhecimento-engenharia.md`)

1. **Quem paga:** família e pequena empresa com conta de luz alta (quem sente a
   conta no fim do mês).
2. **Qual dor:** aparelhos em standby consomem energia 24 h e ninguém vê — o
   consumo fantasma pode ser 5–10% da conta.
3. **O que usa hoje:** nada — ninguém mede consumo por aparelho.
4. **Quanto vale resolver:** ~15 kWh/mês de fantasma numa sala típica (5 tomadas)
   ≈ R$ 13/mês (R$ 155/ano) na tarifa de referência; numa casa inteira, mais.
   O valor exato depende da casa — por isso o projeto MEDE, não chuta.
5. **Como descobre o produto:** busca "economizar energia elétrica" e "consumo
   standby"; conteúdo sobre conta de luz.
6. **Menor entregável que prova o valor:** monitor por tomada + custo em R$ +
   relatório de economia, com simulador sem hardware.

## Visão geral

```
SCT-013 (até 4 tomadas)              Mosquitto (Docker, local, COM AUTH)
  └─ ESP32 (PlatformIO, C++) ──MQTT──► energia-fantasma/telemetria (retain)
       ├─ detecção de standby ──► energia-fantasma/eventos
       ├─ acumulador de energia (kWh total / standby / ativo)
       └─ decisão local (mede e acumula mesmo sem Wi-Fi)
                                        │
Painel (Fastify + React) ◄──────────────┘  • consumo ao vivo por tomada
Simulador (TS, mesmos tópicos/formatos) ──► • custo em R$ (tarifa editável)
                                            • ranking de vampiros, relatório
                                              de economia, modo simulador
```

## Decisões (ADRs)

1. **Monólito modular, sem nuvem.** Tudo local: Mosquitto + painel no mesmo
   host ou na mesma rede. Sem conta em nuvem, sem dado saindo de casa (LGPD
   por desenho: o consumo de energia revela rotina — fica em casa).
2. **MQTT com usuário/senha (nunca anônimo).** O gas-seguro usava broker sem
   auth na rede local; aqui a auth é obrigatória desde a v1 (baseline A1/A5
   aplicada ao broker): `allow_anonymous false` + `password_file`. O broker
   escuta só em localhost no compose.
3. **Tarifa como dado editável, nunca fixa.** Padrão R$ 0,85/kWh (estimativa
   ANEEL, dez/2026 — ver `simulator/src/energyMath.ts`). A conta real soma
   ICMS, PIS/COFINS e bandeira; o painel avisa e deixa ajustar.
4. **Standby = banda 0,5–15 W sustentada por 10 min.** A banda evita
   classificar ruído de medição como standby; a sustentação evita classificar
   um pico curto. Histerese de 20% na saída. Mesma regra em TS e em C++.
5. **Fail-safe em tudo.** Leitura fora da faixa (0–10.000 W) é descartada e
   vira evento de falha — nunca "normal" inventado. MQTT fora do ar: o
   firmware continua medindo e o painel serve o último estado conhecido.
6. **Simulador com os mesmos formatos do firmware.** O painel não distingue
   simulador de ESP32 real. Dados do simulador são SINTÉTICOS e marcados.
7. **Sem relé de corte na v1.** O "corte" é o usuário desligando da tomada
   (ou da régua com interruptor), guiado pelo relatório. Corte automático é
   roadmap — e seria opt-in, nunca padrão, porque desligar aparelho alheio
   sem consentimento é um risco, não um recurso.

## Tópicos MQTT

| Tópico | Conteúdo |
|---|---|
| `energia-fantasma/telemetria` (retain) | `{tomadas: [{tomadaId, nome, potenciaW, tensaoV, correnteA, estado, ts}], potenciaTotalW, standbyTotalW, ts, cenario}` |
| `energia-fantasma/eventos` | `{tipo, detalhe, ts}` |
| `energia-fantasma/comando` | `{acao: "modo_noite" \| "modo_normal" \| "modo_ferias" \| "zerar_acumulado"}` e `{"acao":"tarifa","valor":0.95}` |

## API do painel

| Rota | Método | Descrição |
|---|---|---|
| `/api/health` | GET | Saúde + estado do broker |
| `/api/state` | GET | Última telemetria, eventos, tarifa, acumulado |
| `/api/history` | GET | Últimas 120 telemetrias |
| `/api/events` | GET | Últimos 100 eventos |
| `/api/relatorio` | GET | Relatório de economia (4 cenários) |
| `/api/tarifa` | GET/POST | Lê / configura a tarifa (validada: 0,01–10 R$/kWh) |
| `/api/command` | POST | Comando ao simulador/firmware (allowlist) |
| `/api/telemetria` | POST | Ingestão local validada (só localhost; testes/demo sem broker) |

## Limites honestos

- A medição com SCT-013 é de **potência aparente** (sem fator de potência) —
  boa para ver o fantasma, não é medição fiscal nem substitui o medidor da
  distribuidora.
- Os valores em R$ são **estimativas** com base na tarifa configurada.
- O simulador usa potências típicas sintéticas — a sua casa é diferente;
  meça com o sensor.
- O painel não corta energia sozinho (decisão de desenho, item 7 acima).
