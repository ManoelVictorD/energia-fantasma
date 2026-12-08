# energia-fantasma — Fiação

> **SEGURANÇA — LEIA PRIMEIRO:** este projeto mede corrente na rede elétrica
> (127/220 V). **Tensão de rede MATA.** Nunca monte, ajuste ou toque no
> circuito com a rede ligada. O SCT-013 é um sensor tipo "clip" (abraça o fio
> por fora, sem contato elétrico) — é o único contato com a rede, e mesmo
> assim: **desligue o disjuntor** antes de abrir o quadro ou o cabo, nunca
> abra o sensor com a rede energizada, nunca ligue o SCT-013 sem o resistor
> burden (o secundário aberto gera alta tensão). Em dúvida, chame um
> eletricista. Este documento não substitui a norma (NBR 5410) nem um
> profissional habilitado.

## O que o sensor mede

O SCT-013-000 é um transformador de corrente 100 A : 50 mA. Ele abraça UM fio
(o fase OU o neutro — nunca os dois juntos) da tomada que você quer medir e
entrega uma corrente proporcional no secundário. O resistor burden (33 Ω) no
ESP32 converte essa corrente em tensão, e o firmware calcula o RMS.

**Potência aparente:** o projeto calcula P = V × I (sem fator de potência).
Para ver o consumo fantasma isso basta — mas não é medição fiscal nem
substitui o medidor da distribuidora.

## Diagrama (texto)

```
                    ESP32 DevKit (3V3 / GND)
                          │
        ┌─────────────────┼─────────────────┬─────────────────┐
        │                 │                 │                 │
   SCT-013 (tomada 1)  SCT-013 (tomada 2)  SCT-013 (tomada 3)  SCT-013 (tomada 4)
   GPIO 34             GPIO 35             GPIO 32             GPIO 33
   burden 33 Ω         burden 33 Ω         burden 33 Ω         burden 33 Ω
   (para GND)          (para GND)          (para GND)          (para GND)
        │                 │                 │                 │
   LED status → GPIO 2 (resistor 330 Ω)
   Botão "zerar acumulado" → GPIO 0 (para GND, INPUT_PULLUP)
```

Cada SCT-013: um terminal do secundário vai ao pino ADC, o outro ao GND, e o
resistor burden de 33 Ω fica entre o pino e o GND. O sinal é centrado em
1,65 V (meio da escala do ADC) por divisor resistivo — ver o esquema típico
do SCT-013 com burden no guia do fabricante do módulo.

> **Atenção:** o ESP32 lê 0–3,3 V. Sem o divisor/burden correto, a leitura
> satura ou fica em zero. Calibre com um alicate amperímetro: meça a corrente
> real e ajuste `kBurdenOhms`/`kTurns` em `firmware/src/sensors.h` até bater.

## Tabela de pinos

| Componente | Pino ESP32 | Observação |
|---|---|---|
| SCT-013 tomada 1 | GPIO 34 | ADC1, 12 bits (0–4095) |
| SCT-013 tomada 2 | GPIO 35 | ADC1 |
| SCT-013 tomada 3 | GPIO 32 | ADC1 |
| SCT-013 tomada 4 | GPIO 33 | ADC1 |
| LED de status | GPIO 2 | Resistor 330 Ω em série |
| Botão zerar acumulado | GPIO 0 | Para GND; `INPUT_PULLUP` |

## Alternativa: PZEM-004T

Se preferir medir tensão e corrente juntas (e ter fator de potência), use um
módulo PZEM-004T por tomada (UART: TX→GPIO 16, RX→GPIO 17, com conversor de
nível se necessário). O firmware desta versão usa SCT-013; o suporte a PZEM
é roadmap — o protocolo de telemetria é o mesmo.

## Checklist antes de ligar

1. Disjuntor desligado durante a montagem.
2. Cada SCT-013 abraçando UM fio só (fase ou neutro).
3. Burden de 33 Ω presente em cada canal.
4. Nenhum fio desencapado tocando o ESP32 ou a protoboard.
5. Primeira ligação com o disjuntor do circuito, observando o LED de status.
