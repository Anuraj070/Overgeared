#define main unused_main
#include "bench.cpp"
#undef main
int main(){
 offset=1.95;gain=25;dt=.0001;
 mt19937 rng(927);auto f=[&](){return 2.*rng()/rng.max()-1;};
 puts("machine,delivery,jitter,trim,angle,speed,early,clip,ok");
 for(int i=0;i<100;i++){
 Params base={.4577*(1+.1*f()),.17*(1+.15*f()),.1575,1+.5*f(),0,0,300+70*f(),4+2*f(),.92+.04*f(),.65};
 double trim=0,bias=2*f();
 for(int k=0;k<100;k++){
 Params p=base;p.jit=bias+.15*f()+k*.001;p.flick=2*f();p.m+=.0025*f();p.grip+=.13*f();
 auto a=run(p,5,trim);
 printf("%d,%d,%g,%g,%g,%g,%d,%d,%d\n",i,k,p.jit,trim,a.angle,a.speed,a.fail,a.clip,abs(a.angle+3)<=1&&abs(a.speed-125)<=3.75&&!a.fail&&!a.clip);
 trim=clamp(trim+.28*(a.angle+3+.05*f()),-3.,3.);
 }
 }
}
