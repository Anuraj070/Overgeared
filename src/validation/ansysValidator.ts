// BowlingLab V20 — Strict Analysis-Specific ANSYS Results Validator
// Fixes Critical Defect 4 permanently:
//   - Requires full metadata: configKey, cadRevision, loadHistoryFingerprint, solverVersion,
//     analysisType, loadCase, unitSystem, materialAssignment, boundaryConditionRevision,
//     meshElements, meshConverged.
//   - Enforces analysis-specific required numerical results (static, transient, modal, fatigue).
//   - Rejects missing fields, NaN, Infinity, negative/physically impossible values, wrong units,
//     wrong CAD revision, wrong config, or mismatched load history fingerprint.

import {
  AnsysAnalysisType,
  AnsysImportedResults,
  CAD_REVISION,
  ConfigKey,
} from '../types/domain';

const VALID_TYPES = new Set<AnsysAnalysisType>([
  'static_structural',
  'transient_structural',
  'modal',
  'fatigue',
]);

const ACCEPTED_UNITS = new Set<string>([
  'SI (MPa, mm, Hz, N)',
  'SI (MPa, mm, Hz)',
]);

function isFinitePositive(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0;
}

function isFiniteNonNeg(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0;
}

export interface AnsysValidationContext {
  activeConfig: ConfigKey;
  expectedLoadFingerprint?: string;
  expectedLoadHistorySha256?: string;
  expectedStructuralAnalysisSha256?: string;
  expectedCadRevision?: string;
}

