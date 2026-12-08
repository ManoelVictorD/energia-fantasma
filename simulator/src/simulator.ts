/**
 * energia-fantasma — simulador (sensores virtuais).
 *
 * Roda TODO o pipeline sem hardware: tomadas virtuais → mesmas regras de
 * standby do firmware → mesmos tópicos MQTT, mesmos formatos. O painel não
 * sabe a diferença entre o simulador e o ESP32 real.
 *
 * Cenários:
 * - `normal`: rotina da casa (aparelhos ligam na janela de uso, resto do
 *   tempo em standby; geladeira sempre ligada).
 * - `noite`: madrugada — tudo em standby (o melhor cenário para ver os
 *   vampiros: só o consumo fantasma aparece).
 * - `ferias`: casa vazia — tudo desligado, só a geladeira ligada.
 * - `sensor-fault`: uma tomada com leitura fora da faixa (falha de sensor
 *   simulada — o painel deve mostrar "falha", nunca fingir que está tudo bem).
 *
 * Sem broker MQTT configurado, roda em modo seco: imprime a telemetria no
 * stdout (útil para demonstração e para os testes de pipeline).
 *
 * Detecção de standby no simulador: o relógio de demonstração usa 10 s de
 * sustentação (em vez dos 10 min do uso real) para o evento aparecer
 * durante a demonstração. A regra de 10 min é a do `StandbyTracker` e
 * está coberta por testes com tempo virtual.
 */
import {
  classifyInstant,
  StandbyTracker,
  validateReading,
  type LoadState,
  type OutletReading,
} from "./energyMath";
import { KNOWN_OUTLET_IDS, OUTLET_PROFILES, type OutletProfile } from "./profiles";

export type Scenario = "normal" | "noite" | "ferias" | "sensor-fault";

export interface OutletTelemetry extends OutletReading {
  estado: LoadState;
  nome: string;
}

export interface TelemetryPayload {
  tomadas: OutletTelemetry[];
  potenciaTotalW: number;
  standbyTotalW: number;
  ts: string;
  cenario: Scenario;
}

export interface PhantomEvent {
  tipo: string;
  detalhe: string;
  ts: string;
}

export type PublishFn = (topic: string, payload: string, retain?: boolean) => void;

export const TOPICS = {
  telemetry: "energia-fantasma/telemetria",
  events: "energia-fantasma/eventos",
  command: "energia-fantasma/comando",
} as const;

export type CommandAction = "modo_noite" | "modo_normal" | "modo_ferias" | "zerar_acumulado";

export const VALID_COMMANDS: ReadonlySet<string> = new Set([
  "modo_noite",
  "modo_normal",
  "modo_ferias",
  "zerar_acumulado",
]);

export interface SimulatorOptions {
  scenario?: Scenario;
  /** Intervalo entre leituras, em ms (padrão: 2000). */
  intervalMs?: number;
  publish?: PublishFn;
  /** Relógio injetável (testes usam tempo virtual). */
  now?: () => number;
  /**
   * Hora virtual inicial (0–24). O padrão usa a hora real; os testes fixam
   * a hora para controlar a janela de uso dos aparelhos.
   */
  startHour?: number;
}

/** Ruído determinístico (seno): o mesmo tick sempre dá a mesma leitura. */
function noise(tick: number, seed: number): number {
  return Math.sin(tick / 3 + seed) * 0.06 + Math.sin(tick / 7 + seed * 2) * 0.03;
}

export class Simulator {
  private scenario: Scenario;
  private trackers = new Map<string, StandbyTracker>();
  private tick = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private virtualHour: number;
  readonly events: PhantomEvent[] = [];
  readonly telemetryLog: TelemetryPayload[] = [];
  lastTelemetry: TelemetryPayload | null = null;

  constructor(private opts: SimulatorOptions = {}) {
    this.scenario = opts.scenario ?? "normal";
    const start = opts.startHour ?? new Date().getHours() + new Date().getMinutes() / 60;
    this.virtualHour = ((start % 24) + 24) % 24;
    for (const p of OUTLET_PROFILES) {
      // Demonstração: 10 s de sustentação (ver o comentário do cabeçalho).
      this.trackers.set(p.tomadaId, new StandbyTracker(10_000, () => this.nowMs()));
    }
  }

  get currentScenario(): Scenario {
    return this.scenario;
  }

  private nowMs(): number {
    return this.opts.now ? this.opts.now() : Date.now();
  }

  private publish(topic: string, payload: unknown, retain = false): void {
    const text = JSON.stringify(payload);
    if (this.opts.publish) this.opts.publish(topic, text, retain);
  }

