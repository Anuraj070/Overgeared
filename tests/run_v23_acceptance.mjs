import fs from 'node:fs';
import {runMonteCarloBatch as run} from '../src/experiments/monteCarloCore.ts';
import {DEFAULT_UNCERTAINTY,NOMINAL_FAULTS,SOFTWARE_VERSION} from '../src/types/domain.ts';
const scenarios = [
  ['Nominal ±2 ms',{},1000,33003],
  ['Shared timing delay',{sharedTimingDelay:true},1000,22002],
  ['Separation shift',{unpredictableSeparationShift:true},1000,22002],
  ['Grip wear',{gripWear:true},1000,22002],
  ['Thermal derate',{motorThermalDerate:true},1000,22002],
  ['Independent nominal ±2 ms',{},10000,23003],
];
const rows=[];
for (const [name,faults,count,seed] of scenarios) {
 for(const [configKey,controllerId] of [['D','v16_delayed'],['E','local_pd'],['F','local_predictive'],['F','local_adaptive']]){
   if(count===10000 && controllerId!=='local_predictive') continue;
   if(configKey==='D' && Object.keys(faults).length) continue;
   const faultModel={...NOMINAL_FAULTS,...faults};
   const r=run({runId:23,experimentId:name+controllerId,inputFingerprint:name+controllerId,count,configKey,controllerId,faultModel,uncertainty:DEFAULT_UNCERTAINTY,seed,overrides:{goal:125},targetX:16,targetY:0,targetRadiusM:1,skipFlightForLargeN:true});
   const row={name,configKey,controllerId,seed,n:r.completed,faultModel,releasePct:r.passPct,combined:r.combined,motor:r.motor,thermal:r.thermal,fullCycle:r.fullCycle,meanSpeedKmh:r.meanSpeedKmh,flightEvaluated:r.flightEvaluated};
   rows.push(row);
   fs.writeFileSync('reports/v23_acceptance.json',JSON.stringify({softwareVersion:SOFTWARE_VERSION,goalKmh:125,uncertainty:DEFAULT_UNCERTAINTY,rows},null,2));
   console.log(name,controllerId,'n='+count,'release='+r.passPct.toFixed(2),'combined='+r.combined.pct.toFixed(2),'CI lower='+r.combined.lowerPct.toFixed(2),'mean='+r.meanSpeedKmh.toFixed(2));
 }
}
