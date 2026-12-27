// BowlingLab V22 — V21 Bug 1 Reproduction Fixture
// Exact historical scenario from independent V21 audit:
//   Config F, Seed 2026, Jitter ±0.5 ms, 6-ball over -> Replay Delivery #6 (Yorker).
// In V21: Simulation showed Yorker (~128.26 km/h, -2.58°, 18.72 m, off+middle) while
// Engineering erroneously showed live Good Length (~125.20 km/h, -6.07°, 13.77 m, middle).
import { simulateDelivery } from '../../src/physics/simulator';
import { createRecordedDelivery } from '../../src/experiments/recordedDelivery';
import { NOMINAL_FAULTS, type DeliveryPresetId, type RecordedDelivery } from '../../src/types/domain';

export const V21_BALL6_SEED = 2026;
export const V21_BALL6_JITTER_MS = 0.5;
export const V21_OVER_PRESETS: DeliveryPresetId[] = [
  'good_length',
  'full_length',
  'outswing',
  'good_length',
  'short_pitched',
  'yorker',
];

export function reproduceV21SixBallOver(): {
  liveGoodLength: RecordedDelivery;
  recordedDeliveries: RecordedDelivery[];
  ball6Yorker: RecordedDelivery;
} {
  // Exact LCG used by OverRunnerDrawer
  let s = V21_BALL6_SEED >>> 0;
  const rand = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return (2 * s) / 4294967296 - 1;
  };

  const liveRes = simulateDelivery('F', {}, {
    controllerId: 'local_predictive',
    presetId: 'good_length',
    pitchCondition: 'balanced',
    faultModel: NOMINAL_FAULTS,
    dt: 0.0001,
  });
  const liveGoodLength = createRecordedDelivery({
    overId: null,
    ballNumber: 1,
    presetId: 'good_length',
    configKey: 'F',
    controllerId: 'local_predictive',
    pitchCondition: 'balanced',
    faultModel: NOMINAL_FAULTS,
    effectiveParams: liveRes.p,
    sampledInputs: { jitterMs: 0, aimYawDeg: 0, seedUsed: 0, drawIndex: 0 },
    dt: 0.0001,
    result: liveRes,
  });

  const overId = 'OVR-V21-REPRO-2026';
  const recordedDeliveries = V21_OVER_PRESETS.map((presetId, idx) => {
    const jitter = V21_BALL6_JITTER_MS * rand();
    const aimYawDeg = rand() * 0.25;
    const res = simulateDelivery(
      'F',
      { jitter, aimYawDeg },
      { controllerId: 'local_predictive', presetId, pitchCondition: 'balanced', faultModel: NOMINAL_FAULTS, dt: 0.0001 }
    );
    return createRecordedDelivery({
      overId,
      ballNumber: idx + 1,
      presetId,
      configKey: 'F',
      controllerId: 'local_predictive',
      pitchCondition: 'balanced',
      faultModel: NOMINAL_FAULTS,
      effectiveParams: res.p,
      sampledInputs: { jitterMs: jitter, aimYawDeg, seedUsed: V21_BALL6_SEED, drawIndex: idx },
      seed: V21_BALL6_SEED,
      dt: 0.0001,
      isReplaySource: true,
      result: res,
    });
  });

  return {
    liveGoodLength,
    recordedDeliveries,
    ball6Yorker: recordedDeliveries[5],
  };
}
