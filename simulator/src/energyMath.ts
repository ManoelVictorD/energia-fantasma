/**
 * energia-fantasma — matemática de consumo, custo e standby (funções puras).
 *
 * Tudo aqui é testável sem hardware e sem rede. O painel e o firmware
 * espelham estas mesmas regras (o firmware em C++, ver firmware/src/energy.*).
 *
 * TARIFA — LEIA ANTES DE USAR:
 * A tarifa padrão (R$ 0,85/kWh) é a estimativa da ANEEL para a tarifa
 * residencial média brasileira sem impostos em dezembro de 2026
 * (InfoTarifas/ANEEL, repercutida em dez/2026; a mediana nacional nas
 * tarifas homologadas da ANEEL era de R$ 0,80/kWh sem impostos, base de
 * 07/12/2026). Ela é um VALOR EDITÁVEL — nunca uma verdade fixa: cada
 * distribuidora cobra um valor diferente e a conta ainda soma ICMS,
 * PIS/COFINS e bandeira tarifária. Confira a tarifa COM impostos na sua
 * conta de luz e ajuste no painel. Todos os valores em R$ deste projeto
 * são ESTIMATIVAS com base na tarifa configurada.
 */
export const TARIFF_SOURCE =
  "ANEEL — tarifa residencial média estimada ~R$ 0,85/kWh sem impostos (dez/2026); " +
  "mediana nacional R$ 0,80/kWh sem impostos (dados abertos ANEEL, 07/12/2026). " +
  "Valor editável — confira a tarifa com impostos na sua conta de luz.";

/** Tarifa padrão editável, em R$/kWh (estimativa ANEEL, ver acima). */
export const DEFAULT_TARIFF_BRL_PER_KWH = 0.85;
/** Faixa aceita para uma tarifa configurada (R$/kWh). */
export const TARIFF_MIN = 0.01;
export const TARIFF_MAX = 10;
/** Potência máxima plausível por tomada residencial (W). Acima disso = erro de sensor. */
export const OUTLET_MAX_W = 10000;
/** Tensão residencial plausível (V). */
export const VOLTAGE_MIN = 0;
export const VOLTAGE_MAX = 300;
/** Corrente máxima plausível por tomada (A). */
export const CURRENT_MAX_A = 50;

/** Energia (kWh) a partir de potência (W) e tempo (h). */
export function kwhFromWatts(watts: number, hours: number): number {
  if (!Number.isFinite(watts) || !Number.isFinite(hours)) return 0;
  if (watts < 0 || hours < 0) return 0;
  return (watts * hours) / 1000;
}

/** Custo (R$) a partir de energia (kWh) e tarifa (R$/kWh). */
export function costBRL(kwh: number, tariffBrlPerKwh: number): number {
  if (!Number.isFinite(kwh) || !Number.isFinite(tariffBrlPerKwh)) return 0;
  if (kwh < 0 || tariffBrlPerKwh < 0) return 0;
  return kwh * tariffBrlPerKwh;
}

export type TariffValidation =
  | { ok: true; value: number }
  | { ok: false; error: string };

/**
 * Valida uma tarifa informada pelo usuário. Aceita número ou string
 * numérica ("0,85" ou "0.85"). Rejeita negativo, zero, NaN, infinito,
 * texto não numérico e valores fora da faixa 0,01–10 R$/kWh.
 */
export function validateTariff(input: unknown): TariffValidation {
  let value: number;
  if (typeof input === "number") {
    value = input;
  } else if (typeof input === "string") {
    const trimmed = input.trim().replace(",", ".");
    if (trimmed === "") return { ok: false, error: "tarifa vazia" };
    value = Number(trimmed);
  } else {
    return { ok: false, error: "tarifa deve ser um número" };
  }
  if (!Number.isFinite(value)) return { ok: false, error: "tarifa inválida" };
  if (value < TARIFF_MIN) {
    return { ok: false, error: `tarifa deve ser ao menos R$ ${TARIFF_MIN.toFixed(2)}/kWh` };
  }
  if (value > TARIFF_MAX) {
    return { ok: false, error: `tarifa deve ser no máximo R$ ${TARIFF_MAX.toFixed(2)}/kWh` };
  }
  return { ok: true, value: Math.round(value * 10000) / 10000 };
}

/** Formata valor em R$ (pt-BR). Nunca lança exceção. */
export function formatBRL(value: number): string {
  if (!Number.isFinite(value)) return "R$ 0,00";
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value);
}

