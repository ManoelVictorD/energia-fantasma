/**
 * Limitação adaptativa no cliente MQTT do simulador (baseline A183,
 * ESP-10; Google SRE Book, Handling Overload, Per-Customer Limits).
 *
 * O simulador publica telemetria e eventos no broker, que pode recusar
 * por sobrecarga. Em vez de insistir e piorar a fila do broker, o
 * cliente conta pedidos tentados e aceitos numa janela declarada de
 * 60 segundos e recusa localmente, sem chegar à rede, uma fração dos
 * pedidos quando as recusas sobem: probabilidade de aceitar igual a
 * max(0, (aceitos - K x recusados) / (tentados + 1)), com K igual a 2.
 * Publicação retida de telemetria é substituível pela próxima leitura,
 * então descartar localmente sob sobrecarga não perde o estado final.
 */
export interface OpcoesLimitacao {
  janelaMs?: number;
  k?: number;
  agora?: () => number;
  sorteio?: () => number;
}

export class LimitacaoAdaptativaMqtt {
  private tentados = 0;
  private aceitos = 0;
  private inicioJanela: number;
  private readonly janelaMs: number;
  private readonly k: number;
  private readonly agora: () => number;
  private readonly sorteio: () => number;

  constructor(opcoes: OpcoesLimitacao = {}) {
    this.janelaMs = opcoes.janelaMs ?? 60_000;
    this.k = opcoes.k ?? 2;
    this.agora = opcoes.agora ?? (() => Date.now());
    this.sorteio = opcoes.sorteio ?? (() => Math.random());
    this.inicioJanela = this.agora();
  }

  private rolarJanela(): void {
    const t = this.agora();
    if (t - this.inicioJanela >= this.janelaMs) {
      this.tentados = 0;
      this.aceitos = 0;
      this.inicioJanela = t;
    }
  }

  probabilidadeAceitar(): number {
    this.rolarJanela();
    if (this.tentados === 0) return 1;
    const recusados = this.tentados - this.aceitos;
    const p = (this.aceitos - this.k * recusados) / (this.tentados + 1);
    return Math.min(1, Math.max(0, p));
  }

  /** Decide antes de publicar; false significa recusa local, sem rede. */
  permitirPublicar(): boolean {
    const p = this.probabilidadeAceitar();
    this.tentados += 1;
    return this.sorteio() < p;
  }

  registrarAceito(): void {
    this.rolarJanela();
    this.aceitos += 1;
  }

  registrarRecusado(): void {
    this.rolarJanela();
  }

  contadores(): { tentados: number; aceitos: number } {
    this.rolarJanela();
    return { tentados: this.tentados, aceitos: this.aceitos };
  }
}
