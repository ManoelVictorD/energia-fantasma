# Produto - energia-fantasma

energia-fantasma - monitor de consumo por tomada: caçe o standby e veja a economia em R$ (ESP32, MQTT, painel e simulador sem hardware).

## Persona
Quem sente a dor que este projeto resolve, no contexto de uso real
descrito no README. Sem persona inventada além do uso documentado.

## Métrica de sucesso
A tarefa principal conclui sem erro e sem vazamento: suíte verde,
console limpo, demonstração abrindo e fluxo principal executável de
ponta a ponta por um usuário novo seguindo o "Como usar".

## Critérios de aceite
- Fluxo principal funciona como documentado, com estados de erro claros.
- Nenhum dado sai do dispositivo/serviço sem necessidade declarada
  (ver PRIVACY.md quando aplicável).
- Acessível por teclado, com foco visível e movimento reduzido.
- Regressão coberta por teste automatizado no CI.

## Árvore de oportunidade e solução (OST)

- **Resultado:** morador enxerga quanto cada tomada consome em standby,
  em reais por mês, e corta o fantasma com a régua certa, sem confundir
  estimativa com medição fiscal.
- **North Star (registrada nesta passada, sem telemetria afirmada):**
  tomadas identificadas como vampiras com economia mensal estimada e
  ação de corte escolhida. É definição registrada a partir da métrica de
  sucesso acima; nenhum valor é afirmado sem medição na casa real.
- **Oportunidades (dor real):**
  1. Standby consome 24 horas e ninguém vê qual aparelho é o culpado.
  2. Conta de luz soma tudo e não separa o fantasma do uso real.
  3. Tarifa errada transforma economia estimada em promessa falsa.
  4. Medir corrente na rede é perigoso para quem monta sem orientação.
- **Soluções comparadas:**
  | Solução | Decisão | Motivo |
  |---|---|---|
  | Medição por tomada com sensor clip e painel em reais | Adotada | Mostra o culpado nomeado, que é o que muda o hábito |
  | Ranking de vampiros e relatório de economia por cenário | Adotada | Converte watt invisível em decisão de régua e horário |
  | Corte automático de tomada pela nuvem | Descartada | Desligar geladeira ou roteador por engano custa mais que o fantasma |
  | Comparação de consumo entre casas de usuários | Adiada | Exige conta e dado de rotina da casa sem ganho para o corte |
- **Teste de suposição:** hipótese de que ver o custo mensal por tomada
  faz a pessoa desligar ou reguar os maiores vampiros na mesma semana.
  Limiar declarado como hipótese antes de medir: pelo menos 6 em cada 10
  participantes de teste com o simulador escolhem um cenário de economia
  e nomeiam a tomada que cortariam primeiro.

## Classificação de Kano

Origem: hipótese fundamentada no uso documentado neste repositório, sem
amostra de usuários. Nenhum coeficiente é afirmado; coeficiente só entra
com o par de perguntas funcional e disfuncional aplicado a amostra real.
Regra: funcionalidade Obrigatória incompleta reprova o lançamento.

| Funcionalidade | Classe | Justificativa |
|---|---|---|
| Aviso de estimativa e de segurança elétrica antes de tudo | Obrigatória | Tensão de rede mata e estimativa não é medição fiscal |
| Falha de sensor mostrada como falha, nunca como tudo bem | Obrigatória | Painel que finge normalidade esconde o fantasma e o defeito |
| Tarifa configurável com fonte declarada | Obrigatória | Real calculado com tarifa errada vira promessa falsa |
| Consumo ao vivo por tomada com estado ligado, standby ou desligado | Unidimensional | Quanto mais legível o agora, mais rápido o culpado aparece |
| Custo em reais agora, hoje e estimado no mês | Unidimensional | Dinheiro mensal move decisão que watt sozinho não move |
| Ranking de vampiros de energia por mês | Atrativa | Nomear o pior aparelho transforma culpa difusa em alvo único |
| Relatório com 4 cenários de economia em kWh e reais | Atrativa | Ver o ano inteiro economizado surpreende quem só via centavos |
| Simulador com cenários normal, noite e férias | Indiferente | Essencial para testar sem hardware, invisível depois de instalado |
| Broker MQTT local com autenticação | Indiferente | Infraestrutura correta que o morador não precisa ver |
| Corte automático de tomada sem confirmação | Reversa | Desligar o aparelho errado gera prejuízo maior que o standby |