/** Formata energia em kWh com 2 casas (pt-BR). */
export function formatKwh(kwh: number): string {
  if (!Number.isFinite(kwh)) return "0,00 kWh";
  return `${new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(kwh)} kWh`;
}

// ---------------------------------------------------------------------------
// Validação de leitura de sensor (toda entrada externa é validada antes de
// usar — baseline A9/A10). Uma leitura malformada é DESCARTADA, nunca quebra
// o painel nem o simulador.
// ---------------------------------------------------------------------------

export interface OutletReading {
  tomadaId: string;
  potenciaW: number;
  tensaoV?: number;
  correnteA?: number;
  ts: string;
}

export type ReadingValidation =
  | { ok: true; reading: OutletReading }
  | { ok: false; error: string };

/**
 * Valida uma leitura de sensor vinda de fora (MQTT, HTTP, arquivo).
 * `knownIds` (quando informado) restringe aos IDs de tomada conhecidos.
 */
export function validateReading(input: unknown, knownIds?: Set<string>): ReadingValidation {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return { ok: false, error: "leitura deve ser um objeto" };
  }
  const r = input as Record<string, unknown>;
  if (typeof r.tomadaId !== "string" || r.tomadaId.trim() === "" || r.tomadaId.length > 64) {
    return { ok: false, error: "tomadaId inválido" };
  }
  const tomadaId = r.tomadaId.trim();
  if (knownIds && !knownIds.has(tomadaId)) {
    return { ok: false, error: `tomada desconhecida: ${tomadaId}` };
  }
  if (typeof r.potenciaW !== "number" || !Number.isFinite(r.potenciaW)) {
    return { ok: false, error: "potenciaW deve ser um número" };
  }
  if (r.potenciaW < 0 || r.potenciaW > OUTLET_MAX_W) {
    return { ok: false, error: `potenciaW fora da faixa (0–${OUTLET_MAX_W} W)` };
  }
  if (r.tensaoV !== undefined) {
    if (typeof r.tensaoV !== "number" || !Number.isFinite(r.tensaoV)) {
      return { ok: false, error: "tensaoV deve ser um número" };
    }
    if (r.tensaoV < VOLTAGE_MIN || r.tensaoV > VOLTAGE_MAX) {
      return { ok: false, error: `tensaoV fora da faixa (0–${VOLTAGE_MAX} V)` };
    }
  }
  if (r.correnteA !== undefined) {
    if (typeof r.correnteA !== "number" || !Number.isFinite(r.correnteA)) {
      return { ok: false, error: "correnteA deve ser um número" };
    }
    if (r.correnteA < 0 || r.correnteA > CURRENT_MAX_A) {
      return { ok: false, error: `correnteA fora da faixa (0–${CURRENT_MAX_A} A)` };
    }
  }
  if (typeof r.ts !== "string" || Number.isNaN(Date.parse(r.ts))) {
    return { ok: false, error: "ts inválido (esperado ISO 8601)" };
  }
  return {
    ok: true,
    reading: {
      tomadaId,
      potenciaW: r.potenciaW,
      tensaoV: typeof r.tensaoV === "number" ? r.tensaoV : undefined,
      correnteA: typeof r.correnteA === "number" ? r.correnteA : undefined,
      ts: r.ts,
    },
  };
}

// ---------------------------------------------------------------------------
// Standby — classificação instantânea e detecção sustentada.
// ---------------------------------------------------------------------------

/** Banda de potência considerada standby: acima de 0,5 W e até 15 W. */
export const STANDBY_MIN_W = 0.5;
export const STANDBY_MAX_W = 15;
/** Tempo mínimo na banda para confirmar standby (padrão: 10 min). */
export const STANDBY_SUSTAINED_MS = 10 * 60 * 1000;

export type LoadState = "ligado" | "standby" | "desligado";

/** Classificação instantânea de uma potência (sem memória). */
export function classifyInstant(watts: number): LoadState {
  if (!Number.isFinite(watts) || watts < 0) return "desligado";
  if (watts < STANDBY_MIN_W) return "desligado";
  if (watts <= STANDBY_MAX_W) return "standby";
  return "ligado";
}

/**
 * Rastreador de standby sustentado, com histerese na saída: entra em
 * standby após `sustainedMs` contínuos na banda; sai quando a potência
 * passa de 1,2× o teto da banda (ligado) ou cai abaixo do piso (desligado).
 * Relógio injetável — os testes usam tempo virtual.
 */