export function validateAnsysJsonStrict(
  rawInput: unknown,
  fileName: string,
  ctx: AnsysValidationContext
): AnsysImportedResults {
  const errors: string[] = [];
  const raw = rawInput && typeof rawInput === 'object' && !Array.isArray(rawInput)
    ? (rawInput as Record<string, unknown>)
    : null;

  if (!raw) {
    return {
      fileName,
      importedAt: new Date().toISOString(),
      solverVersion: 'UNKNOWN',
      analysisType: 'static_structural',
      loadCase: 'UNKNOWN',
      status: 'REJECTED',
      compatible: false,
      compatibilityNote: 'JSON root must be an object.',
      validationErrors: ['Invalid JSON structure: expected object.'],
    };
  }

  const reqString = (key: string): string => {
    const val = raw[key];
    if (typeof val !== 'string' || val.trim().length === 0) {
      errors.push(`Missing required string field: "${key}".`);
      return '';
    }
    return val.trim();
  };

  const solverVersion = reqString('solverVersion');
  const loadCase = reqString('loadCase');
  const rawType = reqString('analysisType') as AnsysAnalysisType;
  const configStr = reqString('configKey').toUpperCase() as ConfigKey;
  const cadRevision = reqString('cadRevision');
  const loadHistoryFingerprint = reqString('loadHistoryFingerprint');
  const unitSystem = reqString('unitSystem');
  const materialAssignment = reqString('materialAssignment');
  const boundaryConditionRevision = reqString('boundaryConditionRevision');

  const analysisType: AnsysAnalysisType = VALID_TYPES.has(rawType) ? rawType : 'static_structural';
  if (!VALID_TYPES.has(rawType)) {
    errors.push(`Unsupported analysisType "${rawType}". Must be one of: static_structural, transient_structural, modal, fatigue.`);
  }

  if (ctx.activeConfig === 'C') {
    errors.push('Config C is a published literature reference; FEA import is not permitted for Config C.');
  } else if (configStr && configStr !== ctx.activeConfig) {
    errors.push(`Configuration mismatch: file is for Config ${configStr}, active is Config ${ctx.activeConfig}.`);
  }

  const expectedCad = ctx.expectedCadRevision ?? CAD_REVISION;
  if (cadRevision && cadRevision !== expectedCad) {
    errors.push(`CAD revision mismatch: file="${cadRevision}", expected="${expectedCad}".`);
  }

  if (ctx.expectedLoadFingerprint && loadHistoryFingerprint && loadHistoryFingerprint !== ctx.expectedLoadFingerprint) {
    errors.push(`Load history fingerprint mismatch: file="${loadHistoryFingerprint}", expected="${ctx.expectedLoadFingerprint}".`);
  }

  const rawLoadSha = typeof raw.loadHistorySha256 === 'string' ? raw.loadHistorySha256.trim() : '';
  if (ctx.expectedLoadHistorySha256) {
    if (!rawLoadSha || rawLoadSha.length !== 64) {
      errors.push('Missing or invalid 64-char SHA-256 "loadHistorySha256".');
    } else if (rawLoadSha !== ctx.expectedLoadHistorySha256) {
      errors.push(`SHA-256 load-history mismatch: file="${rawLoadSha.slice(0, 16)}…", expected="${ctx.expectedLoadHistorySha256.slice(0, 16)}…".`);
    }
  }

  const rawStructSha = typeof raw.structuralAnalysisSha256 === 'string' ? raw.structuralAnalysisSha256.trim() : '';
  if (ctx.expectedStructuralAnalysisSha256) {
    if (!rawStructSha || rawStructSha.length !== 64) {
      errors.push('Missing or invalid 64-char SHA-256 "structuralAnalysisSha256".');
    } else if (rawStructSha !== ctx.expectedStructuralAnalysisSha256) {
      errors.push(`SHA-256 structural analysis mismatch: file="${rawStructSha.slice(0, 16)}…", expected="${ctx.expectedStructuralAnalysisSha256.slice(0, 16)}…".`);
    }
  }

  if (unitSystem && !ACCEPTED_UNITS.has(unitSystem)) {
    errors.push(`Unsupported unitSystem "${unitSystem}". Required: "SI (MPa, mm, Hz, N)".`);
  }

  const meshElements = raw.meshElements;
  if (typeof meshElements !== 'number' || !Number.isInteger(meshElements) || meshElements < 100) {
    errors.push('Missing or invalid meshElements (integer >= 100 required).');
  }

  const meshConverged = raw.meshConverged;
  if (typeof meshConverged !== 'boolean') {
    errors.push('Missing required boolean field: "meshConverged".');
  }

  // Analysis-specific strict numerical requirements
  let maxVonMisesMPa: number | undefined;
  let maxPrincipalStressMPa: number | undefined;
  let maxEquivalentStrain: number | undefined;
  let maxTotalDeformationMm: number | undefined;
  let minFactorOfSafety: number | undefined;
  let naturalFrequenciesHz: number[] | undefined;
  let maxContactPressureMPa: number | undefined;
  let fatigueLifeCycles: number | undefined;
  let minFatigueFoS: number | undefined;

  if (analysisType === 'static_structural' || analysisType === 'transient_structural') {
    if (!isFinitePositive(raw.maxVonMisesMPa)) errors.push('static/transient requires finite positive maxVonMisesMPa.');
    else maxVonMisesMPa = raw.maxVonMisesMPa;

    if (!isFiniteNonNeg(raw.maxTotalDeformationMm)) errors.push('static/transient requires finite non-negative maxTotalDeformationMm.');
    else maxTotalDeformationMm = raw.maxTotalDeformationMm;

    if (!isFinitePositive(raw.minFactorOfSafety)) errors.push('static/transient requires finite positive minFactorOfSafety.');
    else minFactorOfSafety = raw.minFactorOfSafety;

    if (raw.maxPrincipalStressMPa !== undefined) {
      if (typeof raw.maxPrincipalStressMPa !== 'number' || !Number.isFinite(raw.maxPrincipalStressMPa)) {
        errors.push('maxPrincipalStressMPa must be finite.');
      } else maxPrincipalStressMPa = raw.maxPrincipalStressMPa;
    }
    if (raw.maxEquivalentStrain !== undefined) {
      if (!isFiniteNonNeg(raw.maxEquivalentStrain) || raw.maxEquivalentStrain > 0.5) {
        errors.push('maxEquivalentStrain must be finite in [0, 0.5].');
      } else maxEquivalentStrain = raw.maxEquivalentStrain;
    }
    if (raw.maxContactPressureMPa !== undefined) {
      if (!isFiniteNonNeg(raw.maxContactPressureMPa)) errors.push('maxContactPressureMPa must be finite non-negative.');
      else maxContactPressureMPa = raw.maxContactPressureMPa;
    }
  } else if (analysisType === 'modal') {
    if (!Array.isArray(raw.naturalFrequenciesHz) || raw.naturalFrequenciesHz.length < 3) {
      errors.push('modal analysis requires naturalFrequenciesHz array with >= 3 positive modes.');
    } else {
      const modes = raw.naturalFrequenciesHz;
      const valid = modes.every((f) => isFinitePositive(f));
      if (!valid) {
        errors.push('All naturalFrequenciesHz entries must be finite positive numbers.');
      } else {
        for (let i = 1; i < modes.length; i++) {
          if (modes[i] < modes[i - 1]) {
            errors.push('naturalFrequenciesHz must be sorted in ascending order.');
            break;
          }
        }
        naturalFrequenciesHz = [...modes];
      }
    }
  } else if (analysisType === 'fatigue') {
    if (!isFinitePositive(raw.fatigueLifeCycles)) errors.push('fatigue requires finite positive fatigueLifeCycles.');
    else fatigueLifeCycles = raw.fatigueLifeCycles;

    if (!isFinitePositive(raw.minFatigueFoS)) errors.push('fatigue requires finite positive minFatigueFoS.');
    else minFatigueFoS = raw.minFatigueFoS;
  }

  // Physical plausibility checks
  if (maxVonMisesMPa !== undefined && maxVonMisesMPa > 5000) {
    errors.push(`Unphysical maxVonMisesMPa=${maxVonMisesMPa} MPa (> 5000 MPa ceiling).`);
  }
  if (maxTotalDeformationMm !== undefined && maxTotalDeformationMm > 500) {
    errors.push(`Unphysical maxTotalDeformationMm=${maxTotalDeformationMm} mm (> 500 mm ceiling).`);
  }

  const compatible = errors.length === 0;
  const status = !compatible
    ? 'REJECTED'
    : meshConverged === false
      ? 'UNCONVERGED_INSPECTION'
      : 'VERIFIED_IMPORTED';

  const compatibilityNote =
    status === 'VERIFIED_IMPORTED'
      ? `Validated ${analysisType} import for Config ${ctx.activeConfig} (${cadRevision}, ${meshElements} elements, converged).`
      : status === 'UNCONVERGED_INSPECTION'
        ? `Schema valid, but meshConverged=false — held as unconverged inspection record only.`
        : `Rejected (${errors.length} issue${errors.length === 1 ? '' : 's'}): ${errors[0]}`;

  return {
    fileName,
    importedAt: new Date().toISOString(),
    solverVersion: solverVersion || 'UNKNOWN',
    analysisType,
    loadCase: loadCase || 'UNKNOWN',
    configKey: configStr || undefined,
    cadRevision: cadRevision || undefined,
    loadHistoryFingerprint: loadHistoryFingerprint || undefined,
    loadHistorySha256: rawLoadSha || undefined,
    structuralAnalysisSha256: rawStructSha || undefined,
    unitSystem: unitSystem || undefined,
    materialAssignment: materialAssignment || undefined,
    boundaryConditionRevision: boundaryConditionRevision || undefined,
    meshElements: typeof meshElements === 'number' ? meshElements : undefined,
    meshConverged: typeof meshConverged === 'boolean' ? meshConverged : undefined,
    status,
    compatible: status === 'VERIFIED_IMPORTED',
    compatibilityNote,
    validationErrors: errors,
    maxVonMisesMPa,
    maxPrincipalStressMPa,
    maxEquivalentStrain,
    maxTotalDeformationMm,
    minFactorOfSafety,
    naturalFrequenciesHz,
    maxContactPressureMPa,
    fatigueLifeCycles,
    minFatigueFoS,
    notes: typeof raw.notes === 'string' ? raw.notes : undefined,
  };
}
