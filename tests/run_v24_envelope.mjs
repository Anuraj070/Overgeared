import fs from 'node:fs';
import {simulateDelivery as sim} from '../src/physics/simulator.ts';
const faultModel={motorThermalDerate:true};
const rows=[];
for(const goal of [95,105,110,115,120,125]) {
 const r=sim('F',{goal},{controllerId:'phase_locked',faultModel});
 rows.push({goal,actual:r.out?.speed??null,angle:r.out?.angle??null,mechanical:r.acceptance.overallCombinedAcceptance,peakTorqueNm:r.stats[0].peak,preReleaseClipSec:r.stats[0].preReleaseOver,fullCycleClipSec:r.stats[0].over});
}
const ratios=[];
for(const ratio of [4.5,5,5.5,6,6.5,7]){
 const r=sim('F',{goal:125,ratio},{controllerId:'phase_locked',faultModel});
 ratios.push({ratio,actual:r.out?.speed??null,mechanical:r.acceptance.overallCombinedAcceptance,peakTorqueNm:r.stats[0].peak});
}
fs.writeFileSync('reports/v24_thermal_envelope.json',JSON.stringify({scope:'Deterministic model only; no manufacturer thermal measurement; no geometry or rating changes',rows,ratios},null,2));