export class StandbyTracker {
  private state: LoadState = "desligado";
  private bandSinceMs: number | null = null;

  constructor(
    private readonly sustainedMs: number = STANDBY_SUSTAINED_MS,
    private readonly now: () => number = () => Date.now(),
  ) {}

  get current(): LoadState {
    return this.state;
  }

  /**
   * Observa uma potência e devolve o estado atual. Quando há transição,
   * devolve também o evento (para o log de eventos do painel).
   */
  observe(watts: number): { state: LoadState; transition: string | null } {
    const nowMs = this.now();
    const instant = classifyInstant(watts);
    let transition: string | null = null;

    if (this.state === "standby") {
      if (watts > STANDBY_MAX_W * 1.2) {
        this.state = "ligado";
        this.bandSinceMs = null;
        transition = "standby → ligado";
      } else if (watts < STANDBY_MIN_W) {
        this.state = "desligado";
        this.bandSinceMs = null;
        transition = "standby → desligado";
      }
      return { state: this.state, transition };
    }

    if (instant === "standby") {
      if (this.bandSinceMs === null) this.bandSinceMs = nowMs;
      if (nowMs - this.bandSinceMs >= this.sustainedMs) {
        this.state = "standby";
        transition = "standby sustentado detectado";
      }
    } else {
      this.bandSinceMs = null;
      if (this.state !== instant) {
        transition = `${this.state} → ${instant}`;
        this.state = instant;
      }
    }
    return { state: this.state, transition };
  }

  reset(): void {
    this.state = "desligado";
    this.bandSinceMs = null;
  }
}

// ---------------------------------------------------------------------------
// Acumulador de energia por tomada (kWh total, em standby e ativo).
// ---------------------------------------------------------------------------

export interface OutletTotals {
  totalKwh: number;
  standbyKwh: number;
  activeKwh: number;
}

export class OutletAccumulator {
  private totalKwh = 0;
  private standbyKwh = 0;
  private activeKwh = 0;
  private lastTsMs: number | null = null;

  /**
   * Acumula uma amostra. `tsMs` é o instante da amostra; a energia é a
   * potência da amostra anterior × o intervalo desde ela (regra do
   * trapézio simples: usa a potência atual pelo intervalo decorrido).
   * Amostras fora de ordem ou com intervalo absurdo (> 1 h) são ignoradas.
   */
  addSample(watts: number, tsMs: number): void {
    if (!Number.isFinite(watts) || watts < 0 || watts > OUTLET_MAX_W) return;
    if (!Number.isFinite(tsMs)) return;
    if (this.lastTsMs !== null) {
      const dtHours = (tsMs - this.lastTsMs) / 3_600_000;
      if (dtHours > 0 && dtHours <= 1) {
        const kwh = kwhFromWatts(watts, dtHours);
        this.totalKwh += kwh;
        if (classifyInstant(watts) === "standby") this.standbyKwh += kwh;
        else if (classifyInstant(watts) === "ligado") this.activeKwh += kwh;
      }
    }
    this.lastTsMs = tsMs;
  }

  totals(): OutletTotals {
    return {
      totalKwh: this.totalKwh,
      standbyKwh: this.standbyKwh,
      activeKwh: this.activeKwh,
    };
  }

  reset(): void {
    this.totalKwh = 0;
    this.standbyKwh = 0;
    this.activeKwh = 0;
    this.lastTsMs = null;
  }
}

// ---------------------------------------------------------------------------
// Ranking de vampiros + relatório de economia.
// ---------------------------------------------------------------------------

export interface VampireInput {
  tomadaId: string;
  nome: string;
  /** Potência em standby (W). */
  standbyW: number;
  /** Horas por dia em standby. */
  standbyHoursPerDay: number;
  /** Se true, o aparelho nunca desliga (ex.: geladeira) — não é vampiro. */
  sempreLigada?: boolean;
}

export interface VampireRank {
  tomadaId: string;
  nome: string;
  standbyKwhMes: number;
  custoMes: number;
  participacaoPct: number;
}

