import fs from 'node:fs';
import {runMonteCarloBatch as run} from '../src/experiments/monteCarloCore.ts';
import {DEFAULT_UNCERTAINTY,NOMINAL_FAULTS,SOFTWARE_VERSION} from '../src/types/domain.ts';
const quick=process.argv.includes('--quick');
const scenarios=[
 ['Nominal ±2 ms',{}],
 ['Shared timing delay',{sharedTimingDelay:true}],
 ['Additional 1 ms sensor latency',{extraSensorLagMs:1}],
 ['Unpredictable separation shift',{unpredictableSeparationShift:true}],
 ['Worn grip',{gripWear:true}],
 ['Thermal derate',{motorThermalDerate:true}],
 ['Prearmed, +0.25 ms sensor lag',{sharedTimingDelay:true,extraSensorLagMs:0.25}],
];
const rows=[];
const compact=process.argv.includes('--compact');
for (const [name,faults] of scenarios){
 for (const controllerId of ['local_predictive','phase_locked']){
 const count=quick?100:compact?1000: (controllerId==='phase_locked' && ['Nominal ±2 ms','Shared timing delay','Combined adverse'].includes(name) ? 10000 : 1000);
 const seed=quick?24001:24077;
 const faultModel={...NOMINAL_FAULTS,...faults};
 const r=run({runId:24,experimentId:name+controllerId,inputFingerprint:name+controllerId,count,configKey:'F',controllerId,faultModel,uncertainty:DEFAULT_UNCERTAINTY,seed,overrides:{goal:125},presetId:'v17_nominal',targetX:17.6,targetY:0,targetRadiusM:1});
 const row={name,configKey:'F',controllerId,seed,n:r.completed,faultModel,releasePct:r.passPct,combined:r.combined,delivery:r.deliveryAcceptance,motor:r.motor,thermal:r.thermal,fullCycle:r.fullCycle,meanSpeedKmh:r.meanSpeedKmh,flightEvaluated:r.flightEvaluated,landingPct:r.targetHitPct,wicketPct:r.wicketHitPct};
 rows.push(row);
 fs.writeFileSync('reports/v24_'+(quick?'pilot':compact?'paired':'robustness')+'.json',JSON.stringify({softwareVersion:SOFTWARE_VERSION,goalKmh:125,uncertainty:DEFAULT_UNCERTAINTY,rows},null,2));
 console.log(name,controllerId,'n='+count,'mech='+r.combined.pct.toFixed(2),'delivery='+r.deliveryAcceptance.pct.toFixed(2),'speed='+r.meanSpeedKmh.toFixed(2));
 }
}
