import {describe,it,expect} from 'vitest';
import {beltPoint,beltLength,driveAngles} from '../src/rendering/transmissionMotion';
describe('V25 deterministic drivetrain visualization',()=>{
 it('closes the CAD belt loop and supports rewind',()=>{
   expect(beltPoint(0)).toEqual(beltPoint(beltLength));
   const a=beltPoint(-.041), b=beltPoint(beltLength-.041);
   for(let i=0;i<3;i++) expect(a[i]).toBeCloseTo(b[i],10);
 });
 it('tracks the same joint and ratio in both directions',()=>{
   const a=driveAngles(1.2,.2,6), b=driveAngles(-.8,.2,6);
   expect(a.shaft).toBeCloseTo(1); expect(a.motor).toBeCloseTo(6);
   expect(a.beltTravel).toBeCloseTo(.144); expect(b.motor).toBeCloseTo(-6);
   expect(b.beltTravel).toBeCloseTo(-.144);
 });
 it('is continuous and approximately arc length parameterized across both pulleys',()=>{
   const step=beltLength/2000;
   for(let i=0;i<2000;i++){
     const a=beltPoint(i*step),b=beltPoint((i+1)*step);
     expect(Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2])).toBeCloseTo(step,5);
   }
 });
});