/** Ranking de "vampiros de energia" por custo mensal em standby. */
export function rankVampires(
  outlets: VampireInput[],
  tariffBrlPerKwh: number,
): VampireRank[] {
  const rows = outlets
    .filter((o) => !o.sempreLigada)
    .map((o) => {
      const standbyKwhMes = kwhFromWatts(Math.max(0, o.standbyW), Math.max(0, o.standbyHoursPerDay)) * 30;
      return {
        tomadaId: o.tomadaId,
        nome: o.nome,
        standbyKwhMes,
        custoMes: costBRL(standbyKwhMes, tariffBrlPerKwh),
        participacaoPct: 0,
      };
    })
    .sort((a, b) => b.custoMes - a.custoMes);
  const total = rows.reduce((acc, r) => acc + r.custoMes, 0);
  for (const r of rows) r.participacaoPct = total > 0 ? (r.custoMes / total) * 100 : 0;
  return rows;
}

export interface SavingsScenario {
  id: string;
  nome: string;
  descricao: string;
  /** Horas por dia em que o standby é eliminado. */
  horasPorDia: number;
  kwhMes: number;
  reaisMes: number;
  reaisAno: number;
}

export interface SavingsReport {
  cenarios: SavingsScenario[];
  totalStandbyKwhMes: number;
  totalReaisMes: number;
  totalReaisAno: number;
}

/**
 * Relatório de economia: quanto se economiza desligando o standby.
 * Cenários (horas/dia com o standby eliminado):
 * - "noite": desligar à noite, 8 h/dia.
 * - "regua": régua com interruptor — elimina 100% do standby (24 h/dia).
 * - "fim-de-semana": desligar nos fins de semana (2 de 7 dias ≈ 6,86 h/dia).
 * - "ausencia": desligar ao sair de casa, 12 h/dia.
 * Valores são ESTIMATIVAS com base na tarifa configurada.
 */
export function savingsReport(
  outlets: VampireInput[],
  tariffBrlPerKwh: number,
): SavingsReport {
  const vampires = outlets.filter((o) => !o.sempreLigada);
  const standbyWattsTotal = vampires.reduce(
    (acc, o) => acc + Math.max(0, o.standbyW) * (Math.max(0, o.standbyHoursPerDay) / 24),
    0,
  );
  // Potência média em standby ao longo do dia (W) — base para os cenários.
  const totalStandbyKwhMes = vampires.reduce(
    (acc, o) =>
      acc + kwhFromWatts(Math.max(0, o.standbyW), Math.max(0, o.standbyHoursPerDay)) * 30,
    0,
  );

  const defs: Array<{ id: string; nome: string; descricao: string; horasPorDia: number }> = [
    {
      id: "noite",
      nome: "Desligar à noite",
      descricao: "Desligue os aparelhos da tomada (ou da régua) ao dormir — 8 h por dia sem standby.",
      horasPorDia: 8,
    },
    {
      id: "regua",
      nome: "Régua com interruptor",
      descricao: "Uma régua com interruptor corta 100% do standby de tudo que está nela, com um clique.",
      horasPorDia: 24,
    },
    {
      id: "fim-de-semana",
      nome: "Desligar no fim de semana",
      descricao: "Desligue tudo quando sair no fim de semana (2 dias por semana).",
      horasPorDia: (2 / 7) * 24,
    },
    {
      id: "ausencia",
      nome: "Desligar ao sair de casa",
      descricao: "Desligue ao sair para o trabalho — 12 h por dia sem standby.",
      horasPorDia: 12,
    },
  ];

  const cenarios: SavingsScenario[] = defs.map((d) => {
    // Economia proporcional: fração do standby diário eliminada.
    const kwhMes = kwhFromWatts(standbyWattsTotal, d.horasPorDia) * 30;
    const reaisMes = costBRL(kwhMes, tariffBrlPerKwh);
    return {
      id: d.id,
      nome: d.nome,
      descricao: d.descricao,
      horasPorDia: Math.round(d.horasPorDia * 100) / 100,
      kwhMes: Math.round(kwhMes * 1000) / 1000,
      reaisMes: Math.round(reaisMes * 100) / 100,
      reaisAno: Math.round(reaisMes * 12 * 100) / 100,
    };
  });

  return {
    cenarios,
    totalStandbyKwhMes: Math.round(totalStandbyKwhMes * 1000) / 1000,
    totalReaisMes: Math.round(costBRL(totalStandbyKwhMes, tariffBrlPerKwh) * 100) / 100,
    totalReaisAno: Math.round(costBRL(totalStandbyKwhMes, tariffBrlPerKwh) * 12 * 100) / 100,
  };
}
