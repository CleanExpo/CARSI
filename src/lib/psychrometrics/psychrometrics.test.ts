import { describe, expect, it } from 'vitest';

import {
  dewPoint,
  humidityRatio,
  saturationVapourPressure,
  specificVolume,
  vapourPressureDeficit,
  waterRemoval,
} from './psychrometrics';

describe('psychrometrics', () => {
  it('matches the figures worked by hand in the lessons', () => {
    expect(saturationVapourPressure(24)).toBeCloseTo(29.8, 1);
    expect(humidityRatio(18, 70)).toBeCloseTo(9.0, 1);
    expect(humidityRatio(28, 70)).toBeCloseTo(16.7, 1);
    expect(humidityRatio(24, 72)).toBeCloseTo(13.5, 1);
    expect(dewPoint(24, 72)).toBeCloseTo(18.6, 1);
    expect(vapourPressureDeficit(24, 90)).toBeCloseTo(0.3, 2);
    expect(vapourPressureDeficit(26, 45)).toBeCloseTo(1.85, 2);
    expect(specificVolume(26, 62)).toBeCloseTo(0.87, 2);
  });

  it('agrees with an independent published example: 7 °C at 70% has a 1.9 °C dew point and falls to about 30% at 20 °C', () => {
    // ABCB, Condensation in buildings handbook (NCC 2025).
    expect(dewPoint(7, 70)).toBeCloseTo(1.9, 1);
    const rhAt20 = (saturationVapourPressure(7) * 70) / saturationVapourPressure(20);
    expect(rhAt20).toBeGreaterThan(29);
    expect(rhAt20).toBeLessThan(31);
  });

  it('warming air changes RH but not the water it carries', () => {
    const cool = humidityRatio(18, 70);
    const rhWarm = (saturationVapourPressure(18) * 70) / saturationVapourPressure(28);
    expect(humidityRatio(28, rhWarm)).toBeCloseTo(cool, 6);
  });

  it('saturated air has a dew point equal to its temperature and no deficit', () => {
    expect(dewPoint(21, 100)).toBeCloseTo(21, 6);
    expect(vapourPressureDeficit(21, 100)).toBeCloseTo(0, 9);
  });

  it('thinner air at altitude weighs less per cubic metre', () => {
    expect(specificVolume(26, 62, 898.7)).toBeCloseTo(0.98, 2);
  });

  it('gives the lesson answer for the townhouse dehumidifier', () => {
    const r = waterRemoval({ t: 26, rh: 62 }, { t: 40, rh: 20 }, 500);
    expect(r.inlet).toBeCloseTo(13.1, 1);
    expect(r.outlet).toBeCloseTo(9.2, 1);
    expect(r.depression).toBeCloseTo(3.9, 1);
    expect(Math.round(r.litresPerDay)).toBe(54);
  });

  it('keeps full precision when the difference is small', () => {
    expect(waterRemoval({ t: 24, rh: 58 }, { t: 32, rh: 32 }, 400).litresPerDay).toBeCloseTo(
      14.9,
      1
    );
  });

  it('obeys the energy balance: the outlet cannot be cooler than its lost vapour makes it', () => {
    // Heat in moist air, kJ per kg of dry air. The machine adds its electricity, so heat never falls.
    const heat = (t: number, g: number) => 1.006 * t + (g / 1000) * (2501 + 1.86 * t);
    const r = waterRemoval({ t: 26, rh: 62 }, { t: 40, rh: 20 }, 500);
    const kw = (r.dryAirKgPerHour / 3600) * (heat(40, r.outlet) - heat(26, r.inlet));
    expect(kw).toBeGreaterThan(0.6);
    expect(kw).toBeLessThan(0.9);
  });

  it('never reports negative removal when the outlet carries more water', () => {
    expect(waterRemoval({ t: 22, rh: 40 }, { t: 30, rh: 60 }, 500).litresPerDay).toBe(0);
  });
});
