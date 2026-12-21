// energia-fantasma — firmware ESP32.
//
// SEGURANÇA (ler antes de ligar):
// - ESTE PROJETO MEDE CORRENTE NA REDE ELÉTRICA (127/220 V). Tensão de rede
//   MATA. Nunca monte ou ajuste o circuito com a rede ligada; use sensor de
//   corrente com isolamento (SCT-013, tipo "clip", sem contato elétrico com
//   o fio) e nunca abra o sensor com a rede energizada. Em dúvida, chame um
//   eletricista. Ver docs/fiação.md.
// - O ESP32 NÃO decide nada de segurança física: ele MEDE e REPORTA. Não há
//   relé de corte nesta versão (roadmap) — o "corte" é você desligando da
//   tomada, guiado pelo painel.
// - A telemetria é local (MQTT TLS na rede local, com usuário/senha e
//   CA local — o broker só escuta mqtts://8883 e o ESP32 valida a
//   cadeia; sem a CA não há conexão). O broker NUNCA é exposto à
//   internet. Sem Wi-Fi/MQTT, o ESP32 continua medindo e acumulando
//   localmente; a telemetria volta quando a rede voltar.
// - Wi-Fi e MQTT via secrets.h (gerado a partir de .env, nunca commitado).
// - Valores em R$ são ESTIMATIVAS com base na tarifa configurada — confira
//   a tarifa na sua conta de luz.
//
// Pinos (ver docs/fiação.md):
//   SCT-013 (tomada 1) -> GPIO 34 | SCT-013 (tomada 2) -> GPIO 35
//   SCT-013 (tomada 3) -> GPIO 32 | SCT-013 (tomada 4) -> GPIO 33
//   LED de status -> GPIO 2 | Botão "zerar acumulado" -> GPIO 0
#include <Arduino.h>
#include <Preferences.h>
#include "esp09_guard.h"
#include "esp09_ota.h"
#include <PubSubClient.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <esp_task_wdt.h>

#include "energy.h"
#include "sensors.h"

// Wi-Fi/MQTT via secrets.h (gerado a partir de .env, nunca commitado).
// Sem secrets.h (ex.: build no CI), usa placeholders — o firmware compila,
// mas só conecta quando o arquivo real existe.
#if __has_include("secrets.h")
#include "secrets.h"
#define ENERGIA_SECRETS_PRESENT 1
#else
#define WIFI_SSID ""
#define WIFI_PASSWORD ""
#define MQTT_BROKER "192.168.0.100"
#define MQTT_PORT 8883
#define MQTT_USER ""
#define MQTT_PASSWORD ""
#endif

// A62 (auditoria 14/12/2026) — falha fechada de verdade: secrets.h real
// SEM a CA (ex.: copiado à mão do exemplo antigo) NÃO compila. O caminho
// suportado é ./scripts/gerar-secrets-firmware.sh, que emite a CA e o
// flag MQTT_CA_CERT_PRESENT. Sem secrets.h (build de CI) compila com
// placeholders, mas mqttReconnect() recusa conectar (ver abaixo).
#if defined(ENERGIA_SECRETS_PRESENT) && !defined(MQTT_CA_CERT_PRESENT)
#error "secrets.h sem MQTT_CA_CERT_PRESENT: gere com ./scripts/gerar-secrets-firmware.sh (TLS com CA e obrigatorio; nao existe MQTT em texto claro)"
#endif

using namespace energiafantasma;

// ---- tomadas monitoradas (até 4 canais SCT-013) ----
struct Outlet {
  const char* id;
  const char* nome;
  uint8_t pin;
  StandbyTracker tracker;
  EnergyAccumulator accumulator;
  float lastWatts = 0.0f;
  LoadState lastState = LoadState::kDesligado;
  // Construtor explícito: a inicialização por lista não é confiável aqui
  // (o struct tem membros com construtor próprio e inicializadores padrão).
  Outlet(const char* id_, const char* nome_, uint8_t pin_)
      : id(id_), nome(nome_), pin(pin_) {}
};

static Outlet kOutlets[] = {
    {"tomada-1", "Tomada 1", 34},
    {"tomada-2", "Tomada 2", 35},
    {"tomada-3", "Tomada 3", 32},
    {"tomada-4", "Tomada 4", 33},
};
static constexpr size_t kNumOutlets = sizeof(kOutlets) / sizeof(kOutlets[0]);

