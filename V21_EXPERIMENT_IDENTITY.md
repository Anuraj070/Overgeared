# BowlingLab V21 — SHA-256 Structural & Experiment Identity

- Pure synchronous FIPS 180-4 SHA-256 (`src/validation/structuralIdentity.ts`) matches `node:crypto` byte-for-byte.
- `loadHistorySha256` hashes the actual normalized 21-column CSV load history + schema envelope.
- `structuralAnalysisSha256` binds `loadHistorySha256`, OpenCASCADE `stepGeometrySha256` (`93da2207aa22db621705cafde878eb7ffc2a8d73fab49997df3798daf597cd39`), materials, BCs, contacts, config, controller, fault metadata, and `analysisType`.
- **Live Bug 1 Proof (Engineering → Params/ANSYS):**
  - Nominal (`0.00 ms`): `Load SHA-256 = adaae6d836e139c84842816c7a8ad24219c1aedbffa369087013e8d45cf7644e`, `Analysis SHA-256 = 119c7992110b7cac184936a00471d996ba0d8de19107b79e45fdd2b592b11508`.
  - `+2.00 ms` timing disturbance: `Load SHA-256 = 355ae5dee52d3842641a374dbd0800125f1f37b5fc1b3f76484c2e51806549ca`, `Analysis SHA-256 = 2e7e2a45e9819a26a06b318f2a0f873bd8bc3c6f1a58159f7253dc2ecd00c1e3`.
- `ansysValidator.ts` rejects missing/short/mismatched SHA-256 records.
