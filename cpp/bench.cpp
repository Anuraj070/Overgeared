#include <cmath>
#include <algorithm>
#include <array>
#include <cstdio>
#include <random>
#include <thread>
#include <vector>
using namespace std;
using V=array<double,3>;
const double pi=M_PI,L=.71,H=.09,t=.027,l=.0522,d=.045,mt=.032805,arc=113*pi/180,om=125/3.6/(.8+.036/arc),T=2*arc/om,stop=2*(1.75-pi/60)/om;
V add(V x,V y,double z){for(int i=0;i<3;i++)x[i]+=z*y[i];return x;}
struct Params{double ma,mh,m,lag,jit,flick,ret,lever,eta,grip;};
struct Mat{
 double a,b,c,e,f,h,F,G,U,g1,g2,g3;
 Mat(double ma,double mh,double m,double j){
 a=ma*(L*L/3+.000181)+(mh+mt+m)*L*L+.00433*36+.0000371*16;
 e=mh*(H*H+.0025)/12+mh*d*d+mt*l*l+m*H*H+.0000371*16+j;
 h=mt*(t*t+(.054*.054+.025*.025)/12)+j;
 F=L*(mh*d+mt*l+m*H);G=L*mt*t;U=l*mt*t;g1=9.81*(ma*.355+(mh+mt+m)*L);g2=9.81*F/L;g3=9.81*mt*t;
 }
 V calc(V q,V v,double j){
 double x=q[0]-q[1],y=q[0]-q[2],z=q[1]-q[2];
 b=F*cos(x)-.0000371*16;c=G*cos(y);f=U*cos(z)-j;
 double r=F*sin(x),s=G*sin(y),u=U*sin(z);
 for(auto& k:v)k*=k;
 return {r*v[1]+s*v[2]-g1*sin(q[0]),-r*v[0]+u*v[2]-g2*sin(q[1]),-s*v[0]-u*v[1]-g3*sin(q[2])};
 }
 V solve(double x,double y,double z){
 double E=e-b*b/a,K=f-b*c/a,W=h-c*c/a;
 y-=b*x/a;z-=c*x/a;z=(z-K*y/E)/(W-K*K/E);y=(y-K*z)/E;return {(x-b*y-c*z)/a,y,z};
 }
};
struct State{V q,w,i;double s;};
State step(State x,State y,double dt){return {add(x.q,y.q,dt),add(x.w,y.w,dt),add(x.i,y.i,dt),x.s+y.s*dt};}
struct Result{double speed,angle,time;int fail,clip;};
double sep=-1;double weight=1, sensor=.15, curve=0;double offset=-1.8,gain=30,dt=.00015;
V ramp(double t,double len,double amp){double u=clamp(t/len,0.,1.);return {amp*u*u*(3-2*u),6*amp*u*(1-u)/len,(u>0&&u<1)?6*amp*(1-2*u)/(len*len):0};}
Result run(Params p,int mode,double trim=0,double cut=-1){
 bool D=mode>0;
 double j=(D?.0000221:.00000777)*9,delay=(D?offset+trim:-3.5),opening=T-.58*.032+.001*delay;
 Mat real(p.ma,p.mh,p.m,j),ideal=D?Mat(.457705,.17,.1575,j):real;
 State state={{-110*pi/180,-110*pi/180-.2,-110*pi/180-.2},{},{},0};
 double contact=0,force=0,frac=1;
 int clipped=0;
 double adjust=0,seen=0,vel=0,phaseEst=0,last=-1;

 auto rhs=[&](double time,State st,double load,bool mid){
 auto [q,w,i,s]=st;
 double u=clamp(time/T,0.,1.),v=clamp((time-T)/stop,0.,1.);
 V A={-110*pi/180+om*(T*u*u*u*(1-.5*u)+stop*(v-v*v*v*(1-.5*v))),om*(u*u*(3-2*u)-v*v*(3-2*v)),6*om*(u*(1-u)/T-v*(1-v)/stop)};
 V W=ramp(time-.52*T-.001*p.flick,.96*T,.4);W[0]-=.2;
 double onset=opening+p.jit*.001;
 V R=ramp(time-onset,.032,1.48);
 if(mode>=2&&mode!=4&&time>=onset){
 double phase=time-opening+(mode>=5?-.001*p.jit:0);
 if(mode>=3)phase+=clamp((q[0]-A[0]+.003*(w[0]-A[1]))/om,-.001,.001);
 R=ramp(phase,.032,1.48);
 }
 if(mode>=6 && time>opening-.004 && !mid && time-last>=.00029999){
  last=time;
  auto enc=[](double x){return round(x*65536)/65536;};
  double age=sensor*.001;
  vel=round((w[2]-w[1])*100)/100;
  seen=enc(q[2]-q[1]-age*vel)+.00035*sin(time*2921);
  phaseEst=clamp((enc(q[0])-A[0]+.003*(w[0]-A[1]))/om,-.001,.001);
  double clock=time-opening+phaseEst-(mode==9?p.jit*.001:0);
  V goal=ramp(clock,.032,1.48);
  double kd=1.76*sqrt(gain*ideal.h);
  adjust=gain*(goal[0]-seen)+kd*(goal[1]-vel);
  if(mode>=7){
   // Finite horizon correction. Nominal response to a constant incremental torque.
   double lin=0,quad=.00004;
   for(double horizon:{.001,.002,.003,.004}){
    double z=horizon/.00075;
    double influence=(.5*horizon*horizon-.00075*horizon+.00075*.00075*(1-exp(-z)))/ideal.h;
    double error=seen+vel*(age+horizon)+.5*goal[2]*horizon*horizon-ramp(clock+horizon,.032,1.48)[0];
    lin+=influence*error;quad+=influence*influence;
   }
   adjust+=weight*clamp(-lin/quad,-.55,.55);
  }
 }
 V Q=add(A,W,1),C=add(Q,R,1);
 V ff=ideal.calc({A[0],Q[0],C[0]},{A[1],Q[1],C[1]},j),bias=real.calc(q,w,j);
 ff[0]+=ideal.a*A[2]+ideal.b*Q[2]+ideal.c*C[2];
 ff[1]+=ideal.b*A[2]+ideal.e*Q[2]+ideal.f*C[2];
 ff[2]+=ideal.c*A[2]+ideal.f*Q[2]+ideal.h*C[2];
 double gap=q[2]-q[1],ang=w[2]-w[1];
 frac=clamp(1-pow(max(0.,gap)/.81,10),0.,1.);
 double limit=p.grip*81*frac,fr=clamp(25*(.036*(w[1]-s)-.0615*ang),-limit,limit);
 V tau,di,kp={1400,24,D?gain:3.2},diag={ideal.a,ideal.e,ideal.h},gears={6,4,3},kt={22.3/34,.5,D?.64/1.3:.4},damp={.045,.006,.001},cap={66.8,4.5,D?2.2:1.1};
 for(int n=0;n<3;n++){
 double x=q[n]-(n?q[n-1]:0),y=w[n]-(n?w[n-1]:0),g=gears[n],k=kp[n];
 V r=n==0?A:n==1?W:R;
 double resist=damp[n]*y+(n==2?.045*gap:0);
 double req=ff[n]+(n<2?ff[2]:0)+(n==0?ff[1]:0)+k*(r[0]-x)+1.76*sqrt(k*diag[n])*(r[1]-y)+resist;
 if(n==2&&mode>=6&&time>opening-.004)req+=adjust-k*(r[0]-x)-1.76*sqrt(k*diag[n])*(r[1]-y);
 double eta=D?.92:p.eta,cmd=req/g*(req*y>=0?1/eta:eta);
 double allowed=cap[n]*clamp((1-abs(y*g*30/pi)/(n?6000:5000))/(n?.5:.4),0.,1.);
 if(mid&&abs(cmd)>allowed+.00001)clipped|=1<<n;
 double target=clamp(cmd,-allowed,allowed)/kt[n];if(!D&&n==2)target=clamp(target,-2.5,2.5);
 di[n]=(target-i[n])/(p.lag*.001*(n?.75:1));
 tau[n]=i[n]*kt[n]*g*(i[n]*y>=0?p.eta:1/p.eta)-resist;
 }
 tau[2]+=.0615*fr-load*p.lever*.001*(D?.5:1);
 if(gap<0)tau[2]-=450*gap+.22*ang;
 V a=real.solve(tau[0]-tau[1]-bias[0],tau[1]-tau[2]-.036*fr-bias[1],tau[2]-bias[2]);
 double ax=0,az=9.81;
 for(int n=0;n<2;n++){double len=n?H:L,x=len*sin(q[n]),z=len*cos(q[n]);ax+=z*a[n]-x*w[n]*w[n];az-=x*a[n]+z*w[n]*w[n];}
 force=p.m*sqrt(ax*ax+az*az);
 return State{w,a,di,fr/(.4*p.m*.036)};
 };
 for(int k=0;k*dt<.13;k++){
 double tm=k*dt;State a=rhs(tm,state,contact,false);
 bool clear=cut>=0?tm>=cut:state.q[2]-state.q[1]>=.72;
 if(clear||force>frac*(p.ret*(D?1.45:1)+p.grip*81)){
 double x=0,z=0;for(int n=0;n<2;n++){double u=(n?H:L)*state.w[n];x+=u*cos(state.q[n]);z-=u*sin(state.q[n]);}
 return {hypot(x,z)*3.6,atan2(z,x)*180/pi,tm,!clear,clipped};
 }
 State b=rhs(tm+dt/2,step(state,a,dt/2),force,true);contact=force;state=step(state,b,dt);
 }
 return {0,180,.13,2,clipped};
}
int main(int argc,char**argv){
 int N=atoi(argv[1]),mode=atoi(argv[2]);offset=atof(argv[3]);gain=atof(argv[4]);mt19937 rng(atoi(argv[5]));if(argc>6)dt=atof(argv[6]);if(argc>7)weight=atof(argv[7]);if(argc>8)sensor=atof(argv[8]);
 auto f=[&](){return 2.*rng()/rng.max()-1;};
 vector<Params> ps(N);vector<Result> res(N);
 for(auto& p:ps)p={.4577*(1+.1*f()),.17*(1+.15*f()),.1575+.0025*f(),1+.5*f(),2*f(),2*f(),300+70*f(),4+2*f(),.92+.04*f(),.65+.13*f()};
 vector<thread> pool;
 for(int j=0;j<4;j++)pool.emplace_back([&,j]{for(int i=j;i<N;i+=4){Params p=ps[i];if(mode==8){p.jit=0;auto base=run(p,7);res[i]=run(p,7,0,base.time+round(ps[i].jit*.001/dt)*dt);}else res[i]=run(p,mode);}});
 for(auto& a:pool)a.join();
 puts("ma,mh,m,lag,jitter,flick,ret,lever,eta,grip,speed,angle,time,early,clip");
 for(int i=0;i<N;i++){auto p=ps[i];auto a=res[i];printf("%.9g,%.9g,%.9g,%.9g,%.9g,%.9g,%.9g,%.9g,%.9g,%.9g,%.9g,%.9g,%.9g,%d,%d\n",p.ma,p.mh,p.m,p.lag,p.jit,p.flick,p.ret,p.lever,p.eta,p.grip,a.speed,a.angle,a.time,a.fail,a.clip);}
}