// ---- MQTT ----
static constexpr const char* kMqttTopicTelemetry = "energia-fantasma/telemetria";
static constexpr const char* kMqttTopicEvents = "energia-fantasma/eventos";
static constexpr const char* kMqttTopicCommand = "energia-fantasma/comando";
static constexpr const char* kMqttTopicStatus = "energia-fantasma/status";  // LWT + heartbeat (ESP-09)

// ---- MQTT (TLS obrigatório com CA real; falha fechada sem ela) ----
// Só existe cliente TLS neste firmware: WiFiClient (texto claro) nem é
// incluído. Com a CA, valida a cadeia do broker e fala mqtts://8883.
// Sem CA (build de CI sem secrets.h), mqttReconnect() recusa conectar —
// nunca texto claro, nunca anônimo (A62, auditoria 14/12/2026).
static WiFiClientSecure wifiClientSecure;
static PubSubClient mqttClient(wifiClientSecure);

// Tarifa configurável por comando MQTT (R$/kWh). Padrão: estimativa ANEEL.
static float gTariff = 0.85f;
static constexpr uint32_t kTelemetryIntervalMs = 5000;
static uint32_t lastTelemetryMs = 0;
static uint32_t lastReconnectMs = 0;
static uint32_t lastHeartbeatMs = 0;
static constexpr uint32_t kHeartbeatIntervalMs = 30000;

static void publishEvent(const char* tipo, const String& detalhe) {
  if (!mqttClient.connected()) return;
  char buf[384];
  snprintf(buf, sizeof(buf), "{\"tipo\":\"%s\",\"detalhe\":\"%s\",\"ts\":%lu}",
           tipo, detalhe.c_str(), static_cast<unsigned long>(millis()));
  mqttClient.publish(kMqttTopicEvents, buf);
}

// Lê a potência (W) de um canal SCT-013 por amostragem RMS.
static float readOutletWatts(uint8_t pin) {
  constexpr int kSamples = 200;
  int samples[kSamples];
  for (int i = 0; i < kSamples; i++) {
    samples[i] = analogRead(pin);
    delayMicroseconds(200);
  }
  const float vrms = AdcRms(samples, kSamples);
  const float amps = CurrentFromBurdenVrms(vrms);
  return PowerFromCurrent(amps, kMainsVoltageV);
}

static const char* stateName(LoadState s) {
  switch (s) {
    case LoadState::kStandby: return "standby";
    case LoadState::kLigado: return "ligado";
    default: return "desligado";
  }
}

static void publishTelemetry() {
  char buf[1024];
  int n = snprintf(buf, sizeof(buf),
                   "{\"tomadas\":[");
  for (size_t i = 0; i < kNumOutlets; i++) {
    Outlet& o = kOutlets[i];
    const float watts = readOutletWatts(o.pin);
    o.lastWatts = watts;
    const uint32_t now = millis();
    if (!WattsInRange(watts)) {
      publishEvent("falha", String(o.nome) + ": leitura fora da faixa — verifique a fiação do sensor");
      continue;
    }
    if (o.tracker.Observe(watts, now)) {
      publishEvent("standby", String(o.nome) + ": standby sustentado detectado");
    }
    o.lastState = ClassifyInstant(watts);
    o.accumulator.AddSample(watts, now);
    char item[256];
    snprintf(item, sizeof(item),
             "%s{\"tomadaId\":\"%s\",\"nome\":\"%s\",\"potenciaW\":%.1f,\"tensaoV\":%.0f,"
             "\"correnteA\":%.3f,\"estado\":\"%s\",\"ts\":%lu}",
             i == 0 ? "" : ",", o.id, o.nome, watts, kMainsVoltageV,
             watts / kMainsVoltageV, stateName(o.lastState),
             static_cast<unsigned long>(now));
    strncat(buf, item, sizeof(buf) - strlen(buf) - 1);
  }
  float totalW = 0.0f;
  float standbyW = 0.0f;
  for (size_t i = 0; i < kNumOutlets; i++) {
    totalW += kOutlets[i].lastWatts;
    if (kOutlets[i].lastState == LoadState::kStandby) standbyW += kOutlets[i].lastWatts;
  }
  char tail[160];
  snprintf(tail, sizeof(tail),
           "],\"potenciaTotalW\":%.1f,\"standbyTotalW\":%.1f,\"ts\":%lu,\"cenario\":\"normal\"}",
           totalW, standbyW, static_cast<unsigned long>(millis()));
  strncat(buf, tail, sizeof(buf) - strlen(buf) - 1);
  mqttClient.publish(kMqttTopicTelemetry, buf, true);
  (void)n;
}

