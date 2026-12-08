// energia-fantasma — RMS do ADC (puro, testável).
#include <math.h>

#include "sensors.h"

namespace energiafantasma {

float AdcRms(int const* samples, uint32_t count) {
  if (samples == nullptr || count == 0) return 0.0f;
  double sumSq = 0.0;
  uint32_t valid = 0;
  for (uint32_t i = 0; i < count; i++) {
    const int s = samples[i];
    if (s < 0 || s > kAdcMax) continue;  // amostra fora da faixa: ignorada
    const double centered = static_cast<double>(s - kAdcMax / 2);
    sumSq += centered * centered;
    valid++;
  }
  if (valid == 0) return 0.0f;
  const double rmsCounts = sqrt(sumSq / static_cast<double>(valid));
  return static_cast<float>(rmsCounts * (kAdcRefV / kAdcMax));
}

}  // namespace energiafantasma
