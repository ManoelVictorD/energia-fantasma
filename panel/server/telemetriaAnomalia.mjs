// Exame de anomalia de segurança da telemetria do dispositivo
// (baseline A183, ESP-09; ETSI EN 303 645, provisão 5.10, item 5.10-1).
//
// Inventário do que o aparelho coleta e publica em
// energia-fantasma/telemetria: por tomada, tomadaId, potenciaW, tensaoV,
// correnteA, estado e ts. Nenhum dado pessoal, nenhum identificador de
// pessoa. O exame procura desvio do comportamento normal que indique
// aparelho comprometido ou sensor adulterado:
// 1 salto de potência fisicamente implausível entre leituras vizinhas;
// 2 corrente incoerente com potência e tensão declaradas;
// 3 carimbo de tempo muito no futuro ou repetido com valor diferente;
// 4 rajada de mensagens acima do ritmo declarado do firmware.
// Mitigação: a leitura anômala entra em quarentena (não acumula energia
// nem vira estado do painel) e o desvio vira evento registrado, para o
// dono investigar a fiação ou trocar a credencial do aparelho.

export const SALTO_MAX_W_POR_LEITURA = 4000;
export const TOLERANCIA_CORRENTE = 0.35;
export const FUTURO_MAX_MS = 5 * 60 * 1000;
export const RAJADA_MAX_POR_MINUTO = 120;

export function criarExameTelemetria() {
  const ultimaPorTomada = new Map();
  const instantes = [];

  function examinar(leitura, agoraMs) {
    const desvios = [];
    const anterior = ultimaPorTomada.get(leitura.tomadaId);
    if (anterior && Math.abs(leitura.potenciaW - anterior.potenciaW) > SALTO_MAX_W_POR_LEITURA) {
      desvios.push("salto de potencia implausivel");
    }
    if (
      typeof leitura.tensaoV === "number" &&
      typeof leitura.correnteA === "number" &&
      leitura.tensaoV > 0
    ) {
      const esperada = leitura.potenciaW / leitura.tensaoV;
      const base = Math.max(esperada, leitura.correnteA, 0.05);
      if (Math.abs(esperada - leitura.correnteA) / base > TOLERANCIA_CORRENTE) {
        desvios.push("corrente incoerente com potencia e tensao");
      }
    }
    const tsMs = Date.parse(leitura.ts);
    if (Number.isFinite(tsMs) && tsMs - agoraMs > FUTURO_MAX_MS) {
      desvios.push("carimbo de tempo no futuro");
    }
    if (anterior && anterior.ts === leitura.ts && anterior.potenciaW !== leitura.potenciaW) {
      desvios.push("mesmo carimbo com valor diferente");
    }
    instantes.push(agoraMs);
    while (instantes.length > 0 && agoraMs - instantes[0] > 60_000) instantes.shift();
    if (instantes.length > RAJADA_MAX_POR_MINUTO) {
      desvios.push("rajada acima do ritmo declarado");
    }
    if (desvios.length === 0) {
      ultimaPorTomada.set(leitura.tomadaId, { potenciaW: leitura.potenciaW, ts: leitura.ts });
    }
    return { anomalia: desvios.length > 0, desvios };
  }

  return { examinar };
}
