# energia-fantasma — Lista de Materiais (BOM)

Preços aproximados em R$ (dez/2026, lojas brasileiras — confirme antes de comprar).

| Item | Qtd | Preço aprox. | Observação |
|---|---|---|---|
| ESP32 DevKit v1 | 1 | R$ 35 | |
| Sensor de corrente SCT-013-000 (clip) | 4 | R$ 25 cada | Um por tomada; compre o modelo 100 A : 50 mA |
| Resistor burden 33 Ω 1% (ou kit de resistores) | 4 | R$ 2 | Um por canal; sem ele o SCT-013 não funciona |
| Resistores para divisor (2× 10 kΩ por canal) | 8 | R$ 2 | Centra o sinal em 1,65 V |
| Capacitor 10 µF (filtro por canal) | 4 | R$ 2 | |
| LED + resistor 330 Ω | 1 | R$ 2 | Status |
| Botão push-button | 1 | R$ 3 | Zerar acumulado |
| Protoboard + jumpers | 1 | R$ 20 | |
| Fonte 5V 2A (micro-USB) | 1 | R$ 15 | |
| Régua com interruptor (recomendada) | 1 | R$ 30 | É o "corte" do projeto: desliga o standby com um clique |
| **Total estimado (4 tomadas)** | | **~R$ 200** | |
| **Kit mínimo (1 tomada)** | | **~R$ 90** | ESP32 + 1× SCT-013 + burden + fonte |

Não incluídos: tomadas/réguas que já existem na casa, o broker MQTT (roda no
seu computador — custo zero) e o painel (navegador — custo zero).

**Alternativa sem soldar nada:** comece pelo simulador (custo zero) e só
compre o hardware depois de ver o relatório de economia — o simulador já
mostra quanto a sua casa pode economizar.
