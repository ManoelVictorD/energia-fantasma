// energia-fantasma — implementação (pura, sem hardware).
#include "energy.h"

namespace energiafantasma {

bool StandbyTracker::Observe(float watts, uint32_t nowMs) {
  if (state_ == LoadState::kStandby) {
    if (watts > kStandbyMaxW * kStandbyExitFactor) {
      state_ = LoadState::kLigado;
      inBand_ = false;
    } else if (watts < kStandbyMinW) {
      state_ = LoadState::kDesligado;
      inBand_ = false;
    }
    return false;
  }

  const LoadState instant = ClassifyInstant(watts);
  if (instant == LoadState::kStandby) {
    if (!inBand_) {
      inBand_ = true;
      bandSinceMs_ = nowMs;
    }
    if (nowMs - bandSinceMs_ >= sustainedMs_) {
      state_ = LoadState::kStandby;
      return true;
    }
    return false;
  }

  inBand_ = false;
  state_ = instant;
  return false;
}

void StandbyTracker::Reset() {
  state_ = LoadState::kDesligado;
  inBand_ = false;
  bandSinceMs_ = 0;
}

void EnergyAccumulator::AddSample(float watts, uint32_t nowMs) {
  if (!WattsInRange(watts)) return;  // fora da faixa: descartada, nunca acumulada
  if (hasLast_) {
    const uint32_t dtMs = nowMs - lastMs_;
    // Intervalo absurdo (> 1 h) ou fora de ordem: ignorado, nunca infla o custo.
    if (dtMs > 0 && dtMs <= 3600000UL) {
      const float hours = static_cast<float>(dtMs) / 3600000.0f;
      const float kwh = KwhFromWatts(watts, hours);
      totalKwh_ += kwh;
      const LoadState s = ClassifyInstant(watts);
      if (s == LoadState::kStandby) {
        standbyKwh_ += kwh;
      } else if (s == LoadState::kLigado) {
        activeKwh_ += kwh;
      }
    }
  }
  lastMs_ = nowMs;
  hasLast_ = true;
}

void EnergyAccumulator::Reset() {
  totalKwh_ = 0.0f;
  standbyKwh_ = 0.0f;
  activeKwh_ = 0.0f;
  hasLast_ = false;
  lastMs_ = 0;
}

}  // namespace energiafantasma
