import {describe,it,expect} from 'vitest';
import {runForwardDynamics} from '../src/dynamics/forwardDynamics';
import {runMonteCarloBatch} from '../src/experiments/monteCarloCore';
import {simulateDelivery} from '../src/physics/simulator';
import {DEFAULT_UNCERTAINTY,NOMINAL_FAULTS} from '../src/types/domain';
describe('V23 full-stroke acceptance',()=>{
 it('thin mode produces identical actuator statistics and release as full recording including braking',()=>{
  for(const controllerId of ['local_pd','local_predictive','local_adaptive'] as const){
   const opts={controllerId,dt:.0001};
   const full=runForwardDynamics('F',{},opts);
   const thin=runForwardDynamics('F',{},{...opts,thin:true});
   expect(thin.stats).toEqual(full.stats);
   expect(thin.out).toEqual(full.out);
   expect(thin.records).toHaveLength(0);
  }
 });
 it('zero uncertainty Monte Carlo gates equal deterministic delivery gates',()=>{
  for(const overrides of [{goal:125},{goal:125,ma:2.79}]){
   const r=simulateDelivery('F',overrides,{controllerId:'local_predictive'});
   const mc=runMonteCarloBatch({runId:1,experimentId:'regression',inputFingerprint:'regression',configKey:'F',controllerId:'local_predictive',faultModel:NOMINAL_FAULTS,count:3,seed:23,targetX:16,targetY:0,targetRadiusM:1,uncertainty:DEFAULT_UNCERTAINTY,zeroUncertainty:true,overrides});
   expect(mc.combined.count).toBe(r.acceptance.overallCombinedAcceptance?3:0);
   expect(mc.motor.count).toBe(r.acceptance.motorFeasible?3:0);
   expect(mc.thermal.count).toBe(r.acceptance.thermalFeasible?3:0);
   expect(mc.fullCycle.count).toBe(r.acceptance.fullCycleFeasible?3:0);
   expect(mc.combined.count).toBeLessThanOrEqual(mc.passed);
  }
 });
 it('same seed reproduces combined counts and all trials count in denominator',()=>{
  const req={runId:2,experimentId:'seed',inputFingerprint:'seed',configKey:'F' as const,controllerId:'local_predictive' as const,faultModel:{...NOMINAL_FAULTS,sharedTimingDelay:true},count:40,seed:23,targetX:16,targetY:0,targetRadiusM:1,uncertainty:DEFAULT_UNCERTAINTY,overrides:{goal:125}};
  const a=runMonteCarloBatch(req),b=runMonteCarloBatch(req);
  expect(a.combined).toEqual(b.combined);
  expect(a.combined.pct).toBeCloseTo(a.combined.count/40*100);
  expect(a.completed).toBe(40);
 });
});
