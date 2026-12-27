"""Independent static Euler-Bernoulli beam FE sanity check, equivalent end force.
Not ANSYS or a validation of complete assembly or transient contact."""
import json,math
from pathlib import Path
import numpy as np
root=Path(__file__).resolve().parents[1]
cad=json.loads((root/'cad/V23_geometry_verification.json').read_text())
summary=json.loads((root/'ansys/baseline_summary.json').read_text())
length=.710; ro=.020;ri=.018
E=69e9 # assumed typical Al6061 modulus; not measured
I=math.pi/4*(ro**4-ri**4)
moment=summary['F']['peakTubeBendNm'];force=moment/length
rows=[]
for n in (2,4,8,16,32):
  l=length/n
  k=E*I/l**3*np.array([[12,6*l,-12,6*l],[6*l,4*l*l,-6*l,2*l*l],[-12,-6*l,12,-6*l],[6*l,2*l*l,-6*l,4*l*l]])
  K=np.zeros((2*(n+1),2*(n+1)))
  for i in range(n):K[2*i:2*i+4,2*i:2*i+4]+=k
  f=np.zeros(K.shape[0]);f[-2]=force
  u=np.zeros_like(f);u[2:]=np.linalg.solve(K[2:,2:],f[2:])
  reaction=K@u-f
  rows.append({'elements':n,'tipDeflectionMm':float(u[-2]*1000),'rootMomentNm':float(abs(reaction[1])),'rootStressMPa':float(abs(reaction[1])*ro/I/1e6)})
analytical=force*length**3/(3*E*I)
result={'method':'Linear Euler-Bernoulli beam finite elements, equivalent static tip force; isolated hollow tube only','CADRevision':'v23-cad-r1','sourceLoadHistory':summary['F']['loadHistorySha256'],'assumedE_GPa':69,'lengthM':length,'diameterM':2*ro,'innerDiameterM':2*ri,'momentNm':moment,'equivalentTipForceN':force,'analyticDeflectionMm':analytical*1000,'meshResults':rows,'limitations':['Equivalent peak-moment static case, no distributed inertial load or actual dynamic force history','Perfectly fixed root, linear elastic, no clamp contact or stress concentration','Not ANSYS, not full-assembly FEA, not proof of safety']}
(root/'reports/v23_tube_beam_check.json').write_text(json.dumps(result,indent=2))
print(json.dumps(result,indent=2))
