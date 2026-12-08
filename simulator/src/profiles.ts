/**
 * energia-fantasma — perfis das tomadas virtuais do simulador.
 *
 * Valores SINTÉTICOS e documentados como tais: potências típicas de
 * aparelhos residenciais comuns, usadas SÓ para demonstrar o pipeline
 * sem hardware. Não são medições de nenhum aparelho real — o valor real
 * de cada casa vem do sensor (PZEM/SCT-013) ou da etiqueta do aparelho.
 *
 * Por que estes aparelhos: o videogame em modo repouso é o maior vampiro
 * típico da sala; o decodificador fica 24 h "acordado"; o micro-ondas
 * gasta mais no relógio do que muita gente imagina; o carregador na
 * tomada é o vampiro que todo mundo tem e ninguém vê. A geladeira é o
 * controle: está sempre ligada e NÃO é vampiro — o sistema sabe a
 * diferença entre "sempre ligado por necessidade" e "standby evitável".
 */
import type { VampireInput } from "./energyMath";

export interface OutletProfile extends VampireInput {
  /** Potência quando o aparelho está em uso (W). */
  activeW: number;
  /** Horas por dia em uso. */
  activeHoursPerDay: number;
  /** Horas do dia em que o aparelho costuma estar em uso (0–24). */
  activeWindow: [number, number];
  /** Tensão nominal da tomada (V). */
  voltageV: number;
}

export const OUTLET_PROFILES: OutletProfile[] = [
  {
    tomadaId: "tv-sala",
    nome: "TV da sala",
    standbyW: 1.2,
    standbyHoursPerDay: 19,
    activeW: 95,
    activeHoursPerDay: 5,
    activeWindow: [18, 23],
    voltageV: 127,
  },
  {
    tomadaId: "videogame",
    nome: "Videogame (modo repouso)",
    standbyW: 11,
    standbyHoursPerDay: 22,
    activeW: 160,
    activeHoursPerDay: 2,
    activeWindow: [19, 21],
    voltageV: 127,
  },
  {
    tomadaId: "decodificador",
    nome: "Decodificador / TV a cabo",
    standbyW: 8.5,
    standbyHoursPerDay: 18,
    activeW: 45,
    activeHoursPerDay: 6,
    activeWindow: [17, 23],
    voltageV: 127,
  },
  {
    tomadaId: "microondas",
    nome: "Micro-ondas (relógio)",
    standbyW: 3.2,
    standbyHoursPerDay: 23.75,
    activeW: 1200,
    activeHoursPerDay: 0.25,
    activeWindow: [12, 12.25],
    voltageV: 127,
  },
  {
    tomadaId: "carregador",
    nome: "Carregador de celular",
    standbyW: 0.6,
    standbyHoursPerDay: 21,
    activeW: 8,
    activeHoursPerDay: 3,
    activeWindow: [22, 25],
    voltageV: 127,
  },
  {
    tomadaId: "geladeira",
    nome: "Geladeira",
    standbyW: 0,
    standbyHoursPerDay: 0,
    activeW: 110,
    activeHoursPerDay: 24,
    activeWindow: [0, 24],
    voltageV: 127,
    sempreLigada: true,
  },
];

export const KNOWN_OUTLET_IDS = new Set(OUTLET_PROFILES.map((p) => p.tomadaId));

/** Consumo fantasma total dos perfis: kWh/mês e R$/mês na tarifa dada. */
export function phantomTotals(tariffBrlPerKwh: number): { kwhMes: number; reaisMes: number } {
  let kwhMes = 0;
  for (const p of OUTLET_PROFILES) {
    if (p.sempreLigada) continue;
    kwhMes += (p.standbyW * p.standbyHoursPerDay * 30) / 1000;
  }
  return { kwhMes: Math.round(kwhMes * 100) / 100, reaisMes: Math.round(kwhMes * tariffBrlPerKwh * 100) / 100 };
}
