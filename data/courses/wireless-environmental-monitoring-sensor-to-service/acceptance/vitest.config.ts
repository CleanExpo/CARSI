import nativePg from '../../../../config/vitest.pg.config';

// Reuse native isolation; replace include rather than concatenate the full PG suite.
const gp809AcceptanceConfig = {
  ...nativePg,
  test: {
    ...nativePg.test,
    include: ['data/courses/wireless-environmental-monitoring-sensor-to-service/acceptance/native-completion.pg.test.ts'],
  },
};

export default gp809AcceptanceConfig;