static void onMqttMessage(char* topic, byte* payload, unsigned int length) {
  if (strcmp(topic, kMqttTopicCommand) != 0) return;
  char msg[128];
  const size_t copyLen = length < sizeof(msg) - 1 ? length : sizeof(msg) - 1;
  memcpy(msg, payload, copyLen);
  msg[copyLen] = '\0';
  // Comandos aceitos: {"acao":"modo_noite"|"modo_normal"|"modo_ferias"|"zerar_acumulado"}
  // e {"acao":"tarifa","valor":0.95}. Qualquer outra coisa é ignorada.
  if (strstr(msg, "zerar_acumulado") != nullptr) {
    for (size_t i = 0; i < kNumOutlets; i++) {
      kOutlets[i].accumulator.Reset();
      kOutlets[i].tracker.Reset();
    }
    publishEvent("comando", "acumulado zerado pelo painel");
    return;
  }
  if (strstr(msg, "\"acao\":\"tarifa\"") != nullptr) {
    const char* v = strstr(msg, "\"valor\":");
    if (v != nullptr) {
      const float t = static_cast<float>(atof(v + 8));
      if (t >= 0.01f && t <= 10.0f) {
        gTariff = t;  // tarifa é dado editável; faixa validada
        publishEvent("tarifa", "tarifa atualizada no firmware");
      }
    }
    return;
  }
  // modo_noite / modo_normal / modo_ferias: só registram o modo (a decisão de
  // desligar é do usuário, no painel — o firmware não corta energia sozinho).
  if (strstr(msg, "modo_noite") != nullptr || strstr(msg, "modo_normal") != nullptr ||
      strstr(msg, "modo_ferias") != nullptr) {
    publishEvent("comando", "modo registrado no firmware");
  }
}

static bool mqttReconnect() {
#ifndef MQTT_CA_CERT_PRESENT
  return false;  // sem CA não há conexão: nada de texto claro/anônimo
#else
  if (strlen(MQTT_USER) == 0 || strlen(MQTT_PASSWORD) == 0) return false;
  if (mqttClient.connected()) return true;
  const uint32_t now = millis();
  if (now - lastReconnectMs < 5000) return false;  // backoff: tenta a cada 5 s
  lastReconnectMs = now;
  const String clientId = "energia-fantasma-" + String((uint32_t)ESP.getEfuseMac(), HEX);
  const bool ok = mqttClient.connect(clientId.c_str(), MQTT_USER, MQTT_PASSWORD,
                                     kMqttTopicStatus, 1, true, "{\"estado\":\"offline\"}");  // LWT retido
  if (ok) {
    mqttClient.subscribe(kMqttTopicCommand);
    mqttClient.publish(kMqttTopicStatus, "{\"estado\":\"online\"}", true);
  }
  return ok;
#endif
}

// ESP-09 (2026-12-21): sequencia monotonica de versao persistida em
// NVS (anti-rollback). Downgrade detectado na partida fica registrado
// e sinalizado; a recusa na instalacao exige OTA assinado A/B e
// secure boot em hardware, aberto nomeado em docs/ESPECIALISTAS.md.
// O alerta local nunca e desligado por isto: aparelho de seguranca
// mudo e pior que aparelho em versao antiga sinalizada.
static constexpr uint32_t kFirmwareSeqEsp09 = 2;
static bool g_downgrade_detectado_esp09 = false;
static uint8_t g_medicao_esp09[32] = {};
static void VerificarAntiRollbackEsp09() {
  Preferences prefs_esp09;
  prefs_esp09.begin("esp09", false);
  const uint32_t persistida = prefs_esp09.getUInt("fw_seq", 0);
  if (energiafantasma::DecidirVersao(kFirmwareSeqEsp09, persistida) ==
      energiafantasma::DecisaoVersao::kDowngradeRecusado) {
    g_downgrade_detectado_esp09 = true;
    Serial.println("ESP-09: downgrade recusado, sequencia persistida maior");
  }
  // A sequencia persistida so avanca na confirmacao de saude da
  // imagem (Esp09OtaSaudeTick no loop): imagem nova que nao
  // confirma retorna a anterior sem virar downgrade.
  prefs_esp09.end();
  Serial.printf("ESP-09: sequencia %u, downgrade detectado: %s\n",
                static_cast<unsigned>(kFirmwareSeqEsp09),
                g_downgrade_detectado_esp09 ? "sim" : "nao");
  char particao_esp09[17] = "desconhecida";
  uint8_t hash_imagem_esp09[32] = {};
  energiafantasma::ota_aparelho::ParticaoAtiva(particao_esp09, sizeof(particao_esp09));
  energiafantasma::ota_aparelho::HashImagemAtiva(hash_imagem_esp09);
  energiafantasma::MedirFirmwareCompleta("energia-fantasma", kFirmwareSeqEsp09, "producao",
                              particao_esp09, hash_imagem_esp09,
                              g_medicao_esp09);
  Serial.printf("ESP-09: medicao %02x%02x%02x%02x\n", g_medicao_esp09[0],
                g_medicao_esp09[1], g_medicao_esp09[2], g_medicao_esp09[3]);
}

