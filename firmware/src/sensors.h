// energia-fantasma — leitura de corrente com SCT-013 (sem biblioteca externa).
// O SCT-013-000 é um transformador de corrente com saída em corrente: o
// resistor burden (33 Ω) converte para tensão e o ESP32 calcula o RMS por
// amostragem. Sem biblioteca de terceiros, o cálculo é explícito e testável.
//
// CALIBRAÇÃO: meça a corrente real com um alicate amperímetro e ajuste
// `kBurdenOhms` / `kTurns` até o valor bater. Nunca confie no valor de
// fábrica sem conferir — um burden errado multiplica o erro em tudo.
#pragma once

#include <cstdint>

namespace energiafantasma {

// SCT-013-000: 100 A : 50 mA (2000 espiras). Burden de 33 Ω.
inline constexpr float kSctTurns = 2000.0f;
inline constexpr float kBurdenOhms = 33.0f;
// Tensão de referência do ADC do ESP32 (3,3 V) e resolução de 12 bits.
inline constexpr float kAdcRefV = 3.3f;
inline constexpr int kAdcMax = 4095;
// Tensão nominal da rede (ajustar na instalação: 127 V ou 220 V).
inline constexpr float kMainsVoltageV = 127.0f;

// Converte a tensão RMS medida no burden para corrente RMS (A).
inline float CurrentFromBurdenVrms(float vrms) {
  if (!(vrms >= 0.0f)) return 0.0f;
  const float secondaryA = vrms / kBurdenOhms;
  return secondaryA * kSctTurns;
}

// Potência aparente (W) a partir de corrente (A) e tensão (V).
inline float PowerFromCurrent(float amps, float volts) {
  if (!(amps >= 0.0f) || !(volts >= 0.0f)) return 0.0f;
  return amps * volts;
}

// RMS de um vetor de amostras ADC (contas 0–4095) em torno do meio (2048).
// Amostras fora da faixa são ignoradas (nunca entram no RMS).
float AdcRms(int const* samples, uint32_t count);

}  // namespace energiafantasma
