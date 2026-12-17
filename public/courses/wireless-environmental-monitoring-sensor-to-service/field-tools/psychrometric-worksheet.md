# Psychrometric worksheet

Purpose: work out vapour pressure, dew point and humidity ratio (g/kg dry air) from air temperature, RH and an assumed pressure.

Job / site: ____________________  Date: ____________  Done by: ____________
Logger ID: ____________  Assumed pressure P: ________ Pa (this course uses 101 325 Pa = 101.325 kPa unless stated)

## Equation (NPL, constants 611.2 Pa, 17.62, 243.12)

1. Saturation pressure: es = 611.2 x exp(17.62 x T / (243.12 + T)) Pa  (T in deg C)
2. Vapour pressure: e = RH / 100 x es  (Pa)
3. g = ln(e / 611.2), then dew point Td = 243.12 x g / (17.62 - g)  (deg C)
4. Humidity ratio: w = 621.98 x e / (P - e)  (g/kg dry air, P and e in Pa)

Checks: RH must be above 0 and not more than 100; e must be below P. At 100 %RH, Td equals T. At 0 %RH there is no finite dew point. Flag invalid inputs; do not clamp them. The equation is stated for -45 to +60 deg C. Use a validated calculator or psychrometric software for real jobs. Worked values are illustrative.

## Worked rows (illustrative, P = 101 325 Pa)

| Row | T (deg C) | RH (%) | es (Pa) | e (Pa) | g | Td (deg C) | w (g/kg) |
|---|---|---|---|---|---|---|---|
| A | 20 | 80 | 2332.60 | 1866.08 | 1.1162 | 16.44 | 11.67 |
| B | 28 | 50 | 3771.15 | 1885.57 | 1.1266 | 16.61 | 11.79 |

Compare: row B reads 30 percentage points lower than row A, yet w differs by only 0.12 g/kg. This is a rounded example; at constant pressure and without moisture transfer, exact heating from 20 °C/80% RH to 28 °C gives about 49.48% RH and unchanged humidity ratio.
Surface check (same method, 24 deg C and 65 %RH: es 2976.59 Pa, e 1934.78 Pa, g 1.1523, w 12.11 g/kg): the dew point is 17.01 deg C. A surface at 15 deg C is 2.01 deg C below it, so condensation is possible at that spot.

## Blank rows

| Row | T (deg C) | RH (%) | es (Pa) | e (Pa) | g | Td (deg C) | w (g/kg) |
|---|---|---|---|---|---|---|---|
| 1 | | | | | | | |
| 2 | | | | | | | |
| 3 | | | | | | | |
| 4 | | | | | | | |
| 5 | | | | | | | |
| 6 | | | | | | | |

## Surface comparison

Surface temperature: ________ deg C  Method / instrument ID: ____________
Dew point from the row above: ________ deg C  Surface minus dew point: ________ deg C
Condensation possible at this spot (surface at or below dew point)?  Yes / No / Too close to call
Notes (sensor accuracy, side-by-side check result, time of reading): ______________________________

This supports an investigation. It does not prove the cause of the moisture.

CARSI · Wireless Environmental Monitoring · field tool (draft for review)