void setup() {
  VerificarAntiRollbackEsp09();
  Serial.begin(115200);
  // Watchdog (ESP-09): trava de loop vira reinício, nunca aparelho mudo.
#if defined(ESP_ARDUINO_VERSION_MAJOR) && ESP_ARDUINO_VERSION_MAJOR >= 3
  esp_task_wdt_config_t wdtCfg = {.timeout_ms = 30000, .idle_core_mask = 0, .trigger_panic = true};
  esp_task_wdt_init(&wdtCfg);
#else
  esp_task_wdt_init(30, true);
#endif
  esp_task_wdt_add(nullptr);
  pinMode(2, OUTPUT);       // LED de status
  pinMode(0, INPUT_PULLUP); // botão "zerar acumulado"
  analogReadResolution(12);

  WiFi.mode(WIFI_STA);
  if (strlen(WIFI_SSID) > 0) {
    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  }
#ifdef MQTT_CA_CERT_PRESENT
  wifiClientSecure.setCACert(MQTT_CA_CERT);
#endif
  mqttClient.setServer(MQTT_BROKER, MQTT_PORT);
  mqttClient.setCallback(onMqttMessage);
  mqttClient.setBufferSize(2048);
}

void loop() {
  energiafantasma::ota_aparelho::Esp09OtaSaudeTick(kFirmwareSeqEsp09);
  esp_task_wdt_reset();
  // Heartbeat (ESP-09/20): status retido a cada 30 s; o LWT marca offline
  // se o aparelho sumir sem despedida.
  if (mqttClient.connected() && millis() - lastHeartbeatMs >= kHeartbeatIntervalMs) {
    lastHeartbeatMs = millis();
    char hb[96];
    snprintf(hb, sizeof(hb), "{\"estado\":\"online\",\"uptimeMs\":%lu}",
             static_cast<unsigned long>(millis()));
    mqttClient.publish(kMqttTopicStatus, hb, true);
  }
  // Wi-Fi/MQTT: tenta reconectar com backoff; sem rede, continua medindo.
  if (WiFi.status() == WL_CONNECTED) {
    mqttReconnect();
    mqttClient.loop();
  }

  // Botão físico: zera o acumulado (debounce simples).
  if (digitalRead(0) == LOW) {
    delay(50);
    if (digitalRead(0) == LOW) {
      for (size_t i = 0; i < kNumOutlets; i++) {
        kOutlets[i].accumulator.Reset();
      }
      publishEvent("comando", "acumulado zerado no botão físico");
      while (digitalRead(0) == LOW) delay(10);
    }
  }

  const uint32_t now = millis();
  if (now - lastTelemetryMs >= kTelemetryIntervalMs) {
    lastTelemetryMs = now;
    if (mqttClient.connected()) {
      publishTelemetry();
      digitalWrite(2, HIGH);
    } else {
      // Sem broker: mede e acumula localmente (a telemetria volta com a rede).
      for (size_t i = 0; i < kNumOutlets; i++) {
        const float watts = readOutletWatts(kOutlets[i].pin);
        if (WattsInRange(watts)) {
          kOutlets[i].accumulator.AddSample(watts, now);
          kOutlets[i].lastWatts = watts;
          kOutlets[i].lastState = ClassifyInstant(watts);
        }
      }
      digitalWrite(2, LOW);
    }
  }
  (void)gTariff;  // a tarifa é usada pelo painel no cálculo em R$
}
