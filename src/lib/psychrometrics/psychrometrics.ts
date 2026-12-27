/**
 * Moist-air arithmetic for CARSI lessons. Metric throughout.
 *
 * Vapour pressure and mixing ratio follow the formulas published by the US National Weather Service
 * (weather.gov/media/epz/wxcalc/vaporPressure.pdf and mixingRatio.pdf). Specific volume is the ideal
 * gas law for dry air at its own partial pressure. The lessons state these sources, so a change here
 * must be matched by the worked examples in the course.
 */

/** Standard sea-level pressure, hPa. */
export const SEA_LEVEL_HPA = 1013.25;

/** Gas constant for dry air, J/(kg·K). */
const R_DRY_AIR = 287.05;

/** Saturation vapour pressure in hPa at `t` °C. */
export function saturationVapourPressure(t: number): number {
  return 6.11 * 10 ** ((7.5 * t) / (237.3 + t));
}

/** Vapour pressure in hPa of air at `t` °C and `rh` per cent. */
export function vapourPressure(t: number, rh: number): number {
  return (saturationVapourPressure(t) * rh) / 100;
}

/** Humidity ratio: grams of water vapour carried by each kilogram of dry air. */
export function humidityRatio(t: number, rh: number, pressure = SEA_LEVEL_HPA): number {
  const e = vapourPressure(t, rh);
  return (621.97 * e) / (pressure - e);
}

/** Dew point in °C. `rh` must be above zero. */
export function dewPoint(t: number, rh: number): number {
  // Saturated air is at its dew point. Say so exactly, rather than to within floating-point error.
  if (rh === 100) return t;
  const x = Math.log10(vapourPressure(t, rh) / 6.11);
  return (237.3 * x) / (7.5 - x);
}

/** Vapour pressure deficit in kPa: how far the air is from full. */
export function vapourPressureDeficit(t: number, rh: number): number {
  return (saturationVapourPressure(t) - vapourPressure(t, rh)) / 10;
}

/** Cubic metres occupied by each kilogram of dry air. */
export function specificVolume(t: number, rh: number, pressure = SEA_LEVEL_HPA): number {
  return (R_DRY_AIR * (t + 273.15)) / ((pressure - vapourPressure(t, rh)) * 100);
}

export interface WaterRemoval {
  inlet: number;
  outlet: number;
  /** g/kg left behind in the machine. Negative when the outlet is wetter than the inlet. */
  depression: number;
  dryAirKgPerHour: number;
  litresPerDay: number;
}

/**
 * Water a dehumidifier removes, from the air on each side of it. Full precision throughout; round
 * only for display. Never negative: no depression means no removal.
 */
export function waterRemoval(
  inlet: { t: number; rh: number },
  outlet: { t: number; rh: number },
  airflowM3PerHour: number
): WaterRemoval {
  const a = humidityRatio(inlet.t, inlet.rh);
  const b = humidityRatio(outlet.t, outlet.rh);
  const dryAirKgPerHour = airflowM3PerHour / specificVolume(inlet.t, inlet.rh);
  return {
    inlet: a,
    outlet: b,
    depression: a - b,
    dryAirKgPerHour,
    litresPerDay: Math.max(0, (dryAirKgPerHour * (a - b) * 24) / 1000),
  };
}
