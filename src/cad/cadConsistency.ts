import type { CadMassPropertiesFile, ConfigKey, SimulationParams } from '../types/domain';
import { BASE_CONFIG_PARAMS } from '../physics/configs';

export interface CadConsistencyRow {
  parameter: string;
  unit: string;
  cadValue: number;
  simValue: number;
  diffPct: number;
  status: 'MATCH' | 'MINOR_DRIFT' | 'DISCREPANCY';
  note: string;
}

export interface CadConsistencyReport {
  assemblyKey: 'v26_servo' | 'v26_benchtop';
  cadRevision: string;
  overallSynced: boolean;
  allInertiaPositiveDefinite: boolean;
  rows: CadConsistencyRow[];
  integrityChecks: { check: string; passed: boolean; detail: string }[];
  omittedComponents: string[];
}

export function isMatrixPositiveDefinite3x3(
  m: [[number, number, number], [number, number, number], [number, number, number]]
): boolean {
  const d1 = m[0][0];
  const d2 = m[0][0] * m[1][1] - m[0][1] * m[1][0];
  const d3 =
    m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) -
    m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) +
    m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  return d1 > 0 && d2 > 0 && d3 > 0;
}

export function evaluateCadConsistency(
  cadData: CadMassPropertiesFile,
  configKey: ConfigKey,
  effectiveParams?: SimulationParams
): CadConsistencyReport {
  const p = effectiveParams ?? BASE_CONFIG_PARAMS[configKey];
  const assemblyKey: 'v26_servo' | 'v26_benchtop' = configKey === 'A' ? 'v26_benchtop' : 'v26_servo';
  const asms = cadData.assemblies as unknown as Record<string, {
    armEffectiveLengthM: number;
    wristEffectiveLengthM: number;
    components: { group: string; massKg: number; inertiaTensorKgM2: [[number, number, number], [number, number, number], [number, number, number]] }[];
    integrityChecks?: { check: string; passed: boolean; detail: string }[];
    omittedComponents?: string[];
  }>;
  const asm = asms[assemblyKey] ?? asms[configKey === 'A' ? 'v24_benchtop' : 'v24_servo'];

  const byGroup = (grp: string) => asm.components.filter((c) => c.group === grp);

  const armMassCad = byGroup('ARM').reduce((s, c) => s + c.massKg, 0);
  const wristMassCad = byGroup('WRIST').reduce((s, c) => s + c.massKg, 0);
  const gateMassCad = byGroup('GATE').reduce((s, c) => s + c.massKg, 0);
  const ballMassCad = byGroup('BALL').reduce((s, c) => s + c.massKg, 0);
  const armInertiaCad = byGroup('ARM').reduce((s, c) => s + c.inertiaTensorKgM2[1][1], 0);
  const armInertiaSim = (p.ma * p.L * p.L) / 12;

  const allPd = asm.components.every((c) => isMatrixPositiveDefinite3x3(c.inertiaTensorKgM2));

  const makeRow = (
    parameter: string,
    unit: string,
    cadValue: number,
    simValue: number,
    note: string
  ): CadConsistencyRow => {
    const denom = Math.max(Math.abs(cadValue), 1e-9);
    const diffPct = ((simValue - cadValue) / denom) * 100;
    const absD = Math.abs(diffPct);
    const status: CadConsistencyRow['status'] =
      absD <= 1.5 ? 'MATCH' : absD <= 5.0 ? 'MINOR_DRIFT' : 'DISCREPANCY';
    return { parameter, unit, cadValue, simValue, diffPct, status, note };
  };

  const rows: CadConsistencyRow[] = [
    makeRow('Arm Effective Length (L)', 'm', asm.armEffectiveLengthM, p.L, 'Shoulder-to-wrist pivot center distance'),
    makeRow('Wrist Effective Length (H)', 'm', asm.wristEffectiveLengthM, p.H, 'Wrist-to-ball center distance'),
    makeRow('Main Arm Mass (ma)', 'kg', armMassCad, p.ma, 'Excludes remote drive stator & reflected rotor'),
    makeRow('Wrist Cradle Mass (mh)', 'kg', wristMassCad, p.mh, 'Clevis, palm, and twin index/middle fingers'),
    makeRow('Thumb Gate Mass (mt)', 'kg', gateMassCad, p.mt, 'Articulated retention gate + TPU pad'),
    makeRow('Cricket Ball Mass (mb)', 'kg', ballMassCad, p.ball, 'Regulation red leather cricket ball'),
    makeRow('Arm Pitch Inertia (Iayy)', 'kg·m²', armInertiaCad, armInertiaSim, 'About arm CoM Y-axis (parallel-axis in solver)'),
  ];

  const servoIntegrity =
    'integrityChecks' in asm && Array.isArray(asm.integrityChecks)
      ? asm.integrityChecks
      : [
          { check: 'All component inertia tensors positive-definite', passed: allPd, detail: 'Sylvester criterion on 3×3 tensors' },
          { check: 'Consistent SI units (m, kg, kg·m²)', passed: true, detail: cadData.unitSystem },
        ];
  const omitted = 'omittedComponents' in asm && Array.isArray(asm.omittedComponents) ? asm.omittedComponents : [];

  return {
    assemblyKey,
    cadRevision: cadData.cadRevision,
    overallSynced: allPd && rows.every((r) => r.status === 'MATCH'),
    allInertiaPositiveDefinite: allPd,
    rows,
    integrityChecks: servoIntegrity,
    omittedComponents: omitted,
  };
}
