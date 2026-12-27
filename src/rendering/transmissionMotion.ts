// Visual kinematics only: no additional contact forces or motor energy are introduced.
export const pulleyRadii = { small: .024, large: .144, idler: .028, distance: .575 };
export function driveAngles(
  q: number,
  qStart: number,
  ratio: number,
  driveType: 'belt' | 'gear' = 'belt'
) {
  const dq = q - qStart;
  const motorSign = driveType === 'gear' ? -1 : 1;
  return {
    shaft: dq,
    motor: dq * ratio * motorSign,
    idler: -dq * (pulleyRadii.large / pulleyRadii.idler),
    beltTravel: dq * pulleyRadii.large,
  };
}
// External tangents and wrapped arcs of the nominal open belt, in CAD X/Z coordinates.
export function beltPoint(distance: number): [number, number, number] {
  const {small:r,large:R,distance:d}=pulleyRadii;
  const a=Math.asin((R-r)/d), c=Math.cos(a), s=Math.sin(a);
  const z0=.875,z1=1.45;
  const straight=Math.sqrt(d*d-(R-r)**2), bigArc=R*(Math.PI+2*a), smallArc=r*(Math.PI-2*a);
  const len=2*straight+bigArc+smallArc;
  let u=((distance%len)+len)%len;
  if(u<straight) { const f=u/straight; return [c*(r+(R-r)*f),-.195,z0-r*s+(d-(R-r)*s)*f]; }
  u-=straight;
  if(u<bigArc) { const theta=-a+u/R;return [R*Math.cos(theta),-.195,z1+R*Math.sin(theta)]; }
  u-=bigArc;
  if(u<straight){const f=u/straight;return [-c*(R-(R-r)*f),-.195,z1-R*s-(d-(R-r)*s)*f];}
  u-=straight;
  const theta=Math.PI+a+u/r;return [r*Math.cos(theta),-.195,z0+r*Math.sin(theta)];
}
export const beltLength=2*Math.sqrt(.575**2-.120**2)+.144*(Math.PI+2*Math.asin(.120/.575))+.024*(Math.PI-2*Math.asin(.120/.575));
