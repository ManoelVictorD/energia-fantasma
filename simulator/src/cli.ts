/**
 * energia-fantasma — CLI do simulador.
 *
 * Uso:
 *   npm run sim                        # cenário normal, sem broker (modo seco)
 *   npm run sim -- --scenario noite    # madrugada: só o consumo fantasma
 *   npm run sim -- --scenario ferias   # casa vazia: só a geladeira
 *   npm run sim -- --scenario sensor-fault
 *   MQTT_BROKER=mqtts://127.0.0.1:8883 MQTT_CA_FILE=../mosquitto/certs/ca.crt MQTT_USER=energia MQTT_PASS=... npm run sim -- --scenario noite
 *
 * Sem MQTT_BROKER, a telemetria sai no stdout (demonstração sem nada).
 * Com broker, publica em energia-fantasma/telemetria (retain) e escuta
 * energia-fantasma/comando — o painel não sabe a diferença para o ESP32 real.
 *
 * Autenticação MQTT: usuário/senha por variáveis de ambiente
 * (MQTT_USER / MQTT_PASS). Nunca commite credencial: use o `.env` local
 * (ver `.env.example` na raiz) — o arquivo `.env` está no `.gitignore`.
 */
import mqtt from "mqtt";
import { readFileSync, existsSync } from "node:fs";
import { Simulator, TOPICS, VALID_COMMANDS, type Scenario } from "./simulator";
import { LimitacaoAdaptativaMqtt } from "./limitacaoAdaptativa";

const args = process.argv.slice(2);
function arg(name: string, fallback: string): string {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
}

const rawScenario = arg("--scenario", "normal");
const validScenarios: Scenario[] = ["normal", "noite", "ferias", "sensor-fault"];
const scenario: Scenario = (validScenarios as string[]).includes(rawScenario)
  ? (rawScenario as Scenario)
  : "normal";
if (rawScenario !== scenario) {
  console.error(`cenário desconhecido: ${rawScenario} (usando "normal")`);
}
const broker = process.env.MQTT_BROKER ?? "";
const mqttUser = process.env.MQTT_USER ?? "";
const mqttPass = process.env.MQTT_PASS ?? "";
const mqttCaFile = process.env.MQTT_CA_FILE ?? "";

// Limitacao adaptativa (A183, ESP-10): sob recusa do broker, parte das
// publicacoes e recusada localmente, sem chegar a rede.
const limitacao = new LimitacaoAdaptativaMqtt();
const sim = new Simulator({
  scenario,
  publish: (topic, payload) => {
    if (client) {
      if (!limitacao.permitirPublicar()) return;
      client.publish(topic, payload, { retain: topic === TOPICS.telemetry }, (err) => {
        if (err) limitacao.registrarRecusado();
        else limitacao.registrarAceito();
      });
    } else {
      console.log(`[${topic}] ${payload}`);
    }
  },
});

let client: mqtt.MqttClient | null = null;
if (broker) {
  const options: mqtt.IClientOptions = {};
  if (mqttUser) options.username = mqttUser;
  if (mqttPass) options.password = mqttPass;
  // TLS com verificação da CA local (falha fechada): broker mqtts://
  // SEMPRE valida a cadeia com a CA do projeto. Sem o arquivo da CA,
  // o simulador NÃO conecta (nunca conecta sem verificação) e segue
  // em modo seco (telemetria no stdout).
  let canConnect = true;
  if (!broker.startsWith("mqtts://")) {
    // Padrão seguro (ESP-09): texto claro recusado — credencial e
    // telemetria nunca viajam sem TLS (o broker só escuta 8883).
    console.error("MQTT: broker em texto claro recusado — use mqtts://127.0.0.1:8883 com MQTT_CA_FILE (falha fechada)");
    canConnect = false;
  } else if (broker.startsWith("mqtts://")) {
    if (!mqttCaFile || !existsSync(mqttCaFile)) {
      console.error("MQTT: broker mqtts sem arquivo da CA (MQTT_CA_FILE) — sem conexão (falha fechada)");
      canConnect = false;
    } else {
      options.ca = readFileSync(mqttCaFile);
    }
  }
  if (canConnect) client = mqtt.connect(broker, options);
  if (!client) {
    console.log("energia-fantasma: simulador em modo seco (broker recusado: exige mqtts com CA verificável).");
  } else {
    client.on("connect", () => {
      console.log(`energia-fantasma: simulador conectado ao broker ${broker} (cenário ${scenario})`);
      client!.subscribe(TOPICS.command);
    });
    client.on("message", (_topic, message) => {
      try {
        const parsed = JSON.parse(message.toString()) as { acao?: unknown };
        if (typeof parsed.acao !== "string" || !VALID_COMMANDS.has(parsed.acao)) {
          console.log("comando inválido ignorado (ação fora da lista permitida)");
          return;
        }
        console.log(`comando recebido: ${parsed.acao} → ${sim.handleCommand(parsed.acao)}`);
      } catch {
        console.log("comando inválido ignorado (JSON malformado)");
      }
    });
    client.on("error", (err) => console.error("MQTT:", err.message));
  }
} else {
  console.log(
    `energia-fantasma: simulador em modo seco (sem broker; cenário ${scenario}). ` +
      `Defina MQTT_BROKER=mqtts://127.0.0.1:8883 e MQTT_CA_FILE=../mosquitto/certs/ca.crt para publicar de verdade.`,
  );
}

sim.start();
process.on("SIGINT", () => {
  sim.stop();
  client?.end();
  process.exit(0);
});
