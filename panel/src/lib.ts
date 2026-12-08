/**
 * energia-fantasma — painel: matemática espelhada do simulador.
 *
 * Estas funções são o espelho, no navegador, de `simulator/src/energyMath.ts`
 * (a fonte da verdade, coberta por testes). O painel usa os mesmos números
 * para o modo demonstração local (dados sintéticos, claramente marcados) —
 * quando há telemetria real via MQTT/servidor, o servidor é a fonte.
 */

export interface OutletProfile {
  tomadaId: string;
  nome: string;
  standbyW: number;
  standbyHoursPerDay: number;
  activeW: number;
  activeWindow: [number, number];
  sempreLigada?: boolean;
}

/** Perfis sintéticos — os mesmos do simulador (ver simulator/src/profiles.ts). */
export const DEMO_PROFILES: OutletProfile[] = [
  { tomadaId: "tv-sala", nome: "TV da sala", standbyW: 1.2, standbyHoursPerDay: 19, activeW: 95, activeWindow: [18, 23] },
  { tomadaId: "videogame", nome: "Videogame (modo repouso)", standbyW: 11, standbyHoursPerDay: 22, activeW: 160, activeWindow: [19, 21] },
  { tomadaId: "decodificador", nome: "Decodificador / TV a cabo", standbyW: 8.5, standbyHoursPerDay: 18, activeW: 45, activeWindow: [17, 23] },
  { tomadaId: "microondas", nome: "Micro-ondas (relógio)", standbyW: 3.2, standbyHoursPerDay: 23.75, activeW: 1200, activeWindow: [12, 12.25] },
  { tomadaId: "carregador", nome: "Carregador de celular", standbyW: 0.6, standbyHoursPerDay: 21, activeW: 8, activeWindow: [22, 25] },
  { tomadaId: "geladeira", nome: "Geladeira", standbyW: 0, standbyHoursPerDay: 0, activeW: 110, activeWindow: [0, 24], sempreLigada: true },
];

export type Scenario = "normal" | "noite" | "ferias";

export type LoadState = "ligado" | "standby" | "desligado";

export interface DemoReading {
  tomadaId: string;
  nome: string;
  potenciaW: number;
  estado: LoadState;
}

export function kwh(watts: number, hours: number): number {
  return (watts * hours) / 1000;
}

export function formatBRL(value: number): string {
  if (!Number.isFinite(value)) return "R$ 0,00";
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
}

export function formatKwh(value: number): string {
  if (!Number.isFinite(value)) return "0,00 kWh";
  return `${new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)} kWh`;
}

/** Gera uma leitura de demonstração (determinística por tick). */
export function demoReadings(scenario: Scenario, tick: number, hour: number): DemoReading[] {
  return DEMO_PROFILES.map((p, i) => {
    const noise = Math.sin(tick / 3 + i) * 0.06 + Math.sin(tick / 7 + i * 2) * 0.03;
    let watts: number;
    if (p.sempreLigada) {
      watts = Math.sin(tick / 4) > -0.2 ? p.activeW : 4;
      watts = Math.round(watts * (1 + noise) * 10) / 10;
    } else if (scenario === "ferias") {
      watts = 0;
    } else if (scenario === "noite") {
      watts = Math.round(p.standbyW * (1 + noise) * 10) / 10;
    } else {
      const [start, end] = p.activeWindow;
      watts =
        hour >= start && hour < end
          ? Math.round(p.activeW * (1 + noise) * 10) / 10
          : Math.round(p.standbyW * (1 + noise) * 10) / 10;
    }
    const estado: LoadState = watts < 0.5 ? "desligado" : watts <= 15 ? "standby" : "ligado";
    return { tomadaId: p.tomadaId, nome: p.nome, potenciaW: watts, estado };
  });
}

export interface VampireRank {
  tomadaId: string;
  nome: string;
  standbyKwhMes: number;
  custoMes: number;
  participacaoPct: number;
}

export function rankVampires(tariff: number): VampireRank[] {
  const rows = DEMO_PROFILES.filter((p) => !p.sempreLigada)
    .map((p) => {
      const standbyKwhMes = kwh(p.standbyW, p.standbyHoursPerDay) * 30;
      return { tomadaId: p.tomadaId, nome: p.nome, standbyKwhMes, custoMes: standbyKwhMes * tariff, participacaoPct: 0 };
    })
    .sort((a, b) => b.custoMes - a.custoMes);
  const total = rows.reduce((a, r) => a + r.custoMes, 0);
  for (const r of rows) r.participacaoPct = total > 0 ? (r.custoMes / total) * 100 : 0;
  return rows;
}

export interface SavingsScenario {
  id: string;
  nome: string;
  descricao: string;
  kwhMes: number;
  reaisMes: number;
  reaisAno: number;
}

export function savingsScenarios(tariff: number): { cenarios: SavingsScenario[]; totalReaisMes: number; totalReaisAno: number } {
  const vampires = DEMO_PROFILES.filter((p) => !p.sempreLigada);
  const standbyWattsAvg = vampires.reduce((a, p) => a + (p.standbyW * p.standbyHoursPerDay) / 24, 0);
  const totalKwhMes = vampires.reduce((a, p) => a + kwh(p.standbyW, p.standbyHoursPerDay) * 30, 0);
  const defs = [
    { id: "noite", nome: "Desligar à noite", descricao: "Desligue da tomada (ou da régua) ao dormir — 8 h por dia sem standby.", horas: 8 },
    { id: "regua", nome: "Régua com interruptor", descricao: "Uma régua com interruptor corta 100% do standby com um clique.", horas: 24 },
    { id: "fim-de-semana", nome: "Desligar no fim de semana", descricao: "Desligue tudo quando sair no fim de semana (2 dias por semana).", horas: (2 / 7) * 24 },
    { id: "ausencia", nome: "Desligar ao sair de casa", descricao: "Desligue ao sair para o trabalho — 12 h por dia sem standby.", horas: 12 },
  ];
  const cenarios = defs.map((d) => {
    const kwhMes = kwh(standbyWattsAvg, d.horas) * 30;
    const reaisMes = kwhMes * tariff;
    return {
      id: d.id,
      nome: d.nome,
      descricao: d.descricao,
      kwhMes: Math.round(kwhMes * 1000) / 1000,
      reaisMes: Math.round(reaisMes * 100) / 100,
      reaisAno: Math.round(reaisMes * 12 * 100) / 100,
    };
  });
  const totalReaisMes = totalKwhMes * tariff;
  return {
    cenarios,
    totalReaisMes: Math.round(totalReaisMes * 100) / 100,
    totalReaisAno: Math.round(totalReaisMes * 12 * 100) / 100,
  };
}
