// energia-fantasma — matemática de energia e detecção de standby (firmware).
// Módulo PURO (sem dependência de hardware): mesma lógica da versão
// TypeScript em simulator/src/energyMath.ts. Testável com `pio test -e native`.
//
// Regras:
// - Energia acumulada por integração simples (potência × tempo).
// - Standby = potência entre 0,5 W e 15 W sustentada por 10 min.
//   Histerese na saída: só sai do standby acima de 18 W ou abaixo de 0,5 W.
// - Leitura fora da faixa física (0–10000 W) = falha de sensor: o valor é
//   descartado, nunca acumulado e nunca exibido como "normal" (fail-safe).
// - Custo = energia (kWh) × tarifa configurada. A tarifa é um dado editável
//   (padrão: estimativa ANEEL ~R$ 0,85/kWh sem impostos, dez/2026) — nunca
//   uma verdade fixa. Confira a tarifa na sua conta de luz.
#pragma once

#include <cstddef>
#include <cstdint>

namespace energiafantasma {

// Banda de standby (W) — igual à versão TypeScript.
inline constexpr float kStandbyMinW = 0.5f;
inline constexpr float kStandbyMaxW = 15.0f;
// Tempo mínimo na banda para confirmar standby (10 min).
inline constexpr uint32_t kStandbySustainMs = 10UL * 60UL * 1000UL;
// Histerese: sair do standby exige passar de 1,2× o teto da banda.
inline constexpr float kStandbyExitFactor = 1.2f;
// Potência máxima plausível por tomada (W) — acima disso, falha de sensor.
inline constexpr float kMaxWatts = 10000.0f;

enum class LoadState : uint8_t {
  kDesligado = 0,
  kStandby = 1,
  kLigado = 2,
};

// Classificação instantânea (sem memória).
inline LoadState ClassifyInstant(float watts) {
  if (!(watts >= 0.0f) || watts < kStandbyMinW) return LoadState::kDesligado;
  if (watts <= kStandbyMaxW) return LoadState::kStandby;
  return LoadState::kLigado;
}

// Leitura dentro da faixa física? Fora dela = falha de sensor.
inline bool WattsInRange(float watts) {
  return watts >= 0.0f && watts <= kMaxWatts;
}

// Energia (kWh) a partir de potência (W) e tempo (h). Entrada inválida = 0.
inline float KwhFromWatts(float watts, float hours) {
  if (!(watts >= 0.0f) || !(hours >= 0.0f)) return 0.0f;
  return (watts * hours) / 1000.0f;
}

// Custo (R$) a partir de energia (kWh) e tarifa (R$/kWh). Entrada inválida = 0.
inline float CostBrl(float kwh, float tariff) {
  if (!(kwh >= 0.0f) || !(tariff >= 0.0f)) return 0.0f;
  return kwh * tariff;
}

// Rastreador de standby sustentado (relógio injetável via nowMs).
class StandbyTracker {
 public:
  explicit StandbyTracker(uint32_t sustainedMs = kStandbySustainMs)
      : sustainedMs_(sustainedMs) {}

  LoadState state() const { return state_; }

  // Observa uma potência no instante nowMs. Devolve true quando há transição
  // para standby sustentado (o chamador emite o evento).
  bool Observe(float watts, uint32_t nowMs);

  void Reset();

 private:
  LoadState state_ = LoadState::kDesligado;
  uint32_t sustainedMs_;
  uint32_t bandSinceMs_ = 0;
  bool inBand_ = false;
};

// Acumulador de energia por tomada (kWh total e em standby).
class EnergyAccumulator {
 public:
  void AddSample(float watts, uint32_t nowMs);
  float totalKwh() const { return totalKwh_; }
  float standbyKwh() const { return standbyKwh_; }
  float activeKwh() const { return activeKwh_; }
  void Reset();

 private:
  float totalKwh_ = 0.0f;
  float standbyKwh_ = 0.0f;
  float activeKwh_ = 0.0f;
  uint32_t lastMs_ = 0;
  bool hasLast_ = false;
};

}  // namespace energiafantasma
