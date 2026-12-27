// BowlingLab V21 — Deterministic Content-Addressed SHA-256 Structural Identity
// Fixes V20 Bug 1 permanently:
//   - Computes genuine FIPS 180-4 SHA-256 synchronously in Browser, Worker & Node (zero external deps).
//   - loadHistorySha256 hashes the ACTUAL normalized 21-column exported mechanical load CSV + schema metadata.
//   - structuralAnalysisSha256 binds loadHistorySha256 + STEP geometry SHA-256 + materials + BCs + contacts + analysisType.

import {
  AnsysAnalysisType,
  CAD_REVISION,
  ConfigKey,
  ControllerId,
  FaultModel,
  LOAD_SCHEMA_VERSION,
  SimulationResult,
  SOLVER_VERSION,
  StructuralAnalysisIdentity,
} from '../types/domain';
import { generateAnsysLoadsCsv } from '../structural/structuralAudit';
import stepReport from '../../cad/V26_geometry_verification.json';

// Pure synchronous FIPS 180-4 SHA-256 over UTF-8 string -> lowercase 64-char hex
const K256 = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rrot(x: number, n: number): number {
  return (x >>> n) | (x << (32 - n));
}

export function sha256Hex(message: string): string {
  const bytes = new TextEncoder().encode(message);
  const bitLen = bytes.length * 8;
  const padLen = ((56 - ((bytes.length + 1) % 64)) + 64) % 64;
  const totalLen = bytes.length + 1 + padLen + 8;
  const padded = new Uint8Array(totalLen);
  padded.set(bytes, 0);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  const hi = Math.floor(bitLen / 0x100000000);
  const lo = bitLen >>> 0;
  view.setUint32(totalLen - 8, hi, false);
  view.setUint32(totalLen - 4, lo, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  for (let offset = 0; offset < totalLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rrot(w[i - 15], 7) ^ rrot(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rrot(w[i - 2], 17) ^ rrot(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let i = 0; i < 64; i++) {
      const S1 = rrot(e, 6) ^ rrot(e, 11) ^ rrot(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K256[i] + w[i]) >>> 0;
      const S0 = rrot(a, 2) ^ rrot(a, 13) ^ rrot(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g; g = f; f = e;
      e = (d + temp1) >>> 0;
      d = c; c = b; b = a;
      a = (temp1 + temp2) >>> 0;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((x) => x.toString(16).padStart(8, '0'))
    .join('');
}

export function formatFaultSummary(faults: FaultModel): string {
  const parts: string[] = [];
  if (faults.sharedTimingDelay) parts.push('sharedTimingDelay');
  if (faults.unpredictableSeparationShift) parts.push('unpredictableSeparationShift');
  if (faults.gripWear) parts.push('gripWear');
  if (faults.motorThermalDerate) parts.push('motorThermalDerate');
  if (faults.extraSensorLagMs > 0) parts.push(`extraLag=${faults.extraSensorLagMs.toFixed(3)}ms`);
  if (Math.abs(faults.encoderNoiseMult - 1.0) > 1e-6) parts.push(`noiseMult=${faults.encoderNoiseMult.toFixed(3)}`);
  return parts.length ? parts.join('+') : 'nominal';
}

export function normalizeLoadCsvForHash(csv: string): string {
  // Normalize CRLF -> LF, strip trailing blank lines, convert -0.000000 -> 0.000000 for strict reproducibility
  return csv
    .replace(/\r\n/g, '\n')
    .trimEnd()
    .split('\n')
    .map((line) => line.replace(/-0\.000000(?=,|$)/g, '0.000000'))
    .join('\n');
}

export function computeLoadHistorySha256(res: SimulationResult): string {
  const normalizedCsv = normalizeLoadCsvForHash(generateAnsysLoadsCsv(res));
  const envelope = [
    `schema=${LOAD_SCHEMA_VERSION}`,
    `coordinateSystem=right_handed_Z_up`,
    `units=SI(s,rad,rad_s,rad_s2,Nm,N)`,
    `dt=${res.dt.toFixed(8)}`,
    `config=${res.configKey}`,
    `rows=${res.records.length}`,
    `releaseReason=${res.reason}`,
    `releaseTime=${res.out ? res.out.time.toFixed(8) : 'none'}`,
    `---CSV---`,
    normalizedCsv,
  ].join('\n');
  return sha256Hex(envelope);
}

export interface StructuralIdentityOptions {
  stepGeometrySha256?: string;
  materialAssignment?: string;
  boundaryConditionRevision?: string;
  contactDefinitionRevision?: string;
  analysisType?: AnsysAnalysisType;
}

export const DEFAULT_STEP_GEOMETRY_SHA256: string =
  (stepReport as { stepGeometrySha256?: string }).stepGeometrySha256 ?? 'UNSPECIFIED_STEP_PENDING_SYNC';

export function computeStructuralAnalysisIdentity(
  res: SimulationResult,
  opts: StructuralIdentityOptions = {}
): StructuralAnalysisIdentity {
  const loadHistorySha256 = computeLoadHistorySha256(res);
  const cadRevision = CAD_REVISION;
  const stepGeometrySha256 = opts.stepGeometrySha256 ?? DEFAULT_STEP_GEOMETRY_SHA256;
  const materialAssignment = opts.materialAssignment ?? (res.configKey === 'A' ? 'Al 6061-T6 / Steel 1045' : 'Al 6061-T6 / AISI 4140');
  const boundaryConditionRevision = opts.boundaryConditionRevision ?? 'bc-v21-r1';
  const contactDefinitionRevision = opts.contactDefinitionRevision ?? 'cnt-v21-r1';
  const analysisType: AnsysAnalysisType = opts.analysisType ?? 'transient_structural';
  const faultSummary = formatFaultSummary(res.faultModel);

  const canonical = JSON.stringify({
    analysisType,
    boundaryConditionRevision,
    cadRevision,
    configKey: res.configKey as ConfigKey,
    contactDefinitionRevision,
    controllerId: res.controllerId as ControllerId,
    coordinateSystem: 'right_handed_Z_up',
    faultSummary,
    loadHistorySha256,
    loadSchemaVersion: LOAD_SCHEMA_VERSION,
    materialAssignment,
    solverVersion: SOLVER_VERSION,
    stepGeometrySha256,
    units: 'SI (MPa, mm, Hz, N)',
  });

  const structuralAnalysisSha256 = sha256Hex(canonical);
  return {
    loadHistorySha256,
    structuralAnalysisSha256,
    stepGeometrySha256,
    cadRevision,
    loadSchemaVersion: LOAD_SCHEMA_VERSION,
    materialAssignment,
    boundaryConditionRevision,
    contactDefinitionRevision,
    coordinateSystem: 'right_handed_Z_up',
    units: 'SI (MPa, mm, Hz, N)',
    configKey: res.configKey,
    analysisType,
    solverVersion: SOLVER_VERSION,
    controllerId: res.controllerId,
    faultSummary,
  };
}
