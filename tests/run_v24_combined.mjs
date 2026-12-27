import fs from 'node:fs';
import {runMonteCarloBatch as run} from '../src/experiments/monteCarloCore.ts';
import {DEFAULT_UNCERTAINTY,NOMINAL_FAULTS,SOFTWARE_VERSION} from '../src/types/domain.ts';
const rows=[];
const name='Combined adverse (independent draws)';
for(const controllerId of ['phase_locked','local_predictive']){
 const count=Number(process.argv[2]??1000),seed=24077;
 const faultModel={...NOMINAL_FAULTS,sharedTimingDelay:true,unpredictableSeparationShift:true,gripWear:true,motorThermalDerate:true,extraSensorLagMs:1};
 const r=run({runId:24,experimentId:name+controllerId,inputFingerprint:name+controllerId,count,configKey:'F',controllerId,faultModel,uncertainty:DEFAULT_UNCERTAINTY,seed,overrides:{goal:125},presetId:'v17_nominal',targetX:17.6,targetY:0,targetRadiusM:1});
 const row={name,configKey:'F',controllerId,seed,n:r.completed,faultModel,releasePct:r.passPct,combined:r.combined,delivery:r.deliveryAcceptance,motor:r.motor,thermal:r.thermal,fullCycle:r.fullCycle,meanSpeedKmh:r.meanSpeedKmh,flightEvaluated:r.flightEvaluated,landingPct:r.targetHitPct,wicketPct:r.wicketHitPct};
 rows.push(row);
 fs.writeFileSync('reports/v24_combined_'+count+'.json',JSON.stringify({softwareVersion:SOFTWARE_VERSION,goalKmh:125,uncertainty:DEFAULT_UNCERTAINTY,rows},null,2));
 console.log(name,controllerId,'n='+count,'mech='+r.combined.pct.toFixed(2),'delivery='+r.deliveryAcceptance.pct.toFixed(2),'mean='+r.meanSpeedKmh.toFixed(2));
}
