import {describe,it,expect} from 'vitest';
import {simulateDelivery} from '../src/physics/simulator';
import {runMonteCarloBatch} from '../src/experiments/monteCarloCore';
import {plannedLandingX} from '../src/physics/configs';
import {NOMINAL_FAULTS,DEFAULT_UNCERTAINTY} from '../src/types/domain';
const req={runId:24,experimentId:'test',inputFingerprint:'test',configKey:'F' as const,controllerId:'phase_locked' as const,count:30,seed:24021,targetX:17.6,targetY:0,targetRadiusM:1,uncertainty:DEFAULT_UNCERTAINTY,overrides:{goal:125},faultModel:NOMINAL_FAULTS};
describe('V24 independent phase-trigger and delivery gates',()=>{
 it('prearmed phase trigger does not depend on shared clock offset',()=>{
   const a=simulateDelivery('F',{jitter:-2},{controllerId:'phase_locked',faultModel:{sharedTimingDelay:true}});
   const b=simulateDelivery('F',{jitter:2},{controllerId:'phase_locked',faultModel:{sharedTimingDelay:true}});
   expect(a.out).toEqual(b.out);
   expect(a.acceptance.overallCombinedAcceptance).toBe(true);
 });
 it('does not hide physical separation or thermal failures',()=>{
   const a=simulateDelivery('F',{jitter:2},{controllerId:'phase_locked',faultModel:{unpredictableSeparationShift:true}});
   const b=simulateDelivery('F',{jitter:2},{controllerId:'phase_locked',faultModel:{motorThermalDerate:true}});
   expect(a.acceptance.overallCombinedAcceptance).toBe(false);
   expect(b.acceptance.overallCombinedAcceptance).toBe(false);
 });
 it('combined physical shift does not erase upstream clock delay',()=>{
   const a=simulateDelivery('F',{jitter:-2,separationShiftMs:0},{controllerId:'local_predictive',faultModel:{sharedTimingDelay:true,unpredictableSeparationShift:true}});
   const b=simulateDelivery('F',{jitter:2,separationShiftMs:0},{controllerId:'local_predictive',faultModel:{sharedTimingDelay:true,unpredictableSeparationShift:true}});
   expect(a.out?.angle).not.toEqual(b.out?.angle);
 });
 it('landing and mechanical acceptance separate and denominator is all trials',()=>{
   const a=runMonteCarloBatch({...req,targetX:8});
   expect(a.combined.count).toBeGreaterThan(0);
   expect(a.deliveryAcceptance!.count).toBe(0);
   expect(a.targetHitPct).toBe(0);
   expect(a.completed).toBe(req.count);
 });
 it('predeclared target matches preset rather than observed result',()=>{
   expect(plannedLandingX('good_length')).toBe(13.8);
   expect(plannedLandingX('yorker')).toBe(18.7);
   expect(plannedLandingX('v17_nominal')).toBe(17.6);
   const result=simulateDelivery('F',{}, {presetId:'good_length'});
   expect(result.acceptance.landingAccurate).toBe(Math.hypot(result.bouncePoint!.x-13.8,result.bouncePoint!.y)<=1);
 });
 it('identical seed reproduces joint delivery counts',()=>{
   const a=runMonteCarloBatch(req);const b=runMonteCarloBatch(req);
   expect(a.deliveryAcceptance).toEqual(b.deliveryAcceptance);
   expect(a.combined).toEqual(b.combined);
   expect(a.deliveryAcceptance!.count).toBeLessThanOrEqual(a.combined.count);
 });
});
