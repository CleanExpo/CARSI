# Instrument signal-chain card

Purpose: trace each instrument type from sensing element to reported value, and write down its likely interferences and what its reading cannot tell you. Designs vary; check the device in front of you.

Job / site: ______________________  Date: ____________  Prepared by: ______________________

For each instrument fill in: sensing element | conversion and correction | how the value is reported | likely interferences | what the reading cannot tell you.

## Temperature and humidity logger
- Sensing element: temperature element and humidity element in vented housing
- Conversion / correction: circuit converts signals; firmware may correct: ______________________
- Interferences to check: heat from electronics, sun on housing, wetting
- Cannot tell you: conditions elsewhere in the room
- Device ID / location: ______________________

## Optical particle sensor
- Sensing element: light scattering from particles in a chamber
- Conversion / correction: software estimates concentration: ______________________
- Interferences to check: high relative humidity, blocked inlet, fan condition
- Cannot tell you: what the particles are; treat readings as a guide only
- Device ID / location: ______________________

## NDIR CO2 sensor
- Sensing element: infrared absorption by CO2 across a gas path
- Conversion / correction: processing gives ppm; setup per the device instructions: ______________________
- Things to check: placement, air reaching the sensor, setup per the device instructions
- Cannot tell you: other pollutants; low CO2 does not exclude them
- Device ID / location: ______________________

## Differential pressure logger
- Sensing element: two ports and a sensing element
- Conversion / correction: reports high port minus low port
- Interferences to check: kinked or blocked tube, displaced port, wind at an outdoor reference
- Cannot tell you: whether a barrier works from one reading
- High port to: ______________  Low port to: ______________  Sign convention: ______________

## Material moisture logger
- Sensing element: probe in or on the material; scale it is set to: ______________
- Conversion / correction: scale (usually timber-based): ______________________
- Interferences to check: material type, scale, position
- Cannot tell you: a moisture percentage of a non-timber material in wood-equivalent mode
- Scale / material / position: ______________________

## Gateway
- Function: receives sensor messages and forwards them (cellular, Wi-Fi or LoRa)
- Conversion / correction: own clock, power and link: ______________________
- Interferences to check: power loss, link outage, late or missing data
- Cannot tell you: whether the sensor was measuring
- Clock checked against upload time and measurement time: [ ]

CARSI · Wireless Environmental Monitoring · field tool (draft for review)
