import { useCallback, useEffect, useRef, useState } from "react";
import {
  demoReadings,
  formatBRL,
  formatKwh,
  kwh,
  rankVampires,
  savingsScenarios,
  type DemoReading,
  type LoadState,
  type Scenario,
} from "./lib";

type Estado = LoadState;

interface TelemetryTomada {
  tomadaId: string;
  nome: string;
  potenciaW: number;
  estado: Estado;
  tensaoV?: number;
  correnteA?: number;
  ts: string;
}

interface Telemetry {
  tomadas: TelemetryTomada[];
  potenciaTotalW: number;
  standbyTotalW: number;
  ts: string;
  cenario: string;
}

interface PhantomEvent {
  tipo: string;
  detalhe: string;
  ts: string;
}

interface Acumulado {
  tomadaId: string;
  nome: string;
  totalKwh: number;
  standbyKwh: number;
  custoTotal: number;
  custoStandby: number;
}

const STATE_LABEL: Record<Estado, string> = {
  ligado: "Ligado",
  standby: "Em standby",
  desligado: "Desligado",
};

const STATE_COLOR: Record<Estado, string> = {
  ligado: "#FDE047",
  standby: "#7C3AED",
  desligado: "#71717A",
};

function AreaChart({ points, color }: { points: number[]; color: string }) {
  if (points.length < 2) return <div className="spark-empty">aguardando dados…</div>;
  const max = Math.max(...points, 1);
  const min = 0;
  const w = 100;
  const h = 48;
  const step = w / (points.length - 1);
  const y = (v: number) => h - 3 - ((v - min) / (max - min || 1)) * (h - 6);
  const line = points.map((v, i) => `${i === 0 ? "M" : "L"}${(i * step).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const area = `${line} L${w},${h} L0,${h} Z`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="spark" role="img" aria-label="gráfico de consumo">
      <path d={area} fill={color} opacity="0.18" stroke="none" />
      <path d={line} fill="none" stroke={color} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function BarRow({ label, value, max, color }: { label: string; value: number; max: number; color: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className="bar-row">
      <span className="bar-label">{label}</span>
      <div className="bar-track">
        <div className="bar-fill" style={{ width: `${pct}%`, background: color }} />
      </div>
      <span className="bar-value">{formatBRL(value)}</span>
    </div>
  );
}

export default function App() {
  const [telemetry, setTelemetry] = useState<Telemetry | null>(null);
  const [events, setEvents] = useState<PhantomEvent[]>([]);
  const [history, setHistory] = useState<Telemetry[]>([]);
  const [acumulado, setAcumulado] = useState<Acumulado[]>([]);
  const [tariff, setTariff] = useState<number>(0.85);
  const [tariffInput, setTariffInput] = useState("0,85");
  const [tariffMsg, setTariffMsg] = useState("");
  const [tariffError, setTariffError] = useState("");
  const [simMode, setSimMode] = useState(false);
  const [scenario, setScenario] = useState<Scenario>("normal");
  const [msg, setMsg] = useState("");
  const [loading, setLoading] = useState(false);
  const [brokerDown, setBrokerDown] = useState(false);
  const tickRef = useRef(0);
  const demoHistoryRef = useRef<number[]>([]);
  const [demoHistory, setDemoHistory] = useState<number[]>([]);

  const refresh = useCallback(async () => {
    if (simMode) return; // no modo simulador, os dados vêm do gerador local
    try {
      const [s, h] = await Promise.all([
        fetch("/api/state").then((r) => r.json()),
        fetch("/api/history").then((r) => r.json()),
      ]);
      if (s.telemetry) setTelemetry(s.telemetry);
      if (s.events) setEvents(s.events);
      if (h.history) setHistory(h.history);
      if (typeof s.tarifa === "number") {
        setTariff(s.tarifa);
        setTariffInput(s.tarifa.toFixed(2).replace(".", ","));
      }
      if (Array.isArray(s.acumulado)) setAcumulado(s.acumulado);
      setBrokerDown(false);
    } catch {
      setBrokerDown(true); // servidor fora do ar: mostra o aviso, nunca quebra
    }
  }, [simMode]);

  // Gerador local do modo simulador (dados sintéticos, claramente marcados).
  useEffect(() => {
    if (!simMode) return;
    const id = setInterval(() => {
      tickRef.current += 1;
      const hour = new Date().getHours() + new Date().getMinutes() / 60;
      const readings: DemoReading[] = demoReadings(scenario, tickRef.current, hour);
      const total = readings.reduce((a, r) => a + r.potenciaW, 0);
      const standby = readings
        .filter((r) => r.estado === "standby")
        .reduce((a, r) => a + r.potenciaW, 0);
      const mapped: TelemetryTomada[] = readings.map((r) => ({
        ...r,
        tensaoV: 127,
        correnteA: Math.round((r.potenciaW / 127) * 1000) / 1000,
        ts: new Date().toISOString(),
      }));
      setTelemetry({
        tomadas: mapped,
        potenciaTotalW: Math.round(total * 10) / 10,
        standbyTotalW: Math.round(standby * 10) / 10,
        ts: new Date().toISOString(),
        cenario: scenario,
      });
      demoHistoryRef.current = [...demoHistoryRef.current.slice(-59), Math.round(total * 10) / 10];
      setDemoHistory([...demoHistoryRef.current]);
    }, 2000);
    return () => clearInterval(id);
  }, [simMode, scenario]);

  useEffect(() => {
    refresh();
    const id = setInterval(refresh, 2000);
    return () => clearInterval(id);
  }, [refresh]);

  async function saveTariff() {
    setTariffError("");
    setTariffMsg("");
    try {
      const r = await fetch("/api/tarifa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tarifa: tariffInput }),
      });
      const data = await r.json();
      if (!r.ok) {
        setTariffError(data.error ?? "tarifa inválida");
        return;
      }
      setTariff(data.tarifa);
      setTariffInput(data.tarifa.toFixed(2).replace(".", ","));
      setTariffMsg(`Tarifa salva: ${formatBRL(data.tarifa)}/kWh`);
      refresh();
    } catch {
      setTariffError("Sem conexão com o servidor — a tarifa não foi salva.");
    }
  }

  async function command(acao: string) {
    setLoading(true);
    setMsg("");
    try {
      const r = await fetch("/api/command", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acao }),
      });
      const data = await r.json();
      setMsg(r.ok ? `Comando enviado: ${acao} (${data.via ?? ""})` : `Erro: ${data.error ?? "falha"}`);
    } catch {
      // Sem servidor: no modo simulador, o cenário muda localmente.
      if (simMode) {
        if (acao === "modo_noite") setScenario("noite");
        if (acao === "modo_normal") setScenario("normal");
        if (acao === "modo_ferias") setScenario("ferias");
        setMsg(`Modo simulador: cenário "${acao.replace("modo_", "")}" ativado localmente.`);
      } else {
        setMsg("Erro: painel sem conexão com o servidor.");
      }
    } finally {
      setLoading(false);
      refresh();
    }
  }

  function scenarioCommand(acao: "modo_noite" | "modo_normal" | "modo_ferias") {
    if (simMode) {
      setScenario(acao === "modo_noite" ? "noite" : acao === "modo_ferias" ? "ferias" : "normal");
      setMsg(`Modo simulador: cenário "${acao.replace("modo_", "")}" ativado.`);
      return;
    }
    void command(acao);
  }

  const hasData = telemetry !== null;
  const vampires = rankVampires(tariff);
  const report = savingsScenarios(tariff);
  const chartPoints = simMode ? demoHistory : history.map((h) => h.potenciaTotalW);
  const standbyNowW = telemetry?.standbyTotalW ?? 0;
  const standbyKwhDia = kwh(standbyNowW, 24);
  const custoFantasmaDia = standbyKwhDia * tariff;
  const custoMesEstimado = hasData
    ? (telemetry!.potenciaTotalW / 1000) * 24 * 30 * tariff
    : 0;
  const maxVampire = vampires[0]?.custoMes ?? 0;

  return (
    <div className="page">
      <div className="disclaimer" role="alert">
        <strong>⚡ Valores em R$ são ESTIMATIVAS</strong> com base na tarifa configurada (
        {formatBRL(tariff)}/kWh). Confira a tarifa com impostos na sua conta de luz e ajuste no
        painel — cada distribuidora cobra um valor diferente. O consumo fantasma típico fica
        entre 5% e 10% da conta; ver é o primeiro passo para cortar.
      </div>

      <header className="header">
        <div>
          <h1>
            energia<span className="accent">-fantasma</span>
          </h1>
          <p>Caçe o standby: consumo por tomada, custo em R$ e quanto você economiza desligando.</p>
        </div>
        <div className="mode-box">
          <span className="mode-badge" data-mode={simMode ? "sim" : "live"}>
            <span className="dot" />
            {simMode ? "Modo simulador — dados sintéticos" : hasData ? "Ao vivo — via MQTT" : "Sem dados — ligue o simulador"}
          </span>
          <label className="toggle">
            <input
              type="checkbox"
              checked={simMode}
              onChange={(e) => {
                setSimMode(e.target.checked);
                if (!e.target.checked) {
                  tickRef.current = 0;
                  demoHistoryRef.current = [];
                  setDemoHistory([]);
                  refresh();
                }
              }}
            />
            Modo simulador (sem hardware)
          </label>
        </div>
      </header>

      {brokerDown && !simMode && (
        <p className="warn" role="status">
          Servidor sem conexão — mostrando o último estado conhecido. O painel volta sozinho
          quando o servidor responder.
        </p>
      )}

      <main id="conteudo" tabIndex={-1} className="grid">
        <section className="card" aria-label="Consumo agora">
          <h2>Consumo agora</h2>
          {hasData ? (
            <dl className="metrics">
              <div>
                <dt>Potência total</dt>
                <dd>{telemetry!.potenciaTotalW.toFixed(0)} W</dd>
              </div>
              <div>
                <dt>Em standby agora</dt>
                <dd className="vampire">{telemetry!.standbyTotalW.toFixed(1)} W</dd>
              </div>
              <div>
                <dt>Fantasma hoje (se continuar assim)</dt>
                <dd>{formatKwh(standbyKwhDia)}</dd>
              </div>
              <div>
                <dt>Custo do fantasma hoje</dt>
                <dd className="vampire">{formatBRL(custoFantasmaDia)}</dd>
              </div>
              <div>
                <dt>Custo estimado no mês (neste ritmo)</dt>
                <dd>{formatBRL(custoMesEstimado)}</dd>
              </div>
              <div>
                <dt>Tarifa configurada</dt>
                <dd>{formatBRL(tariff)}/kWh</dd>
              </div>
            </dl>
          ) : (
            <p className="muted">
              Nenhuma telemetria ainda. Ligue o <strong>modo simulador</strong> acima, ou rode o
              simulador: <code>npm run sim -- --scenario noite</code> em <code>simulator/</code>{" "}
              com o broker MQTT no ar (ver README).
            </p>
          )}
          <p className="fineprint">
            Fonte da tarifa padrão: ANEEL — tarifa residencial média estimada ~R$ 0,85/kWh sem
            impostos (dez/2026). A sua conta soma ICMS, PIS/COFINS e bandeira — ajuste a tarifa
            com o valor da sua conta.
          </p>
        </section>

        <section className="card" aria-label="Gráfico de consumo">
          <h2>Potência total — últimas leituras</h2>
          <AreaChart points={chartPoints} color="#FDE047" />
          <h3>Standby por tomada (R$/mês)</h3>
          {vampires.map((v) => (
            <BarRow key={v.tomadaId} label={v.nome} value={v.custoMes} max={maxVampire} color="#7C3AED" />
          ))}
        </section>

        <section className="card" aria-label="Tomadas">
          <h2>Consumo por tomada</h2>
          {hasData ? (
            <ul className="outlets">
              {telemetry!.tomadas.map((t) => {
                const acc = acumulado.find((a) => a.tomadaId === t.tomadaId);
                return (
                  <li key={t.tomadaId} className="outlet">
                    <div className="outlet-head">
                      <strong>{t.nome}</strong>
                      <span className="state-badge" style={{ borderColor: STATE_COLOR[t.estado] }}>
                        <span className="dot" style={{ background: STATE_COLOR[t.estado] }} />
                        {STATE_LABEL[t.estado]}
                      </span>
                    </div>
                    <div className="outlet-numbers">
                      <span>
                        <b>{t.potenciaW.toFixed(1)} W</b> agora
                      </span>
                      <span>
                        <b>{acc ? formatBRL(acc.custoTotal) : "—"}</b> acumulado (sessão)
                      </span>
                      <span>
                        <b>{acc ? formatBRL(acc.custoStandby) : "—"}</b> em standby (sessão)
                      </span>
                    </div>
                    {t.tomadaId === "geladeira" && (
                      <p className="fineprint">Sempre ligada por necessidade — não é um vampiro.</p>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="muted">Sem tomadas para mostrar ainda.</p>
          )}
        </section>

        <section className="card" aria-label="Vampiros de energia">
          <h2>Vampiros de energia — ranking</h2>
          <p className="fineprint">Quem mais suga energia em standby, por mês, na tarifa atual.</p>
          <ol className="ranking">
            {vampires.map((v, i) => (
              <li key={v.tomadaId}>
                <span className="rank-pos">#{i + 1}</span>
                <span className="rank-name">{v.nome}</span>
                <span className="rank-value">
                  {formatKwh(v.standbyKwhMes)} · {formatBRL(v.custoMes)}/mês ({v.participacaoPct.toFixed(0)}%)
                </span>
              </li>
            ))}
          </ol>
          <p className="fineprint">
            Total do fantasma: {formatKwh(report.totalReaisMes / tariff)} por mês —{" "}
            <strong>{formatBRL(report.totalReaisMes)}/mês</strong> ({formatBRL(report.totalReaisAno)}
            /ano).
          </p>
        </section>

        <section className="card wide" aria-label="Relatório de economia">
          <h2>Relatório de economia — quanto você economiza desligando</h2>
          <p className="fineprint">
            Estimativas com base na tarifa configurada ({formatBRL(tariff)}/kWh). O cenário{" "}
            <strong>régua com interruptor</strong> elimina 100% do standby — é o maior ganho com o
            menor esforço.
          </p>
          <div className="scenarios">
            {report.cenarios.map((c) => (
              <article key={c.id} className="scenario">
                <h3>{c.nome}</h3>
                <p>{c.descricao}</p>
                <p className="scenario-value">{formatBRL(c.reaisMes)}/mês</p>
                <p className="fineprint">
                  {formatKwh(c.kwhMes)}/mês · {formatBRL(c.reaisAno)}/ano
                </p>
              </article>
            ))}
          </div>
        </section>

        <section className="card" aria-label="Tarifa e cenários">
          <h2>Tarifa &amp; cenários</h2>
          <label className="field">
            Tarifa (R$/kWh)
            <input
              type="text"
              inputMode="decimal"
              value={tariffInput}
              onChange={(e) => setTariffInput(e.target.value)}
              aria-label="Tarifa em reais por kWh"
            />
          </label>
          <div className="buttons">
            <button disabled={loading} onClick={() => void saveTariff()}>
              Salvar tarifa
            </button>
          </div>
          {tariffError && <p className="error" role="alert">{tariffError}</p>}
          {tariffMsg && <p className="msg" role="status">{tariffMsg}</p>}
          <p className="fineprint">
            Aceita de R$ 0,01 a R$ 10,00 por kWh. Valores fora da faixa são recusados — o painel
            nunca calcula com tarifa inválida.
          </p>
          <h3>Cenário do simulador</h3>
          <div className="buttons">
            <button disabled={loading} onClick={() => scenarioCommand("modo_normal")}>
              Normal
            </button>
            <button disabled={loading} onClick={() => scenarioCommand("modo_noite")}>
              Noite (só fantasma)
            </button>
            <button disabled={loading} onClick={() => scenarioCommand("modo_ferias")}>
              Férias (casa vazia)
            </button>
            <button disabled={loading} className="ghost" onClick={() => void command("zerar_acumulado")}>
              Zerar acumulado
            </button>
          </div>
          {msg && <p className="msg" role="status">{msg}</p>}
        </section>

        <section className="card wide" aria-label="Histórico de eventos">
          <h2>Histórico de eventos</h2>
          {events.length === 0 ? (
            <p className="muted">Nenhum evento registrado ainda.</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Quando</th>
                  <th>Tipo</th>
                  <th>Detalhe</th>
                </tr>
              </thead>
              <tbody>
                {events.map((e, i) => (
                  <tr key={`${e.ts}-${i}`}>
                    <td>{new Date(e.ts).toLocaleString("pt-BR")}</td>
                    <td>{e.tipo}</td>
                    <td>{e.detalhe}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </main>

      <footer className="footer">
        energia-fantasma v1 • ESP32 + MQTT + simulador • Valores em R$ são estimativas — confira a
        tarifa na sua conta de luz.
      </footer>
    </div>
  );
}