  private emitEvent(tipo: string, detalhe: string): void {
    const ev: PhantomEvent = { tipo, detalhe, ts: new Date(this.nowMs()).toISOString() };
    this.events.push(ev);
    this.publish(TOPICS.events, ev);
  }

  /** Potência instantânea de um perfil na hora virtual atual. */
  private powerFor(profile: OutletProfile): number {
    if (profile.sempreLigada) {
      // Geladeira: compressor liga/desliga em ciclo (~40% do tempo).
      const cycling = Math.sin(this.tick / 4) > -0.2;
      const base = cycling ? profile.activeW : 4;
      return Math.round(base * (1 + noise(this.tick, 7)) * 10) / 10;
    }
    if (this.scenario === "ferias") return 0;
    const [start, end] = profile.activeWindow;
    const inWindow = this.virtualHour >= start && this.virtualHour < end;
    if (this.scenario === "noite") {
      return Math.round(profile.standbyW * (1 + noise(this.tick, 3)) * 10) / 10;
    }
    if (inWindow) {
      return Math.round(profile.activeW * (1 + noise(this.tick, 1)) * 10) / 10;
    }
    return Math.round(profile.standbyW * (1 + noise(this.tick, 5)) * 10) / 10;
  }

  /** Uma leitura do ciclo (pública para os testes usarem tempo virtual). */
  readOnce(): TelemetryPayload {
    this.tick++;
    // A hora virtual avança 2 min por tick (demonstração acelerada).
    this.virtualHour = (this.virtualHour + 2 / 60) % 24;
    const now = this.nowMs();
    const ts = new Date(now).toISOString();

    const tomadas: OutletTelemetry[] = [];
    for (const profile of OUTLET_PROFILES) {
      let watts = this.powerFor(profile);
      // Estado exibido = classificação instantânea ("em standby agora").
      // O rastreador sustentado (10 s na demo / 10 min no real) só gera o
      // EVENTO "standby sustentado" — não atrasa o que o painel mostra.
      let estado = classifyInstant(watts);
      if (this.scenario === "sensor-fault" && profile.tomadaId === "videogame") {
        // Falha simulada: leitura fora da faixa física.
        watts = -1;
        estado = "desligado";
      } else {
        const tracker = this.trackers.get(profile.tomadaId)!;
        const observed = tracker.observe(watts);
        if (observed.transition) {
          this.emitEvent("standby", `${profile.nome}: ${observed.transition}`);
        }
      }
      const correnteA = profile.voltageV > 0 ? Math.round((Math.max(0, watts) / profile.voltageV) * 1000) / 1000 : 0;
      const reading: OutletTelemetry = {
        tomadaId: profile.tomadaId,
        nome: profile.nome,
        potenciaW: watts,
        tensaoV: profile.voltageV,
        correnteA,
        ts,
        estado,
      };
      // Validação de saída: o simulador nunca publica leitura inválida
      // (a falha de sensor vira evento, não telemetria mentirosa).
      if (this.scenario === "sensor-fault" && profile.tomadaId === "videogame") {
        this.emitEvent(
          "falha",
          `${profile.nome}: leitura fora da faixa — verifique a fiação do sensor`,
        );
        continue;
      }
      const check = validateReading(reading, KNOWN_OUTLET_IDS);
      if (!check.ok) continue;
      tomadas.push(reading);
    }

    const potenciaTotalW = Math.round(tomadas.reduce((a, t) => a + t.potenciaW, 0) * 10) / 10;
    const standbyTotalW = Math.round(
      tomadas.filter((t) => t.estado === "standby").reduce((a, t) => a + t.potenciaW, 0) * 10,
    ) / 10;

    const payload: TelemetryPayload = {
      tomadas,
      potenciaTotalW,
      standbyTotalW,
      ts,
      cenario: this.scenario,
    };
    this.lastTelemetry = payload;
    this.telemetryLog.push(payload);
    this.publish(TOPICS.telemetry, payload, true);
    return payload;
  }

  /** Trata um comando MQTT (mesmo formato do firmware). */
  handleCommand(action: string): string {
    switch (action) {
      case "modo_noite":
        this.scenario = "noite";
        this.emitEvent("comando", "simulador em modo noite (tudo em standby)");
        return "modo noite ativado";
      case "modo_normal":
        this.scenario = "normal";
        this.emitEvent("comando", "simulador em modo normal");
        return "modo normal ativado";
      case "modo_ferias":
        this.scenario = "ferias";
        this.emitEvent("comando", "simulador em modo férias (casa vazia)");
        return "modo férias ativado";
      case "zerar_acumulado":
        this.emitEvent("comando", "acumulado zerado pelo painel");
        return "acumulado zerado";
      default:
        return `ação desconhecida: ${String(action)}`;
    }
  }

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => this.readOnce(), this.opts.intervalMs ?? 2000);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
