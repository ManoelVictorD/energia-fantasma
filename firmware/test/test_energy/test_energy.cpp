// energia-fantasma — testes nativos (PlatformIO + Unity).
// Cobrem a matemática de energia, a detecção de standby e o RMS do sensor.
// Rodar com: `pio test -e native` (sem hardware).
#include <math.h>
#include <unity.h>

#include "energy.h"
#include "sensors.h"

using namespace energiafantasma;

void test_kwh_e_custo(void) {
  TEST_ASSERT_FLOAT_WITHIN(0.0001f, 1.0f, KwhFromWatts(100.0f, 10.0f));
  TEST_ASSERT_FLOAT_WITHIN(0.0001f, 0.85f, CostBrl(1.0f, 0.85f));
  TEST_ASSERT_FLOAT_WITHIN(0.0001f, 0.0f, KwhFromWatts(-5.0f, 10.0f));
  TEST_ASSERT_FLOAT_WITHIN(0.0001f, 0.0f, CostBrl(10.0f, -1.0f));
}

void test_classificacao_instantanea(void) {
  TEST_ASSERT_EQUAL((int)LoadState::kDesligado, (int)ClassifyInstant(0.0f));
  TEST_ASSERT_EQUAL((int)LoadState::kDesligado, (int)ClassifyInstant(0.4f));
  TEST_ASSERT_EQUAL((int)LoadState::kStandby, (int)ClassifyInstant(0.5f));
  TEST_ASSERT_EQUAL((int)LoadState::kStandby, (int)ClassifyInstant(11.0f));
  TEST_ASSERT_EQUAL((int)LoadState::kStandby, (int)ClassifyInstant(15.0f));
  TEST_ASSERT_EQUAL((int)LoadState::kLigado, (int)ClassifyInstant(15.1f));
  TEST_ASSERT_EQUAL((int)LoadState::kLigado, (int)ClassifyInstant(1200.0f));
}

void test_faixa_fisica(void) {
  TEST_ASSERT_TRUE(WattsInRange(0.0f));
  TEST_ASSERT_TRUE(WattsInRange(10000.0f));
  TEST_ASSERT_FALSE(WattsInRange(-1.0f));
  TEST_ASSERT_FALSE(WattsInRange(10001.0f));
}

void test_standby_sustentado(void) {
  StandbyTracker t(10 * 60 * 1000);  // 10 min
  TEST_ASSERT_FALSE(t.Observe(11.0f, 0));
  TEST_ASSERT_EQUAL((int)LoadState::kDesligado, (int)t.state());
  TEST_ASSERT_FALSE(t.Observe(11.0f, 9 * 60 * 1000));
  TEST_ASSERT_TRUE(t.Observe(11.0f, 10 * 60 * 1000));
  TEST_ASSERT_EQUAL((int)LoadState::kStandby, (int)t.state());
  // Pico curto não confirma: reseta antes dos 10 min.
  StandbyTracker t2(10 * 60 * 1000);
  TEST_ASSERT_FALSE(t2.Observe(11.0f, 0));
  TEST_ASSERT_FALSE(t2.Observe(0.0f, 5 * 60 * 1000));
  TEST_ASSERT_FALSE(t2.Observe(11.0f, 10 * 60 * 1000));
  TEST_ASSERT_EQUAL((int)LoadState::kDesligado, (int)t2.state());
}

void test_standby_histerese(void) {
  StandbyTracker t(1000);
  TEST_ASSERT_FALSE(t.Observe(11.0f, 0));
  TEST_ASSERT_TRUE(t.Observe(11.0f, 2000));
  TEST_ASSERT_EQUAL((int)LoadState::kStandby, (int)t.state());
  // 16 W ainda é standby (histerese: só sai acima de 18 W).
  TEST_ASSERT_FALSE(t.Observe(16.0f, 3000));
  TEST_ASSERT_EQUAL((int)LoadState::kStandby, (int)t.state());
  TEST_ASSERT_FALSE(t.Observe(95.0f, 4000));
  TEST_ASSERT_EQUAL((int)LoadState::kLigado, (int)t.state());
}

void test_acumulador(void) {
  EnergyAccumulator acc;
  acc.AddSample(1000.0f, 0);
  acc.AddSample(1000.0f, 3600000);  // 1 h a 1000 W = 1 kWh
  acc.AddSample(10.0f, 7200000);    // 1 h a 10 W = 0,01 kWh standby
  TEST_ASSERT_FLOAT_WITHIN(0.0001f, 1.01f, acc.totalKwh());
  TEST_ASSERT_FLOAT_WITHIN(0.0001f, 1.0f, acc.activeKwh());
  TEST_ASSERT_FLOAT_WITHIN(0.0001f, 0.01f, acc.standbyKwh());
}

void test_acumulador_ignora_invalido(void) {
  EnergyAccumulator acc;
  acc.AddSample(1000.0f, 0);
  acc.AddSample(1000.0f, 0 - 1000);       // fora de ordem
  acc.AddSample(1000.0f, 2 * 3600000);    // intervalo de 2 h > teto de 1 h
  acc.AddSample(-50.0f, 3 * 3600000);     // potência inválida
  TEST_ASSERT_FLOAT_WITHIN(0.0001f, 0.0f, acc.totalKwh());
}

void test_rms(void) {
  // Onda senoidal de amplitude 1000 contas em torno de 2048.
  int samples[200];
  for (int i = 0; i < 200; i++) {
    samples[i] = 2048 + (int)(1000.0 * sin(2.0 * 3.14159265 * i / 20.0));
  }
  const float vrms = AdcRms(samples, 200);
  // RMS esperado: (1000 / sqrt(2)) * (3,3 / 4095) ≈ 0,57 V.
  TEST_ASSERT_FLOAT_WITHIN(0.05f, 0.57f, vrms);
  TEST_ASSERT_FLOAT_WITHIN(0.0001f, 0.0f, AdcRms(nullptr, 0));
  // Todas as amostras fora da faixa: nenhuma válida → RMS 0.
  const int bad[3] = {-5, 99999, 5000};
  TEST_ASSERT_FLOAT_WITHIN(0.0001f, 0.0f, AdcRms(bad, 3));
}

void test_corrente_e_potencia(void) {
  // 0,1 V RMS no burden de 33 Ω → 0,00303 A no secundário → 6,06 A no primário.
  TEST_ASSERT_FLOAT_WITHIN(0.01f, 6.06f, CurrentFromBurdenVrms(0.1f));
  TEST_ASSERT_FLOAT_WITHIN(0.05f, 769.62f, PowerFromCurrent(6.06f, 127.0f));
  TEST_ASSERT_FLOAT_WITHIN(0.0001f, 0.0f, CurrentFromBurdenVrms(-1.0f));
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_kwh_e_custo);
  RUN_TEST(test_classificacao_instantanea);
  RUN_TEST(test_faixa_fisica);
  RUN_TEST(test_standby_sustentado);
  RUN_TEST(test_standby_histerese);
  RUN_TEST(test_acumulador);
  RUN_TEST(test_acumulador_ignora_invalido);
  RUN_TEST(test_rms);
  RUN_TEST(test_corrente_e_potencia);
  return UNITY_END();
}
