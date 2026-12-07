# Data completeness worksheet

Course: Wireless Environmental Monitoring: From Sensor to Service. Modules 6.1 and 6.2.
All data below are invented for teaching. They are not site readings.

Time zone for this exercise: local time, fixed UTC+10. Sample interval: 5 minutes.
Window: 09:00 to 09:55, 12 expected samples per channel.

## 1. Dataset

| Time | Temperature (°C) | RH (%RH) | CO2 (ppm) | PM2.5 indicative (µg/m³) |
| --- | --- | --- | --- | --- |
| 09:00 | 25 | 60 | 650 | 8 |
| 09:05 | 25 | 60 | 700 | 9 |
| 09:10 | 25 | 61 | 810 | 10 |
| 09:15 | missing | missing | missing | missing |
| 09:20 | 25 | 75 | 990 | 34 |
| 09:25 | 25 | 74 | 1010 | 31 |
| 09:30 | 25 | 70 | 870 | 22 |
| 09:35 | 25 | 65 | 710 | 13 |
| 09:40 | 25 | 62 | 680 | 10 |
| 09:45 | 25 | 60 | 640 | 8 |
| 09:50 | missing | missing | missing | missing |
| 09:55 | 25 | 60 | 630 | 8 |

## 2. Tasks

1. Count expected samples, valid samples and missing samples for each channel.
2. Calculate completeness for each channel: valid / expected, as a percentage.
3. Sketch a graph of RH against time. Put units on the vertical axis, the time zone on the horizontal axis, and break the line at the missing samples. Do not write zero and do not join across a gap.
4. Calculate the mean RH of the valid samples and state n.
5. Calculate the dew point at 09:00 (25 °C, 60 %RH) with the NPL equation: es = 611.2 x exp(17.62 x T / (243.12 + T)) Pa; e = RH/100 x es; dew point from the inverted equation. Assume 101.325 kPa. State whether a 15 °C surface is above or below it.
6. Write three observations. An observation says only what the data show.
7. Write two hypotheses, each with the check that would test it. A hypothesis is a possible explanation, not a finding.
8. Write a two-sentence client statement that separates evidence from limits. Do not claim a cause, a diagnosis or compliance.

## 3. Space for your answers

Completeness: ______________________________

Mean RH (n = __): ______________  Dew point at 09:00: ______________

Observations:
1. ________________________________________________
2. ________________________________________________
3. ________________________________________________

Hypotheses and checks:
1. ________________________________________________
2. ________________________________________________

Client statement: ________________________________________________

## 4. Answer key

Do not read until you have finished.

1. Expected 12, valid 10, missing 2, for each channel.
2. Completeness = 10 / 12 = 83.3% for each channel.
3. The graph has two breaks, at 09:15 and 09:50. The two missing samples stay unknown and are never zero.
4. Valid RH values: 60, 60, 61, 75, 74, 70, 65, 62, 60, 60. Sum = 647. Mean = 647 / 10 = 64.7 %RH, n = 10. A peak may have fallen in a gap, so the true mean could differ.
5. At 25 °C and 60 %RH, with 101.325 kPa assumed: es is about 3.16 kPa, e is about 1.90 kPa, dew point is about 16.7 °C and humidity ratio is about 11.9 g/kg dry air. A 15 °C surface is below 16.7 °C, so condensation is possible at that surface if the adjacent air has those conditions.
6. Example observations: (a) RH rose from 61% at 09:10 to 75% at 09:20. (b) PM2.5 rose from 10 to 34 µg/m³ and CO2 from 810 to 990 ppm over the same period. (c) Samples at 09:15 and 09:50 are missing, so completeness is 83.3%.
7. Example hypotheses: (a) Activity in the room raised moisture and CO2; check with the event log or occupant. (b) The PM2.5 rise is partly a response to high RH, because particle sensors are sensitive to high RH; check a second particle sensor and RH on the same time axis.
8. Example statement: "Humidity, CO2 and indicative particle readings rose together at about 09:20, and two scheduled samples are missing. Activity in the room or humidity effects on the particle sensor may explain this, so inspect the room and check the event log before concluding a cause."

Never replace a missing value with zero. Never draw a line across a gap as if it were measured.
