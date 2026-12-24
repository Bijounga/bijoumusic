import type { Palette, Lch } from '../nowplaying/color'
import { DEFAULTS, KIT } from './kit'

// The places of the Worlds theme. Each is its own little drawing program on top of the kit: a sky,
// what's far away (with one landmark that makes it recognizable), the land, and what's in the air.

export interface Scene {
  id: string
  name: string
  /** Its own colors: deep, main, second, light; and the color of its light. */
  colors: Palette
  light: Lch
  /** Where its sun or moon and its landmark are when there's no song (from the middle, up). */
  sun: [number, number]
  mark: [number, number, number]
  /** How far its landmark reaches to the left, the right and up. One that floats has its own height
   *  as the last number. */
  span: [number, number, number, number?]
  code: string
}

const pal = (deep: Lch, main: Lch, second: Lch, light: Lch): Palette => ({ deep, main, second, light })

export const SCENES: Scene[] = [
  {
    id: 'hills',
    name: 'Sunrise hills',
    colors: pal([0.33, 0.09, 290], [0.8, 0.13, 40], [0.66, 0.12, 305], [0.97, 0.03, 80]),
    light: [0.88, 0.12, 78],
    sun: [-0.42, 0.42],
    mark: [0.62, 0, 1],
    span: [-0.27, 0.52, 0.72],
    code: `
#define ORB .13
#define MOON 0.
vec3 sky(vec2 p,vec2 k){vec3 c=grad(mix(GOLD,C1,.35),C1*.82,mix(C2*.5,C0,.35),k.y/1.25);c*=.52+.48*exp(-abs(p.x-S.x)*.4)+.1*rise;c=shine(c,p,1.05,1.);
  c=mix(c,mix(mix(C1,C3,.25)*.72,SL,.8*exp(-length(p-S)*1.1)),smoothstep(.46,.8,haze(k,1.1,3.6,0.))*smoothstep(.12,.4,k.y)*.5);return c+trail(p,.42);}
float crest(float x){return HM*ld(x).r;}
float mill(vec2 q){float d=taper(q,.034,.017,.36);vec2 r=q-vec2(0.,.36);float a=atan(r.x,r.y)+T*.6,s=2.0944;a=mod(a+s*.5,s)-s*.5;r=length(r)*vec2(sin(a),cos(a));d=min(d,max(abs(r.x-.01)-.021*(1.-r.y*2.2),max(-r.y,r.y-.27)));return min(d,length(q-vec2(0.,.36))-.022);}
vec3 far(vec2 p,vec2 k,vec3 c){for(int i=2;i>=0;i--){float f=float(i),y=hill(p.x,f,0.);if(i<2){float x=(mark.x+.42*f)*K,s=MS*(1.-.36*f);vec2 q=(p-vec2(x,hill(x,f,0.)-.02))/s;q.x-=0.;if(abs(q.x)<.5&&q.y<.8)c=on(c,mix(C3,SL,.3)*(.62+.3*smoothstep(.03,-.03,q.x)),mill(q)*s);}
  c=layer(c,p,y,f,mix(C1,GOLD,.3)*.5,C0*.42,.2);}return c;}`
  },
  {
    id: 'aurora',
    name: 'Northern lights',
    colors: pal([0.25, 0.07, 245], [0.84, 0.16, 163], [0.6, 0.17, 300], [0.97, 0.02, 180]),
    light: [0.9, 0.07, 170],
    sun: [-0.72, 0.84],
    mark: [0.55, 0, 1],
    span: [-0.2, 0.2, 0.5],
    code: `
#define ORB .07
#define AIR
#define GROUND
vec3 curtain(vec2 k){vec3 a=vec3(0);for(int i=0;i<3;i++){float f=float(i),x=k.x*.62+f*1.7+.22*sin(k.y*1.1+T*.07+f),y0=.34+.24*f+.13*sin(x*2.1+T*(.1+.03*f)+f*2.1)+.2*(ns(vec2(x*1.6+f*9.,T*.06))-.5),v=k.y-y0;
    float e=(.3+.7*ns(vec2(x*15.+f*13.+2.*sin(x*4.+T*.12),T*.25+f)))*(.35+1.05*ns(vec2(x*2.6-T*.06,f*4.)));e*=smoothstep(-.04,.035,v)*exp(-max(v,0.)*(3.4-.9*mid-f*.5));a+=mix(C1,C2,clamp(v*1.7+f*.22,0.,1.))*e;}return a;}
vec3 sky(vec2 p,vec2 k){vec3 c=grad(mix(C2,C1,.4)*.42,mix(C0,C2,.3)*.6,C0*.62,k.y/1.25);c+=mix(C3,vec3(1),.5)*stars(p,.13)*smoothstep(.2,.5,k.y);c+=curtain(k)*(.62+.4*rise+.35*mid);c=shine(c,p,.62,0.);return c+trail(p,1.7);}
float crest(float x){return HM*ld(x).r;}
vec3 ground(vec2 p,float y,float dn,vec4 l,float done,vec3 t,float bar,float nr){float b=bars(p,l,bar),sn=smoothstep(.05,0.,dn+.03*ns(p*vec2(60.,20.)));vec3 lit=mix(mix(C0,C1,.5)*.55,mix(t,C3,.25),.2+.66*exp(-dn*5.))*(.56+.5*b);lit+=SL*nr*.4*exp(-dn*7.);vec3 dk=mix(C0*.36,C2*.3,.3)*(.8+.75*b)+C1*.05*b+SL*.2*nr*exp(-dn*9.);dk=mix(dk,mix(C2,C3,.4)*.5,sn*.35);return mix(dk,lit,done);}
vec3 far(vec2 p,vec2 k,vec3 c){for(int i=2;i>=0;i--){float f=float(i),y=i==2?crag(p.x,1.6,3.):hill(p.x,f,5.)+(i==0?.07*FS:0.);vec3 n=mix(mix(C0,C1,.2),C3,.16)*.62;
  if(i==0){float x=mark.x*K,s=MS*.92;vec2 q=(p-vec2(x,hill(x,0.,5.)+.05*FS))/s;if(abs(q.x)<.6&&q.y<1.1&&q.y>-.1){float sm1=fbm(vec2(q.x*7.+q.y*3.-T*.2,q.y*4.-T*.5));c=mix(c,mix(C3,C2,.4)*.7,smoothstep(.45,.8,sm1)*exp(-pow((q.x-.09-.25*q.y*q.y)*(11.-7.*q.y),2.))*smoothstep(.27,.36,q.y)*smoothstep(1.05,.5,q.y)*.6);
      c=on(c,C0*.32,bx(q-vec2(.09,.25),vec2(.018,.05))*s);c=on(c,C0*.38,bx(q-vec2(0.,.09),vec2(.15,.09))*s);float rf=max(q.y-.31+abs(q.x)*.62,.17-q.y+0.*q.x);rf=max(rf,abs(q.x)-.2);c=on(c,mix(C3,C1,.25)*.78,rf*s);
      vec3 w=vec3(1.,.74,.36);float g=bx(q-vec2(-.05,.1),vec2(.035,.035));c+=w*.5*exp(-max(g,0.)*16.);c=on(c,w,g*s);c=on(c,C0*.4,(abs(q.x+.05)-.004)*s+step(.035,abs(q.y-.1))*9.);c=on(c,w*.8,bx(q-vec2(.07,.06),vec2(.022,.06))*s);}}
  c=layer(c,p,y,f,n,C0*.5,.25);if(i<2)c=mix(c,mix(C3,C1,.3)*.72,smoothstep(PX,-PX,p.y-y)*smoothstep(.035*FS,0.,y-p.y)*.5);}return c;}
vec3 air(vec2 p){return specks(p,mix(C3,vec3(1),.3)*.5,-.5,.34,1.);}`
  },
  {
    id: 'rain',
    name: 'Rainy lake',
    colors: pal([0.27, 0.045, 250], [0.68, 0.07, 235], [0.5, 0.08, 262], [0.94, 0.02, 225]),
    light: [0.8, 0.05, 235],
    sun: [-0.5, 0.75],
    mark: [0.6, 0, 1],
    span: [-0.5, 0.55, 0.84],
    code: `
#define AIR
#define THINGS
#define REACH 9.
#define MIST .42
vec3 sky(vec2 p,vec2 k){vec3 c=grad(mix(C1,C3,.3)*.62,mix(C0,C1,.5)*.66,mix(C0,C2,.35)*.62,k.y/1.25);c=shine(c,p,.7,0.);float h=haze(k,1.3,3.2,2.);c=mix(c,mix(C1,C3,.2)*.5,smoothstep(.42,.75,h)*smoothstep(.15,.5,k.y)*.5);c=mix(c,C0*.7,smoothstep(.5,.8,haze(k,.9,2.4,9.))*smoothstep(.4,1.1,k.y)*.6);return c+trail(p,.45);}
float crest(float x){return HM*ld(x).r;}
vec3 far(vec2 p,vec2 k,vec3 c){for(int i=2;i>=0;i--){float f=float(i);c=layer(c,p,hill(p.x,f,2.),f,mix(C0,C1,.5)*.55,mix(C0,C1,.25)*.6,.55);}return c;}
vec3 things(vec2 p,vec3 c){float x=mark.x*K,s=MS;vec2 q=(p-vec2(x,0.))/s;vec3 ink=C0*.2,w=vec3(1.,.72,.38);float ew=exp(-length(q-vec2(-.1,.455))*5.5);c+=w*ew*.62;
  float d=max(abs(q.y-.06)-.012,-.62-q.x);float i=floor((q.x+.62)/.21);float pst=max(abs(q.x+.62-(i+.5)*.21)-.012,q.y-.06);d=min(d,max(pst,-.62-q.x));d=min(d,max(abs(q.x)-.0085,max(q.y-.52,-q.y)));d=min(d,seg(q,vec2(0.,.5),vec2(-.1,.5))-.007);d=min(d,length(vec2(max(abs(q.x+.1)-.012,0.),q.y-.482))-.01);c=on(c,ink,d*s);c=on(c,w*1.15,ell(q-vec2(-.1,.452),vec2(.021,.026))*s);return c+w*.16*exp(-abs(q.y-.075)*60.)*exp(-abs(q.x+.1)*5.)*step(-.62,q.x);}
vec3 air(vec2 p){return rain(p,mix(C1,C3,.6),2.2);}`
  },
  {
    id: 'city',
    name: 'Night city',
    colors: pal([0.22, 0.09, 292], [0.72, 0.21, 342], [0.54, 0.2, 285], [0.95, 0.04, 330]),
    light: [0.8, 0.14, 335],
    sun: [-0.62, 0.82],
    mark: [0.56, 0, 1],
    span: [-0.32, 0.32, 0.79],
    code: `
#define ORB .085
#define GROUND
#define RIM .45
vec3 sky(vec2 p,vec2 k){vec3 c=grad(mix(C1,C2,.45)*.86,C2*.46,mix(C0,C2,.2)*.55,k.y/1.25);c*=.62+.42*exp(-abs(p.x-S.x)*.5)+.1*rise;c+=mix(C3,vec3(1),.5)*stars(p,.05)*smoothstep(.4,.7,k.y);c=mix(c,mix(C1,C3,.2)*.5,smoothstep(.46,.8,haze(k,1.1,3.2,5.))*smoothstep(.12,.4,k.y)*.42);
  for(int i=0;i<3;i++){float f=float(i);vec2 q=k-vec2(-.95+f*.8,.05);float a=atan(q.x,q.y)-.42*sin(T*(.22+.07*f)+f*2.);c+=mix(C1,C3,.5)*exp(-pow(a*17.,2.))*exp(-length(q)*1.5)*step(0.,q.y)*(.16+.3*mid);}return shine(c,p,.72,1.)+trail(p,.95);}
float crest(float x){float b=.105,i=floor(x/b),f=fract(x/b),r=hs(i),h=ld((i+.5)*b).g*HM*(.66+.5*r)+.035;float top=r>.55?step(.3,f)*step(f,.7)*.032:r<.18?step(.46,f)*step(f,.54)*.07:0.;return f<.05||f>.95?h*.4:h+top;}
vec3 far(vec2 p,vec2 k,vec3 c){for(int i=2;i>=0;i--){float f=float(i),b=(.15+.05*f)*FS,n=floor(p.x/b+f*.4),y=FS*(.1+(.18+.13*f)*(.35+hs(n+f*50.))*(.5+.6*ld(p.x+.25*f).b));
  if(i==0){float s=MS*.86,R=.3;vec2 q=(p-vec2(mark.x*K,.3*FS+.2*s))/s;float d=length(q);if(d<.62){float a=atan(q.x,q.y)+T*.12,m=mod(a+.19635,.3927)-.19635,sp=min(abs(abs(d-R)-.012)-.003,abs(d-R*.42)-.003);sp=min(sp,max(abs(m)*d-.0022,d-R));sp=min(sp,min(seg(q,vec2(0.),vec2(.17,-.5)),seg(q,vec2(0.),vec2(-.17,-.5)))-.008);c+=C1*.13*exp(-abs(d-R)*13.);c=on(c,mix(C1,C3,.25)*.85,sp*s);
      float n2=floor((a+.0982)/.19635),m2=mod(a+.0982,.19635)-.0982,v=spec(.03+.6*abs(fract(n2/32.)*2.-1.))*(1.-quiet)+quiet*(.45+.45*sin(n2*1.9));vec2 b2=vec2(m2*d,d-R);c+=mix(C1,C3,.45+.4*v)*(.35+1.1*v)*(smoothstep(.013,.005,length(b2))+.35*exp(-length(b2)*42.));vec2 g=vec2(m*d,d-R-.0);g=vec2(sin(m)*d,cos(m)*d-R);c=on(c,mix(C2,C3,.3)*.8,(length(g+vec2(0.,.028))-.0165)*s);}}
  vec3 h=mix(mix(C0,C2,.5)*.52,C0*.42,1.-f*.36);h+=SL*(.14+.1*f)*exp(-abs(p.x-S.x)*.8)*(.3+.7*exp(-(y-p.y)*10.));vec2 g=p*46./FS,id=floor(g),z=abs(fract(g)-.5);h+=mix(C1,C3,.3)*step(z.x,.24)*step(z.y,.26)*step(.78,h1(id+f*9.))*(.42-.08*f)*fine;h=mix(h,mix(C1,C3,.2)*.5,.2*exp(-p.y*5.));c=on(c,h,p.y-y);}return c;}
vec3 ground(vec2 p,float y,float dn,vec4 l,float done,vec3 t,float bar,float nr){vec2 g=vec2(p.x/.0263,p.y/.03),id=floor(g),w=abs(fract(g)-.5);float r=h1(id),win=step(w.x,.27)*step(w.y,.3)*fine,on_=step(r,.2+.62*mix(spec(.05+.55*fract(id.x*.13+r)),.62,quiet))*win;
  vec3 lit=mix(C0,C2,.3)*.3+t*.1*exp(-dn*5.)+mix(viv(t,1.9)*1.15,vec3(1.,.86,.55),step(.62,fract(r*7.))*.8)*on_*(.7+.45*fract(r*13.))+t*.12*(1.-fine);vec3 dk=mix(C0,C2,.25)*.3+mix(C2,C3,.3)*step(.9,r)*win*.35;return mix(dk,lit,quiet>.5?1.:done);}`
  },
  {
    id: 'peaks',
    name: 'High peaks',
    colors: pal([0.27, 0.07, 265], [0.77, 0.13, 45], [0.58, 0.1, 255], [0.97, 0.02, 60]),
    light: [0.82, 0.13, 55],
    sun: [-0.66, 0.5],
    mark: [0.46, 0, 1],
    span: [-0.6, 0.6, 0.97],
    code: `
#define ORB .1
#define MOON 0.
#define GROUND
#define AIR
vec3 sky(vec2 p,vec2 k){vec3 c=grad(mix(C1,vec3(1.,.45,.2),.2)*.88,mix(C0,C1,.38)*.72,mix(C0,C2,.35)*.66,k.y/1.25);c*=.62+.44*exp(-abs(p.x-S.x)*.4);c=shine(c,p,.9,1.);float h=haze(k,1.2,4.2,1.);c=mix(c,mix(C0*.4,SL,.6*exp(-length(p-S)*1.4)+.12),smoothstep(.47,.78,h)*smoothstep(.2,.5,k.y)*.6);c+=mix(C3,vec3(1),.5)*stars(p,.05)*smoothstep(.75,1.1,k.y);return c+trail(p,.95);}
float crest(float x){vec4 l=ld(x);return HM*(l.r*.74+l.g*.4*(.35*rdg(x*7.)+.65*rdg(x*2.6+3.)));}
vec3 rock(vec3 c,vec2 q,float s,float seed){float n=rdg(q.x*4.+seed)*.6+rdg(q.x*9.7+seed)*.3+rdg(q.x*21.+seed)*.12,y=1.-pow(abs(q.x)*1.32,.86)-.17*(1.-n)*smoothstep(0.,.3,abs(q.x));if(q.y>y+.05)return c;float side=q.x-.05*sin(q.y*19.+seed)-.11*(ns(vec2(q.y*8.,seed))-.5)-.1*(1.-q.y),lt=smoothstep(.012,-.012,side*sign(S.x-mark.x*K)*-1.);
  float gul=rdg((q.x+q.y*.42*sign(side))*9.+seed),snow=smoothstep(-.04,.05,q.y-.5-.3*(ns(vec2(q.x*13.,q.y*6.+seed))-.5)-.16*gul);vec3 dk=mix(C0*.5,C2*.55,.45),li=mix(C0*.7,SL*.8,.55);vec3 h=mix(dk,li,lt)*(.72+.42*gul);h=mix(h,mix(mix(C2,C3,.35)*.78,mix(SL,vec3(1),.55),lt)*(.8+.24*gul),snow);h=mix(h,mix(C1,C2,.5)*.62,exp(-q.y*4.2)*.75);return on(c,h,(q.y-y)*s*.7);}
vec3 far(vec2 p,vec2 k,vec3 c){c=layer(c,p,crag(p.x,2.,4.),2.,mix(C0,C1,.35)*.5,mix(C0,C1,.4)*.62,.3);float s=MS*.98;vec2 q=(p-vec2(mark.x*K,-.04))/s;c=mix(c,mix(SL,C3,.5)*.9,smoothstep(.4,.9,fbm(vec2(q.x*3.-T*.12,q.y*16.)))*exp(-pow((q.y-.97-.09*(q.x-.02))*16.,2.))*smoothstep(0.,.05,q.x)*smoothstep(.62,.05,q.x)*.8);c=rock(c,(q-vec2(-.62,0.))/.62,s*.62,7.);c=rock(c,q,s,2.);c=rock(c,(q-vec2(.6,0.))/.5,s*.5,4.);
  float m=fbm(vec2(p.x*1.1/FS-T*.02,p.y*5./FS));c=mix(c,mix(C1,C3,.35)*.7,smoothstep(.3,.75,m)*exp(-pow((p.y/FS-.26)*7.,2.))*.6);return layer(c,p,crag(p.x,.0,1.),0.,mix(C0,C1,.25)*.42,C0*.4,.22);}
vec3 ground(vec2 p,float y,float dn,vec4 l,float done,vec3 t,float bar,float nr){float b=bars(p,l,bar),sn=smoothstep(.09,0.,dn+.05*ns(p*vec2(30.,14.)))*smoothstep(.16,.34,y);vec3 lit=mix(mix(C0,C1,.6)*.5,t,.24+.66*exp(-dn*5.))*(.56+.5*b)+SL*nr*.42*exp(-dn*7.);lit=mix(lit,mix(C3,t,.25),sn*.65);vec3 dk=mix(C0*.34,C2*.3,.4)*(.8+.75*b)+C1*.06*b+SL*.24*nr*exp(-dn*9.);dk=mix(dk,mix(C2,C3,.3)*.55,sn*.55);return mix(dk,lit,done);}
vec3 air(vec2 p){return specks(vec2(p.x-T*.12,p.y),mix(C3,SL,.3)*.55,-.35,.32,.9);}`
  },
  {
    id: 'bubbles',
    name: 'Bubble hills',
    colors: pal([0.36, 0.13, 256], [0.8, 0.2, 135], [0.68, 0.15, 242], [0.98, 0.02, 200]),
    light: [0.97, 0.05, 100],
    sun: [-0.66, 0.92],
    mark: [0.5, 0, 1],
    span: [-0.65, 0.55, 0.66],
    code: `
#define ORB .1
#define MOON 0.
#define MIST .0
#define GROUND
#define THINGS
#define AIR
vec3 sky(vec2 p,vec2 k){vec3 c=grad(mix(C2,C3,.62),C2*1.04,mix(C2*.62,C0,.4),k.y/1.25);c=shine(c,p,.55,1.);vec3 w=vec3(.99),lo=mix(C2,C3,.55);c=clouds(c,k,.74,.62,3.,w,lo);c=clouds(c,k,.5,.44,8.,w,lo);return clouds(c,k,.3,.3,14.,w,lo)+trail(p,.35);}
float crest(float x){vec4 l=ld(x);return HM*(l.g*.86+l.r*.1)+.012*abs(sin(x*31.4));}
/* A round hill with googly eyes: the pupils hop with the beat and roll about, and now and then it blinks. */
vec3 pal_(vec3 c,vec2 q,float s,vec3 col,float seed){float y=1.-q.x*q.x*1.5,d=(length(q*vec2(1.,.82))-.8);if(d>.2||q.y<-.2)return c;vec3 h=mix(col*.66,mix(col,vec3(1.,1.,.7),.3),smoothstep(-.1,.9,q.y-.25*q.x));h*=.95+.05*sin(q.y*26.+3.*q.x*q.x);h=mix(h,mix(col,C3,.7),smoothstep(-.07,-.0,d)*.4);c=on(c,h,d*s);
  float bl=smoothstep(.0,.03,abs(fract(T*.09+seed*.37)-.5))*.92+.08;for(int i=0;i<2;i++){float f=float(i),r=mix(.165,.12,abs(f-mod(seed,2.)));vec2 e=q-vec2(-.175+.35*f,.6+.035*sin(seed+f*2.));e.y/=bl;float a=.9*sin(T*.8+seed*2.+f*.9)+1.1*sin(T*.31+seed+f*.4);vec2 g=r*.5*vec2(sin(a),-cos(a)*(1.-1.5*kick));
    c=on(c,mix(col*.3,C0*.4,.5),(length(e)-r-.016)*s);c=on(c,mix(vec3(.86,.9,.95),vec3(1),smoothstep(-r,r*.4,e.y)),(length(e)-r)*s);c=on(c,vec3(.07,.06,.12),(length(e-g)-r*.47)*s);c=on(c,vec3(1),(length(e-g-vec2(-.15,.18)*r)-r*.13)*s);}
  vec2 w=rot(.16*sin(seed*2.))*(q-vec2(.02,.345));float m=max(ell(w,vec2(.15,.115+.03*bass)),w.y-.01*sin(w.x*24.));c=on(c,vec3(.36,.07,.14),m*s);c=on(c,vec3(1.,.5,.56),max(ell(w-vec2(.025,-.1),vec2(.085,.05)),m+.012)*s);c=on(c,vec3(1),max(bx(w-vec2(-.045,-.012),vec2(.026,.024)),m+.004)*s);return c;}
vec3 far(vec2 p,vec2 k,vec3 c){float s=FS;c=on(c,mix(C1,C2,.55)*.8,p.y-hill(p.x,2.,4.)*.8);float m=mark.x*K;c=pal_(c,(p-vec2(m-.62*MS,0.))/(MS*.42),MS*.42,mix(C1,C2,.35)*.9,1.);c=pal_(c,(p-vec2(m+.1*MS,-.05))/(MS*.72),MS*.72,mix(C1,vec3(.6,.9,.2),.2)*.95,2.);c=pal_(c,(p-vec2(-.82*K,-.04))/(MS*.5),MS*.5,mix(C1,C2,.2)*.92,3.);return c;}
vec3 ground(vec2 p,float y,float dn,vec4 l,float done,vec3 t,float bar,float nr){float b=bars(p,l,bar);vec3 g=mix(C1*.62,mix(C1,vec3(1.,1.,.55),.28),exp(-dn*5.5));g*=.97+.04*sin(dn*62.-p.x*5.);vec3 lit=mix(g,t,.42*(1.-quiet))*(.86+.26*b)+vec3(1.,1.,.7)*.12*exp(-dn*16.);vec3 dk=mix(g*.42,C0*.7,.28)*(.9+.3*b);return mix(dk,lit,quiet>.5?1.:done);}
vec3 things(vec2 p,vec3 c){float b=.34;for(int i=-1;i<=1;i++){vec3 a=foot((floor(p.x/b)+float(i)+.5)*b,b,3.);if(a.z<.42)continue;float s=.13+.09*fract(a.z*7.),dk=mix(step(p.x,S.x),1.,quiet);vec2 q=(p-vec2(a.x,a.y-.012))/s;if(abs(q.x)>.7||q.y>2.)continue;vec3 col=a.z>.8?vec3(1.,.42,.55):a.z>.6?vec3(1.,.72,.2):mix(C1,vec3(1),.12);col*=mix(.5,1.,dk);c=on(c,vec3(.98,.96,.9)*mix(.5,1.,dk),(abs(q.x)-.05)*s+step(1.,q.y)*9.+step(q.y,0.)*9.);vec2 e=q-vec2(0.,1.25);float r=length(e),sw=.5+.5*sin(atan(e.y,e.x)*1.+r*21.+T*.8);c=on(c,mix(col,mix(col,vec3(1),.62),smoothstep(.35,.65,sw)),(r-.45)*s);c+=vec3(.5)*smoothstep(.17,.0,length(e-vec2(-.15,.19)))*step(r,.45);}return c;}
vec3 air(vec2 p){vec3 a=vec3(0);for(int i=0;i<3;i++){float f=float(i),sc=(2.1+f*1.5)*pow(K,-.6);vec2 q=p*sc;q.y-=T*(.12+.05*f)*(1.+rise*.5);q.x+=.22*sin(T*.3+f*2.+p.y*2.);vec2 id=floor(q),e=fract(q)-.5;float r=h1(id+f*17.);if(r<.6)continue;e-=(vec2(h1(id+3.),h1(id+7.))-.5)*.4;float R=.09+.17*h1(id+5.),d=length(e)/R;if(d>1.15)continue;vec3 ir=.5+.5*cos(6.28*(vec3(0.,.33,.67)+atan(e.y,e.x)*.16+d*.6));a+=(mix(ir,vec3(1),.55)*(.1+.62*smoothstep(.72,.98,d))*smoothstep(1.03,.98,d)+.75*smoothstep(.2,.05,length(e/R-vec2(-.42,.45))))*.75*mix(.6,1.,fine);}return a;}`
  },
  {
    id: 'reef',
    name: 'Under the sea',
    colors: pal([0.27, 0.09, 250], [0.82, 0.12, 200], [0.57, 0.13, 240], [0.97, 0.03, 195]),
    light: [0.94, 0.07, 195],
    sun: [-0.45, 1.5],
    mark: [0.34, 0.74, 1],
    span: [-0.45, 0.81, 0, 0.5],
    code: `
#define MIRROR 0.
#define MIST .0
#define GROUND
#define THINGS
#define FLOOR
#define AIR
float ray(vec2 k){float a=(k.x+.45)/(2.1-k.y),r=ns(vec2(a*9.+T*.05,T*.06))*ns(vec2(a*23.-T*.04,2.+T*.05));return smoothstep(.12,.62,r)*smoothstep(-.2,1.25,k.y);}
vec3 sky(vec2 p,vec2 k){float v=k.y/1.25;vec3 c=mix(mix(C0,C2,.42)*.72,C2*.92,smoothstep(0.,.62,v));c=mix(c,mix(C1,C3,.32),smoothstep(.45,1.12,v)*.9);c+=mix(C1,C3,.5)*ray(k)*(.24+.24*mid+.14*rise);float w=1.-abs(ns(vec2(k.x*5.+T*.2,k.y*22.))-ns(vec2(k.x*5.4-T*.17,k.y*20.+4.)));c+=C3*pow(w,14.)*smoothstep(.95,1.3,k.y)*.5;c=shine(c,p,.6,0.);return c+trail(p,.6);}
float crest(float x){vec4 l=ld(x);return HM*(l.g*.82+l.r*.16)+.02*ns(vec2(x*17.,3.));}
vec3 far(vec2 p,vec2 k,vec3 c){vec2 m=vec2(mark.x*K+.12*sin(T*.05)*K,mark.y*K+.03*K*sin(T*.21));float s=MS*.82;vec2 q=(p-m)/s;q.y-=.03*sin(q.x*3.-T*.7);
  if(abs(q.x)<.95&&abs(q.y)<.5){float u=clamp((q.x+.62)/1.2,0.,1.),th=.155*pow(sin(3.14159*pow(u,.62)),.8)+.004,cy=.02*sin(u*3.);float d=abs(q.y-cy)-th;d=max(d,abs(q.x+.02)-.6);vec2 t=q-vec2(.6,cy+.02);t.y=abs(t.y)-.012;float tail=max(abs(t.y-.42*max(t.x,0.)-.35*t.x*t.x)-.035*(1.-t.x*3.2),max(-t.x-.05,t.x-.26));d=sm(d,tail,.05);vec2 fi=q-vec2(-.2,-.1);float fin=max(abs(fi.y+fi.x*1.05+.02)-.038*(1.-fi.x*3.),max(-fi.x,fi.x-.23));d=min(d,fin);
    vec3 w=mix(C0*.62,C2*.72,smoothstep(-.12,.16,q.y));w=mix(w,mix(C2,C3,.5)*.86,smoothstep(-.015,-.045,q.y-cy+.05*u)*smoothstep(.66,.42,u)*step(.004,fin)*(.72+.28*sin(q.y*170.)));w=mix(w,mix(C2,C1,.5),.24+.12*ray(k));c=mix(c,w,smoothstep(PX*1.6,-PX*1.6,d*s)*.94);c=on(c,C0*.3,(length(q-vec2(-.47,cy-.005))-.009)*s);}
  for(int i=2;i>=0;i--){float f=float(i),y=hill(p.x,f,8.)*.92+.03*FS*ns(vec2(p.x*9.+f*5.,1.));vec3 h=mix(mix(C0,C2,.55)*.62,mix(C0,C2,.25)*.55,1.-f*.36);h=mix(h,C2*.8,.25*f);h+=C1*.1*exp(-max(y-p.y,0.)*14.);c=on(c,h,p.y-y);
    if(i>0){float b=.13*FS;for(int j=-1;j<=1;j++){float n=floor(p.x/b)+float(j),r=hs(n+f*31.);if(r<.45)continue;float cx=(n+.5)*b,ky=(.18+.42*r)*FS,yy=hill(cx,f,8.)*.9,q1=p.y-yy;float sway=.03*sin(q1*7.-T*.9+r*9.)*q1*3.;float d=max(abs(p.x-cx-sway)-.013*FS*(.55+.45*sin(q1*38./FS+r*6.))*(1.-q1/ky),max(-q1,q1-ky));c=on(c,h*.86,d);}}}return c;}
vec3 ground(vec2 p,float y,float dn,vec4 l,float done,vec3 t,float bar,float nr){float b=bars(p,l,bar);vec3 sand=mix(vec3(.96,.86,.66),C1,.42);float ca=pow(1.-abs(ns(p*vec2(13.,24.)+T*.3)-ns(p*vec2(14.,23.)-T*.26+4.)),9.);vec3 lit=mix(sand*.72,t,.46*(1.-quiet))*(.5+.55*exp(-dn*5.))*(.9+.28*b)+C3*ca*.13;vec3 dk=mix(C0,C2,.42)*.62*(.86+.36*b)+C1*ca*.1;return mix(dk,lit,mix(done,.86,quiet));}
/* Coral and sea grass growing on the sand. */
vec3 things(vec2 p,vec3 c){float b=.115;for(int i=-1;i<=1;i++){vec3 a=foot((floor(p.x/b)+float(i)+.5)*b,b,1.);float r=a.z,lt=mix(.42+.58*step(p.x,S.x),.95,quiet);vec2 q=p-vec2(a.x,a.y-.015);vec3 col=r>.78?vec3(1.,.42,.4):r>.6?vec3(1.,.62,.28):r>.45?vec3(.93,.38,.72):vec3(.2,.78,.6);col=mix(col,C1,.18)*lt;col=mix(col,C0,(1.-lt)*.5);
    if(r>.45){float s=.05+.075*fract(r*13.);vec2 e=q/s;if(abs(e.x)>1.3||e.y>1.7||e.y<-.3)continue;float d=9.;for(int j=0;j<5;j++){float g=float(j)-2.;float an=g*.42+.05*sin(T*.7+g+r*9.);vec2 w=e*rot(-an);float len=1.15-.13*g*g;d=min(d,length(vec2(w.x-.05*sin(w.y*9.+g),w.y-clamp(w.y,0.,len)))-.1-.035*smoothstep(len-.2,len,w.y));}c=on(c,col*(.66+.42*e.y),d*s);}
    else{for(int j=0;j<3;j++){float g=float(j)-1.,h=(.1+.13*fract(r*17.+g*.3))*1.3,w=q.x-g*.016-.05*sin(q.y*8.-T*1.1+g+r*9.)*q.y*4.*.4;c=on(c,col*(.55+2.2*q.y),max(abs(w)-.0065*(1.-q.y/h),max(-q.y,q.y-h)));}}}
  /* a school of fish */
  vec2 m=p-vec2(-.5*K+.5*sin(T*.07)*K,.62+.05*sin(T*.4));if(abs(m.x)<.8&&abs(m.y)<.32){vec2 g=vec2(m.x*7.-T*.02,m.y*13.),id=floor(g),e=fract(g)-.5;float r=h1(id+3.);if(r>.42&&length(m*vec2(1.,2.2))<.6){e+=(vec2(h1(id),h1(id+4.))-.5)*.45;e.y+=.07*sin(T*3.+r*20.);e*=vec2(1.,.54);float d=ell(e,vec2(.16,.055));d=min(d,max(abs(e.y)-(e.x-.1)*.55,max(.1-e.x,e.x-.24)));c=on(c,mix(vec3(1.,.72,.25),C3,.25)*.95,d/7.);}}return c;}
vec3 floor_(vec2 p,vec3 c,float d){float w=ns(vec2(p.x*7.,p.y*46.+2.*ns(p*5.)));vec3 s=mix(vec3(.9,.8,.62),C1,.5)*.34;return mix(s*(.75+.4*w),C0*.26,smoothstep(.0,.3,d));}
vec3 air(vec2 p){vec3 a=vec3(0);for(int i=0;i<2;i++){float f=float(i),sc=(4.5+f*3.)*pow(K,-.45);vec2 q=p*sc;q.y-=T*(.5+.2*f);q.x+=.25*sin(T*1.1+p.y*7.+f);vec2 id=floor(q),e=fract(q)-.5;float r=h1(vec2(id.x,id.y+f*9.));if(r<.8)continue;float R=.07+.12*h1(id+5.),d=length(e-(vec2(h1(id+3.),0.)-.5)*.3)/R;a+=C3*(.1+.6*smoothstep(.6,.95,d))*smoothstep(1.05,.95,d)*.6;}return (a+specks(p,C3*.35,.2,.3,.6)*.7)*fine;}`
  },
  {
    id: 'storm',
    name: 'Lighthouse storm',
    colors: pal([0.24, 0.05, 215], [0.72, 0.09, 200], [0.48, 0.08, 228], [0.96, 0.05, 95]),
    light: [0.93, 0.09, 92],
    sun: [-0.5, 0.7],
    mark: [0.52, 0, 1],
    span: [-0.2, 0.2, 0.86],
    code: `
#define MIST .06
#define GROUND
#define AIR
float swell(float x,float f){return FS*(.09+.09*f)+(.05+.02*f)*pow(1.-abs(sin(x*(3.4-f*.7)+T*(.34-.08*f)+f*2.)),2.2)+.02*pow(1.-abs(sin(x*8.3-T*.5+f*4.)),2.5);}
vec3 sky(vec2 p,vec2 k){vec3 c=grad(mix(C1,C0,.35)*.8,mix(C0,C1,.4)*.62,C0*.62,k.y/1.25);float a=haze(k,1.2,2.7,3.),b=haze(k+vec2(-.03,.07),1.2,2.7,3.);vec3 lo=mix(C0*.42,mix(C1,C3,.2)*.62,smoothstep(-.02,.13,a-b));c=mix(c,lo,smoothstep(.36,.62,a)*smoothstep(.12,.5,k.y)*.92);
  float g=smoothstep(.55,.95,ns(vec2(T*.3,3.)));c+=mix(C1,C3,.6)*(.1+.9*g)*exp(-length((k-vec2(-.15,.78))*vec2(1.,1.7))*3.6)*smoothstep(.4,.6,a)*.42;return shine(c,p,.5,0.)+trail(p,.5);}
float crest(float x){float g=ld(x).g;return HM*g*.86+(.35+g)*(.05*pow(1.-abs(sin(x*6.2+T*.5)),2.4)+.02*pow(1.-abs(sin(x*14.3-T*.8+1.)),3.));}
vec3 sea(vec2 p,float dn,vec3 deep,vec3 lit){float s=ns(vec2(p.x*5.+dn*7.,dn*26.-T*.4)),w=ns(vec2(p.x*26.+T*.3,dn*60.));vec3 h=mix(deep,lit,exp(-dn*9.)*.55+.16*s);return mix(h,mix(lit,C3,.6),smoothstep(.026,.0,dn-.022*w)*.75+smoothstep(.72,.9,s)*exp(-dn*7.)*.3);}
vec3 far(vec2 p,vec2 k,vec3 c){float s=MS*.95;vec2 q=(p-vec2(mark.x*K,.13*FS))/s;float y=swell(p.x,2.);c=on(c,sea(p,max(y-p.y,0.),mix(C0,C1,.18)*.6,C1*.5),p.y-y);
  if(q.x>-.6&&q.x<.6&&q.y<1.&&q.y>-.4){float r=q.y-.15*(1.-pow(abs(q.x+.02)*2.3,1.6))-.035*ns(vec2(q.x*19.,2.));c=on(c,mix(C0*.3,C1*.3,smoothstep(-.05,.12,q.y-.3*q.x)*ns(q*vec2(14.,9.))),r*s);
    vec2 t=q-vec2(0.,.12);float w=mix(.062,.043,t.y/.42),u=t.x/w,sh=.46+.5*sqrt(max(0.,1.-u*u))-.24*u;vec3 st=mix(vec3(.9,.9,.86),vec3(.82,.2,.2),step(.5,fract(t.y*4.76+.0)));c=on(c,mix(st,C1,.16)*sh*.86,taper(t,.062,.043,.42)*s);c=on(c,C0*.3,min(bx(t-vec2(0.,.425),vec2(.062,.009)),bx(t-vec2(0.,.5),vec2(.044,.006)))*s);c=on(c,mix(SL,vec3(1),.35),bx(t-vec2(0.,.462),vec2(.03,.032))*s);c=on(c,vec3(.72,.17,.18)*.8,max(length((t-vec2(0.,.503))*vec2(1.,.8))-.045,-(t.y-.505))*s);}
  vec2 e=q-vec2(0.,.582);float an=T*.5+2.4,side=sign(e.x),b=cos(an)*side,ax=abs(e.x);float wd=.012+.105*ax;c+=SL*(pow(max(b,0.),1.3)+.22*pow(max(-b,0.),1.3))*smoothstep(wd,wd*.25,abs(e.y))*exp(-ax*.85)*.55;c+=SL*(.34+.7*pow(max(sin(an),0.),6.))*exp(-length(e)*9.);
  y=swell(p.x+3.,.7);return on(c,sea(p,max(y-p.y,0.),mix(C0,C1,.12)*.52,C1*.42),p.y-y);}
vec3 ground(vec2 p,float y,float dn,vec4 l,float done,vec3 t,float bar,float nr){float b=bars(p,l,bar);vec3 lit=sea(p,dn,mix(C0*.5,t,.3),mix(C1*.62,t,.6))*(.82+.34*b)+SL*nr*.2*exp(-dn*8.);vec3 dk=sea(p,dn,C0*.34,mix(C0,C1,.42)*.6)*(.86+.3*b);return mix(dk,lit,done);}
vec3 air(vec2 p){return rain(p,mix(C1,C3,.5)*1.1,5.);}`
  },
  {
    id: 'volcano',
    name: 'Volcano',
    colors: pal([0.23, 0.07, 28], [0.76, 0.18, 52], [0.54, 0.19, 28], [0.96, 0.06, 80]),
    light: [0.82, 0.17, 55],
    sun: [-0.62, 0.72],
    mark: [0.44, 0, 1],
    span: [-0.54, 0.54, 1],
    code: `
#define ORB .0
#define GROUND
#define FLOOR
#define AIR
vec3 sky(vec2 p,vec2 k){vec3 c=grad(mix(C1,C2,.55)*.72,mix(C2,C0,.5)*.62,C0*.55,k.y/1.25);vec2 m=k-vec2(mark.x,.62);float a=haze(k,1.4,2.2,1.),b=haze(k+vec2(.05*sign(m.x),-.06),1.4,2.2,1.),near=exp(-length(m*vec2(.8,1.2))*1.5);vec3 lo=mix(C0*.36,mix(C2,C1,.55)*(.4+.75*near),smoothstep(-.03,.14,a-b)*(.35+.65*near)+.2*near);c=mix(c,lo,smoothstep(.34,.6,a)*smoothstep(.1,.42,k.y)*.92);
  vec2 q=m-vec2(-.12*max(m.y,0.),0.);float col=fbm(vec2(q.x*5.,q.y*3.-T*.12)+2.*fbm(q*3.-vec2(0.,T*.05)));float pl=smoothstep(.0,.1,q.y+.08)*smoothstep(.10+.34*max(q.y,0.),.02,abs(q.x)-.1*col);c=mix(c,mix(C0*.3,mix(C1,C2,.35)*1.1,exp(-max(q.y,0.)*3.6)*(.35+.9*col)),pl*.93);return shine(c,p,.6,0.)+trail(p,.7);}
float crest(float x){vec4 l=ld(x);return HM*(l.r*.72+l.g*.42*(.3*rdg(x*11.)+.7*rdg(x*4.3+1.)));}
vec3 far(vec2 p,vec2 k,vec3 c){c=layer(c,p,crag(p.x,2.,8.)*.8,2.,mix(C0,C2,.3)*.5,mix(C0,C2,.45)*.5,.25);float s=MS*1.06;vec2 q=(p-vec2(mark.x*K,.0))/s;float ax=abs(q.x),y=min(.96/(1.+pow(ax/.3,1.75)),.715+.018*ns(vec2(q.x*40.,1.)))+.02*rdg(q.x*17.);
  if(q.y<y+.1){float gul=rdg((q.x+.35*(q.y-.7)*sign(q.x))*13.);vec3 h=mix(C0*.3,mix(C0,C2,.4)*.7,smoothstep(.2,1.,gul)*.6+.3*smoothstep(-.3,.3,q.x*sign(S.x-p.x)));h+=C2*.25*exp(-abs(q.y-.72)*7.);
    for(int j=0;j<4;j++){float f=float(j),t=(.72-q.y)/.72,a=-.075+.052*f,xc=a*(1.+3.9*t*t+.6*t)+.022*sin(t*13.+f*4.)*t,w=(.007+.021*t)*(.55+.9*ns(vec2(t*9.,f*7.)))*step(0.,t)*smoothstep(1.-.13*f,.55,t),dd=abs(q.x-xc);float fl=.6+.4*ns(vec2(t*17.-T*.7,f*3.));h=mix(h,mix(vec3(1.,.86,.42),mix(C1,C2,.5),smoothstep(.0,.8,t))*(.8+.5*fl),smoothstep(w,w*.35,dd));h+=C1*.42*exp(-dd*26.)*step(0.,t)*smoothstep(1.,.3,t);}
    h=mix(h,mix(C1,C2,.5)*.4,.55*exp(-q.y*6.));c=on(c,h,(q.y-y)*s*.8);}
  vec2 e=q-vec2(0.,.715);c+=C1*(.5+.4*bass)*exp(-length(e*vec2(.75,1.2))*8.5);for(int i=0;i<12;i++){float f=float(i),u=fract(T*.33+hs(f)),v=.75+.55*hs(f+20.);vec2 b=vec2((hs(f+9.)-.5)*.62*u,v*(.62+.4*rise)*u-1.02*u*u);float d=length(e-b);c+=mix(vec3(1.,.85,.4),C1,u)*(smoothstep(.013,.004,d)+.3*exp(-d*55.))*(1.-u)*step(-.05,e.y);}
  return layer(c,p,crag(p.x,.1,2.)*.86,0.,C0*.34,C0*.3,.16);}
vec3 ground(vec2 p,float y,float dn,vec4 l,float done,vec3 t,float bar,float nr){float b=bars(p,l,bar),n=ns(p*vec2(17.,21.)),cr=pow(1.-abs(ns(p*vec2(11.,13.))-ns(p*vec2(12.,12.)+5.)),15.);vec3 rock=C0*(.26+.3*n);vec3 hot=mix(mix(C2,C1,.6),t,.45*(1.-quiet));vec3 lit=rock*.9+hot*(cr*(.85+.5*bass)+.3*b*exp(-dn*2.)+.34*exp(-p.y*11.)+.1)+SL*nr*.3*exp(-dn*8.);vec3 dk=rock*(.8+.6*b)+C2*(cr*.3+.12*exp(-p.y*13.));return mix(dk,lit,done);}
vec3 floor_(vec2 p,vec3 c,float d){float z=1./(d+.07),n=ns(vec2(p.x*z*.9+T*.05,z*2.+T*.2)),v=pow(1.-abs(ns(vec2(p.x*z*1.4,z*3.-T*.15))-n),7.);return c*mix(.6,.12,smoothstep(0.,.25,d))+(mix(C2,C1,v)*(.12+.8*v)+C2*.12*n)*exp(-d*5.5);}
vec3 air(vec2 p){return specks(p,mix(vec3(1.,.55,.2),C3,.2)*.9,1.,.36,1.);}`
  },
  {
    id: 'islands',
    name: 'Sky islands',
    colors: pal([0.36, 0.11, 252], [0.84, 0.11, 208], [0.7, 0.15, 142], [0.98, 0.03, 90]),
    light: [0.96, 0.08, 92],
    sun: [-0.7, 0.92],
    mark: [0.5, 0.74, 1],
    span: [-0.62, 0.64, 0, 0.72],
    code: `
#define ORB .1
#define MOON 0.
#define MIRROR 0.
#define MIST .0
#define GROUND
#define THINGS
#define FLOOR
#define AIR
vec3 sky(vec2 p,vec2 k){vec3 c=grad(mix(C3,C1,.5),mix(C1,C0,.18),mix(C0,C1,.3)*1.05,k.y/1.25);c=shine(c,p,.62,1.);vec3 lo=mix(C1,C0,.12);c=clouds(c,k,.62,.7,21.,vec3(1),lo);return clouds(c,k,.24,.46,5.,vec3(1),lo)+trail(p,.3);}
vec3 isle(vec3 c,vec2 q,float s,float seed){if(abs(q.x)>1.25||q.y>.75||q.y<-2.1)return c;float dp=clamp(-q.y/1.05,0.,1.),n=ns(vec2(q.x*5.+seed,q.y*3.)),w=pow(1.-dp,.72)*(.9+.24*n)-.08*n;float d=max(max(abs(q.x)-w,q.y),-q.y-1.05);
  float wf=abs(q.x-.62)-.075-.03*dp;if(q.y<.04){float st=.55+.45*ns(vec2(q.x*60.,q.y*5.+T*1.6));c=mix(c,mix(C1,vec3(1),.75),smoothstep(.02,-.02,wf)*smoothstep(-2.,-.5,q.y)*st*.9);}
  vec3 rk=mix(vec3(.6,.44,.36),C0,.22)*(.56+.34*ns(vec2(q.x*5.+seed,q.y*15.+2.*ns(q*4.)))+.3*ns(vec2(q.x*24.+q.y*9.,q.y*8.))+.3*smoothstep(.5,-.7,q.x));rk=mix(rk,C1*.8,.32*dp+.08);c=on(c,rk,d*s);c=mix(c,mix(C1,vec3(1),.75),smoothstep(.02,-.02,wf)*smoothstep(-.44,-.3,q.y)*step(q.y,.03)*(.45+.5*ns(vec2(q.x*60.,q.y*5.+T*1.6))));
  float gy=.07+.045*ns(vec2(q.x*4.+seed,1.))+.012*sin(q.x*40.),gl=-.07-.07*ns(vec2(q.x*13.,seed));float g=max(max(q.y-gy,gl-q.y),abs(q.x)-1.03);vec3 gr=mix(C2,vec3(.72,.95,.4),.25+.4*smoothstep(-.1,.1,q.y))*.95;c=on(c,gr,g*s);
  for(int i=0;i<4;i++){float f=float(i),x=-.72+.36*f+.1*hs(f+seed),h=.16+.16*hs(f+seed+4.);vec2 e=q-vec2(x,gy-.01);c=on(c,vec3(.42,.3,.24),bx(e-vec2(0.,h*.4),vec2(.016,h*.4))*s);float r=sm(length(e-vec2(0.,h))-.11,length(e-vec2(.07,h-.04))-.08,.03);c=on(c,mix(gr*.62,gr*1.08,smoothstep(-.1,.13,e.y-h-.4*e.x)),r*s);}return c;}
vec3 far(vec2 p,vec2 k,vec3 c){vec2 m=vec2(mark.x,mark.y)*K;float s=MS;c=isle(c,(p-vec2(m.x-.98*K,m.y*.72+.012*K*sin(T*.4)))/(s*.13),s*.13,3.);c=isle(c,(p-vec2(m.x+.52*K,m.y*1.14+.012*K*sin(T*.33+2.)))/(s*.12),s*.12,5.);c=isle(c,(p-vec2(m.x-.5*K,m.y*1.3+.014*K*sin(T*.3+1.)))/(s*.085),s*.085,8.);return isle(c,(p-m-vec2(0.,.014*K*sin(T*.36+4.)))/(s*.36),s*.36,1.);}
float crest(float x){vec4 l=ld(x);return HM*(l.g*.9+l.r*.1)+.006*sin(x*60.);}
vec3 ground(vec2 p,float y,float dn,vec4 l,float done,vec3 t,float bar,float nr){float b=bars(p,l,bar),e=dn-.036-.02*ns(vec2(p.x*24.,1.));vec3 gr=mix(C2*.8,vec3(.74,.95,.42),.3+.4*exp(-dn*50.));vec3 rk=mix(vec3(.62,.47,.38),C0,.22)*(.7+.35*ns(vec2(p.x*3.,p.y*42.))+.25*ns(p*vec2(22.,9.)));vec3 h=mix(gr,rk,smoothstep(-PX,PX,e));vec3 lit=mix(h,t,.42*(1.-quiet))*(.84+.28*b);vec3 dk=mix(h*.42,C0*.6,.35)*(.9+.3*b);return mix(dk,lit,quiet>.5?1.:done);}
vec3 things(vec2 p,vec3 c){float b=.2;for(int i=-1;i<=1;i++){vec3 a=foot((floor(p.x/b)+float(i)+.5)*b,b,6.);if(a.z<.4)continue;float s=.045+.05*fract(a.z*9.),lt=mix(.5+.5*step(p.x,S.x),1.,quiet);vec2 q=(p-vec2(a.x,a.y))/s;if(abs(q.x)>1.6||q.y>2.6)continue;c=on(c,vec3(.45,.32,.25)*lt,bx(q-vec2(0.,.4),vec2(.1,.6))*s);float r=sm(length(q-vec2(0.,1.3))-.75,length(q-vec2(.5,1.))-.5,.2);c=on(c,mix(C2*.55,mix(C2,vec3(.8,1.,.5),.3),smoothstep(.6,2.,q.y-.3*q.x))*lt,r*s);}return c;}
vec3 floor_(vec2 p,vec3 c,float d){c=mix(mix(C1,C3,.4)*.8,C0*.42,smoothstep(-.02,.34,d));vec3 w=mix(vec3(.96,.98,1.),C1,.2),lo=mix(C1,C0,.42)*.86;for(int i=0;i<4;i++){float f=float(i);float dk=1.-.2*f;c=clouds(c,vec2(p.x*(1.-.1*f)+f*.7+T*.01,p.y),-.12-.085*f,.42+.1*f,f*7.,mix(C0*.5,w,dk),mix(C0*.42,lo,dk));}return c;}
vec3 air(vec2 p){vec3 a=vec3(0);for(int i=0;i<4;i++){float f=float(i);vec2 q=p-vec2(mod(T*.07+f*.21+.4,1.)*A*1.2-A*.6,(.66+.07*f)*K+.03*sin(T*.5+f*2.));if(abs(q.x)<.1&&abs(q.y)<.08){float fl=.35+.65*(.5+.5*sin(T*3.+f*3.)),s=.03+.008*f,y=abs(q.x)*fl-q.x*q.x*fl*.5/s;a-=vec3(.55)*smoothstep(PX,-PX,max(abs(q.y-y)-s*.12*(1.-abs(q.x)/s),abs(q.x)-s));}}return a+specks(p,C3*.35,.3,.24,.8);}`
  },
  {
    id: 'castle',
    name: 'Castle fireworks',
    colors: pal([0.28, 0.12, 285], [0.85, 0.15, 82], [0.62, 0.18, 352], [0.97, 0.04, 85]),
    light: [0.9, 0.13, 78],
    sun: [-0.8, 0.34],
    mark: [0.5, 0, 1],
    span: [-0.44, 0.42, 1.08],
    code: `
#define THINGS
#define AIR
vec3 burst(vec2 k,vec2 at,float age,float seed){float r=(.2+.13*hs(seed+3.))*(1.-exp(-age*2.7));vec2 q=k-at+vec2(0.,.05*age*age);float d=length(q);if(d>r*1.25+.02)return vec3(0);float n=20.,a=atan(q.x,q.y)/6.28319*n+hs(seed)*n,i=floor(a),m=(fract(a)-.5)/n*6.28319*d,j=hs(i+seed*7.);float R=r*(.82+.18*j);
  vec3 col=hs(seed+1.)>.66?mix(C1,C3,.2):hs(seed+1.)>.33?mix(C2,C3,.15)*1.15:mix(C0,vec3(.45,.75,1.),.75);float fall=exp(-age*1.35)*smoothstep(0.,.12,age);float streak=exp(-pow(m*150.,2.))*smoothstep(R*.35,R,d)*smoothstep(R*1.04,R*.98,d);float tip=exp(-length(vec2(m,d-R))*120.)*(.6+.4*sin(T*9.+i*3.));return (col*(streak*1.25+.12*exp(-d*9.)*exp(-age*3.))+mix(col,vec3(1),.6)*tip*1.7)*fall;}
vec3 sky(vec2 p,vec2 k){vec3 c=grad(mix(GOLD,C2,.42)*.9,mix(C2,C0,.45)*.8,C0*.82,k.y/1.25);c*=.66+.36*exp(-abs(p.x-S.x)*.4);c+=mix(C3,vec3(1),.5)*stars(p,.07)*smoothstep(.5,.8,k.y);c=shine(c,p,.62,1.);c=mix(c,mix(C2,C1,.3)*.62,smoothstep(.5,.8,haze(k,1.,4.,4.))*smoothstep(.15,.4,k.y)*.4);
  for(int i=0;i<6;i++){float f=float(i),id=beat-f,age=ring[i];if(quiet>.5){age=fract(T*.24+f*.167)*2.6;id=floor(T*.24+f*.167)*6.+f;}if(age<2.6)c+=burst(k,vec2(-.95+1.95*hs(id+.5),.66+.42*hs(id+7.5)),age,id);}return c+trail(p,.5);}
float crest(float x){return HM*(ld(x).r*.6+ld(x).g*.36);}
float tower(vec2 q,float x,float w,float h,float r){q.x-=x;float d=bx(q-vec2(0.,h*.5),vec2(w,h*.5));d=min(d,bx(q-vec2(0.,h),vec2(w*1.25,.012)));vec2 t=q-vec2(0.,h+.01);return min(d,max(abs(t.x)-(w*1.35)*(1.-t.y/r),max(-t.y,t.y-r)));}
vec3 far(vec2 p,vec2 k,vec3 c){c=layer(c,p,hill(p.x,2.,3.),2.,mix(C0,C2,.4)*.6,mix(C0,C2,.5)*.62,.3);float s=MS*.92;vec2 q=(p-vec2(mark.x*K,.2*FS))/s;float hl=q.y-.1*(1.-q.x*q.x*2.6);vec3 hc=mix(C0,C2,.25)*.42;c=on(c,hc,max(hl,abs(q.x)-1.)*s);
  if(abs(q.x)<.62&&q.y<1.1){vec2 e=q-vec2(0.,.06);float d=bx(e-vec2(0.,.08),vec2(.42,.1));d=min(d,max(bx(e-vec2(0.,.19),vec2(.42,.014)),.018-abs(mod(e.x,.06)-.03)));d=min(d,tower(e,-.42,.045,.27,.15));d=min(d,tower(e,.42,.045,.27,.15));d=min(d,tower(e,-.2,.05,.4,.2));d=min(d,tower(e,.22,.042,.46,.19));d=min(d,tower(e,.0,.075,.56,.26));d=min(d,tower(e,.12,.026,.52,.16));
    float rf=smoothstep(.0,.02,e.y-.27)*0.;vec3 st=mix(mix(C0,C2,.55)*.66,mix(C1,C2,.35)*.92,smoothstep(.3,-.5,e.x-.2*e.y)*.7);{vec2 sb=vec2(e.x*30.,e.y*44.);sb.x+=.5*mod(floor(sb.y),2.);st*=.9+.1*h1(floor(sb))+.05*fine-.09*fine*step(.42,max(abs(fract(sb.x)-.5),abs(fract(sb.y)-.5)));}c=on(c,st,d*s);
    vec2 g=vec2(e.x*21.,e.y*13.),id=floor(g),z=abs(fract(g)-.5);float wn=step(z.x,.17)*step(z.y,.26)*step(.62,h1(id+4.))*step(d,-.012)*step(e.y,.56);c=mix(c,vec3(1.,.82,.42)*1.1,wn*fine);c+=vec3(1.,.7,.35)*.07*exp(-max(d,0.)*13.);
    vec2 fl=e-vec2(0.,.83);c=on(c,C0*.4,bx(fl-vec2(0.,.03),vec2(.0035,.04))*s);float wv=.012*sin(fl.x*38.-T*3.);c=on(c,mix(C2,vec3(1.,.3,.35),.4),max(abs(fl.y-.052-wv*fl.x*8.)-.019*(1.-fl.x*6.),max(-fl.x,fl.x-.12))*s);}
  return layer(c,p,hill(p.x,0.,3.)*.72,0.,mix(C0,C2,.25)*.42,C0*.4,.16);}
/* Houses with lit windows. */
vec3 things(vec2 p,vec3 c){float b=.17;for(int i=-1;i<=1;i++){vec3 a=foot((floor(p.x/b)+float(i)+.5)*b,b,2.);if(a.z<.36)continue;float s=.05+.03*fract(a.z*7.),lt=mix(.4+.6*step(p.x,S.x),.9,quiet);vec2 q=(p-vec2(a.x,a.y-.02))/s;if(abs(q.x)>1.2||q.y>2.)continue;c=on(c,mix(C0,C2,.42)*.62*lt,bx(q-vec2(0.,.4),vec2(.62,.5))*s);c=on(c,mix(C2,C0,.4)*.8*lt,max(q.y-1.55+abs(q.x)*.85,.86-q.y)*s);c=on(c,vec3(1.,.8,.4)*mix(.35,1.1,lt),min(bx(q-vec2(-.26,.42),vec2(.13,.17)),bx(q-vec2(.26,.42),vec2(.13,.17)))*s);}return c;}
vec3 air(vec2 p){vec3 a=vec3(0);for(int i=0;i<3;i++){float f=float(i),sc=5.5+f*2.5;vec2 q=p*sc;q.y+=T*(.34+.12*f);q.x+=.3*sin(T*.7+q.y*1.3+f);vec2 id=floor(q),e=fract(q)-.5;float r=h1(id+f*23.);if(r<.76)continue;e-=(vec2(h1(id+3.),h1(id+7.))-.5)*.5;e*=rot(T*(r-.5)*5.+r*40.);float fl=.25+.75*abs(cos(T*2.4*r+r*30.));vec3 col=r>.94?C1:r>.88?C2*1.2:r>.82?C3:vec3(.4,.75,1.);a+=col*smoothstep(.02,-.01,bx(e,vec2(.052,.03*fl)))*.72;}return a*fine;}`
  },
  {
    id: 'forest',
    name: 'Glowing forest',
    colors: pal([0.23, 0.06, 195], [0.82, 0.15, 172], [0.56, 0.17, 305], [0.96, 0.05, 165]),
    light: [0.86, 0.12, 172],
    sun: [-0.55, 0.95],
    mark: [0.5, 0, 1],
    span: [-0.52, 0.52, 0.98],
    code: `
#define THINGS
#define AIR
#define MIST .3
vec3 sky(vec2 p,vec2 k){vec3 c=grad(mix(C1,C0,.42)*.82,mix(C0,C1,.34)*.74,C0*.72,k.y/1.25);c=shine(c,p,.62,0.);float a=(k.x-.5)/(1.9-k.y),r=ns(vec2(a*8.+T*.03,1.))*ns(vec2(a*19.-T*.03,4.));c+=mix(C1,C3,.45)*smoothstep(.16,.62,r)*smoothstep(-.1,1.1,k.y)*(.3+.2*mid);
  for(int i=2;i>=0;i--){float f=float(i),b=(.36-.07*f)*FS;vec3 t=mix(mix(C0,C1,.34)*.62,C0*.36,1.-f*.42);for(int j=-1;j<=1;j++){float n=floor(p.x/b)+float(j),r1=hs(n+f*37.);if(r1<.24)continue;float w=(.042-.009*f)*FS*(.7+.7*r1),cx=(n+.5+.5*(hs(n+f*11.)-.5))*b+.05*FS*sin(p.y*1.1/FS+r1*20.);w+=.05*FS*exp(-p.y*5./FS);float d=abs(p.x-cx)-w;vec3 h=t*(.86+.2*ns(vec2((p.x-cx)*50./FS,p.y*2.5)))+C1*.12*smoothstep(-.35*w,-w,p.x-cx)*(1.-f*.3);c=on(c,h,d);}
    c=mix(c,mix(C1,C0,.35)*.62,(.2+.12*f)*exp(-p.y*2.1/FS));}
  float cn=fbm(vec2(k.x*4.,k.y*5.)+3.);c=mix(c,C0*.3,smoothstep(.0,.2,cn*.6+k.y-1.16)*.94);return c+trail(p,1.1);}
float crest(float x){return HM*ld(x).r;}
vec3 far(vec2 p,vec2 k,vec3 c){float s=MS*.92;vec2 q=(p-vec2(mark.x*K,.24*FS+.24*s))/s;float d=length(q);c+=mix(C1,C2,.3)*.46*exp(-max(d-.24,0.)*5.);if(d<.42&&q.y>-.4){float a=atan(q.y,q.x),sw=.5+.5*sin(a*3.+d*34.-T*1.3),sw2=.5+.5*sin(a*2.-d*22.+T*.9);vec3 in_=mix(mix(C2,C1,sw),C3,.5*sw2*sw+.4*exp(-d*9.));c=mix(c,in_*(.62+.42*exp(-d*4.)+.2*bass),smoothstep(.262,.25,d));
      float n=13.,i=floor(a/6.28319*n),f=fract(a/6.28319*n)-.5,rr=.295+.012*(hs(i+3.)-.5);float st=max(abs(d-rr)-.045-.008*hs(i),abs(f)/n*6.28319*d*1.-.0635);st+=.006;vec3 h=mix(C0*.42,mix(C0,C1,.45)*.8,smoothstep(.02,-.05,d-rr)+.3*ns(q*24.));c=on(c,h,st*s);float ru=length(vec2(abs(f)/n*6.28319*d,d-rr))-.011;c+=mix(C1,C3,.4)*(smoothstep(.006,-.004,ru)+.3*exp(-max(ru,0.)*70.))*(.4+.9*spec(.1+.5*fract(i*.31)));}
  c=on(c,C0*.33,max(q.y+.21-.03*ns(vec2(q.x*20.,1.)),abs(q.x)-.44+.6*(q.y+.24))*s);return layer(c,p,hill(p.x,0.,7.)*.8,0.,mix(C0,C1,.2)*.4,C0*.4,.4);}
/* Mushrooms that light up as the song passes them. */
vec3 things(vec2 p,vec3 c){float b=.125;for(int i=-1;i<=1;i++){vec3 a=foot((floor(p.x/b)+float(i)+.5)*b,b,4.);if(a.z<.3)continue;float s=.045+.062*fract(a.z*11.),lt=mix(.22+.78*step(a.x,S.x),1.,quiet)*(.8+.35*spec(.08+.5*fract(a.z*5.)));vec2 q=(p-vec2(a.x,a.y-.02))/s;vec3 col=fract(a.z*23.)>.45?C1:mix(C2,C3,.2)*1.15;c+=col*.3*lt*exp(-length(q-vec2(0.,1.))*1.7);if(abs(q.x)>1.4||q.y>2.)continue;q.x-=.12*q.y*(a.z-.6)*3.;c=on(c,mix(C3,col,.4)*(.36+.4*lt)*(.55+.4*q.y),(abs(q.x)-.13+.03*q.y)*s+step(1.05,q.y)*9.+step(q.y,0.)*9.);float cp=max(ell(q-vec2(0.,.95),vec2(.8,.72)),.95-q.y);vec3 h=mix(col*.5,mix(col,C3,.45),smoothstep(.9,1.7,q.y))*(.35+.85*lt);h=mix(h,C3*(.4+.7*lt),smoothstep(.13,.08,min(length((q-vec2(-.3,1.2))*vec2(1.,1.3)),min(length((q-vec2(.25,1.36))*vec2(1.,1.3)),length((q-vec2(.45,1.08))*vec2(1.,1.3))))));c=on(c,h,cp*s);}return c;}
vec3 air(vec2 p){return specks(p,mix(C1,vec3(1.,.95,.5),.45)*.85,.3,.34,1.2);}`
  },
  {
    id: 'redmoon',
    name: 'Red moon',
    colors: pal([0.19, 0.05, 18], [0.64, 0.2, 26], [0.42, 0.12, 5], [0.94, 0.05, 45]),
    light: [0.7, 0.2, 28],
    sun: [-0.6, 0.6],
    mark: [0.42, 0.72, 1],
    span: [-0.5, 0.6, 1.1],
    code: `
#define THINGS
#define AIR
#define MIST .34
vec3 sky(vec2 p,vec2 k){vec3 c=grad(mix(C2,C1,.4)*.74,mix(C0,C2,.6)*.66,C0*.5,k.y/1.25);vec2 q=k-mark.xy;float d=length(q),R=.31;c+=C1*(.5*exp(-max(d-R,0.)*4.2)+.16*exp(-max(d-R,0.)*1.3));float cr=fbm(q*7.+2.),c2=fbm(q*15.+9.);vec3 m=mix(C1*.92,mix(C1,C3,.5),smoothstep(.3,.7,cr)*.8+.2*c2);m*=1.-.5*pow(d/R,3.);m*=.82+.3*smoothstep(.3,-.3,q.x+q.y*.4);c=mix(c,m*1.12,smoothstep(PX/K*1.4,-PX/K*1.4,d-R));c=shine(c,p,.5,0.);
  float h=haze(k,1.1,6.5,6.);c=mix(c,C0*.34+C1*.1*exp(-d*2.),smoothstep(.47,.66,h)*smoothstep(.22,.42,k.y)*smoothstep(1.2,.86,k.y)*.9);return c+trail(p,.7);}
float crest(float x){return HM*(ld(x).r*.4+ld(x).g*.56);}
float bare(vec2 q,float seed){float d=9.,w=.034,l=.34;q.x+=.035*sin(q.y*7.+seed)+.05*q.y*sin(seed*5.);for(int i=0;i<6;i++){d=min(d,max(abs(q.x)-w*(1.-.4*clamp(q.y/l,0.,1.)),max(-q.y-.012,q.y-l)));q.y-=l*(.8+.1*sin(seed*9.+float(i)));float a=.52+.16*sin(seed*3.+float(i)*2.4);q=vec2(abs(q.x),q.y)*rot(a);l*=.74;w*=.62;}return d;}
vec3 far(vec2 p,vec2 k,vec3 c){for(int i=2;i>=1;i--){float f=float(i);c=layer(c,p,hill(p.x,f,9.),f,mix(C0,C2,.3)*.5,mix(C0,C2,.45)*.52,.42);}
  vec2 m=mark.xy*K;for(int i=0;i<5;i++){float f=float(i);vec2 q=p-m-K*vec2(-.3+.17*f+.05*sin(T*.13+f*2.)+.02*T*0.,.02+.1*sin(f*2.4)+.018*sin(T*.4+f));float s=(.05+.018*hs(f))*K*.6;if(abs(q.x)<s*1.2&&abs(q.y)<s*1.2){float fl=.25+.75*(.5+.5*sin(T*(2.6+.4*f)+f*2.)),y=abs(q.x)*fl-q.x*q.x*fl*.6/s;c=on(c,C0*.22,max(abs(q.y-y)-s*.15*(1.-abs(q.x)/s),abs(q.x)-s));c=on(c,C0*.22,ell(q,vec2(s*.12,s*.2)));}}
  float x=(mark.x+.34)*K,s=MS*.72;c=on(c,C0*.24,bare((p-vec2(x,hill(x,1.,9.)-.05))/s,2.)*s);return layer(c,p,hill(p.x,0.,9.)*.8,0.,C0*.42,C0*.36,.34);}
vec3 things(vec2 p,vec3 c){float b=.56;for(int i=-1;i<=1;i++){vec3 a=foot((floor(p.x/b)+float(i)+.5)*b,b,5.);if(a.z<.3)continue;float s=.26+.16*fract(a.z*7.);vec2 q=(p-vec2(a.x,a.y-.02))/s;if(abs(q.x)>1.1||q.y>1.5||q.y<-.1)continue;c=on(c,mix(C0*.3,mix(C0,C1,.4)*.55,step(p.x,S.x)*(1.-quiet)),bare(q,a.z*13.)*s);}return c;}
vec3 air(vec2 p){return specks(vec2(p.x+T*.05,p.y),mix(C1,C3,.2)*.5,-.4,.3,1.);}`
  },
  {
    id: 'desert',
    name: 'Quiet desert',
    colors: pal([0.36, 0.09, 40], [0.83, 0.13, 72], [0.72, 0.1, 205], [0.98, 0.04, 88]),
    light: [0.97, 0.09, 88],
    sun: [-0.62, 0.9],
    mark: [0.5, 0, 1],
    span: [-0.21, 0.2, 0.85],
    code: `
#define ORB .11
#define MOON 0.
#define MIRROR 0.
#define MIST .0
#define GROUND
#define THINGS
#define FLOOR
#define AIR
vec3 sky(vec2 p,vec2 k){vec3 c=grad(mix(C3,C1,.45),mix(C2,C3,.35),mix(C2,C0,.18)*.86,k.y/1.25);c=shine(c,p,.66,0.);c=mix(c,vec3(1),smoothstep(.56,.8,haze(k,1.,7.,3.))*smoothstep(.45,.7,k.y)*.5);return c+trail(p,.3);}
float mesa(float x,float f){x/=FS;float n=ns(vec2(x*(1.5-.35*f)+f*7.3,f));return FS*(.16+.06*f+(.22+.08*f)*smoothstep(.5,.56,n)+.09*smoothstep(.66,.7,n)+.02*ns(vec2(x*9.,f)));}
vec3 far(vec2 p,vec2 k,vec3 c){for(int i=2;i>=0;i--){float f=float(i),y=mesa(p.x,f);vec3 h=mix(vec3(.78,.4,.24),C1,.22)*(.72+.3*step(.5,fract((y*.0+p.y)*15./FS+.35*ns(vec2(p.x*3.,f))))+.2*ns(vec2(p.x*22./FS,1.)));h=mix(h,mix(C3,C2,.35)*.95,.2+.26*f);c=on(c,h,p.y-y);}
  float s=MS*.98,x=mark.x*K;float y=FS*.2+.03*sin(p.x*1.7);c=on(c,mix(C1,vec3(.92,.58,.32),.35)*(.86+.1*sin(p.y*70./FS+4.*ns(p*3.))),p.y-y);vec2 q=(p-vec2(x,FS*.17))/s;if(abs(q.x)<.4&&q.y<1.){float d=seg(q,vec2(0.,-.1),vec2(0.,.6))-.062;float a=min(seg(q,vec2(0.,.27),vec2(-.13,.27)),seg(q,vec2(-.17,.31),vec2(-.17,.47)))-.041;a=min(a,length(max(abs(q-vec2(-.13,.31))-0.,0.))-.0+9.);a=sm(a,seg(q,vec2(-.13,.27),vec2(-.17,.31))-.041,.01);float b=min(seg(q,vec2(0.,.37),vec2(.12,.37)),seg(q,vec2(.155,.405),vec2(.155,.56)))-.037;b=sm(b,seg(q,vec2(.12,.37),vec2(.155,.405))-.037,.01);d=min(d,min(a,b));
    float lx=q.x-(q.x<-.1?-.17:q.x>.1?.155:0.);vec3 g=mix(vec3(.16,.42,.26),vec3(.46,.74,.36),smoothstep(.06,-.06,lx))*(.8+.26*sin(lx*190.));c=on(c,g,d*s);c=on(c,vec3(1.,.45,.6),(length((q-vec2(.0,.672))*vec2(1.,1.3))-.03)*s);c=on(c,vec3(1.,.8,.4),(length(q-vec2(.0,.678))-.012)*s);}return c;}
float crest(float x){vec4 l=ld(x);return HM*(l.g*.93+l.r*.05);}
vec3 ground(vec2 p,float y,float dn,vec4 l,float done,vec3 t,float bar,float nr){float b=bars(p,l,bar),r=sin(dn*88.+5.*ns(p*vec2(3.,5.))+p.x*3.);vec3 sd=mix(C1,vec3(1.,.8,.5),.4)*(.82+.07*r)*(.72+.34*exp(-dn*6.));vec3 lit=mix(sd,t,.42*(1.-quiet))*(.86+.26*b);vec3 dk=mix(sd*.46,C0*.7,.35)*(.9+.28*b);return mix(dk,lit,quiet>.5?1.:done);}
/* A tumbleweed rolls by. Nobody says anything. */
vec3 things(vec2 p,vec3 c){float w=A*1.25,x=mod(T*.17+.3*w,w)-w*.5,R=.075,y=HM*ld(x).g+R*.86+.05*abs(sin(T*1.7));vec2 q=p-vec2(x,y);float d=length(q);c=mix(c,C0*.5,.4*smoothstep(.09,.0,abs(p.x-x))*smoothstep(.02,.0,abs(p.y-HM*ld(p.x).g+.01)));if(d<R*1.1){q*=rot(-T*2.3);float a=atan(q.y,q.x),n=0.;for(int i=0;i<4;i++){float f=float(i);vec2 e=q*rot(f*.8);e.y*=1.+.75*f*.5;n=max(n,smoothstep(.0075,.001,abs(length(e)-R*(.94-.13*f)*(.92+.08*sin(a*5.+f*2.)))));n=max(n,smoothstep(.005,.0,abs(e.x-.4*e.y*sin(f*2.+a))-.0)*step(d,R));}c=mix(c,mix(vec3(.5,.32,.16),C1,.12)*(.75+4.*q.y),n*step(d,R*1.05)*.95);}
  float b=.33;for(int i=-1;i<=1;i++){vec3 a=foot((floor(p.x/b)+float(i)+.5)*b,b,8.);if(a.z<.45)continue;float s=.05+.05*fract(a.z*7.),lt=mix(.5+.5*step(p.x,S.x),1.,quiet);vec2 e=(p-vec2(a.x,a.y-.01))/s;if(abs(e.x)>1.4||e.y>1.8)continue;float g=a.z>.72?min(seg(e,vec2(0.,0.),vec2(0.,1.2))-.17,min(seg(e,vec2(0.,.45),vec2(.42,.55)),seg(e,vec2(.42,.55),vec2(.42,.95)))-.12):ell(e-vec2(0.,.05),vec2(.7,.36));vec3 col=a.z>.72?mix(vec3(.2,.48,.3),vec3(.45,.72,.38),smoothstep(.1,-.1,e.x)):mix(vec3(.62,.36,.24),C1,.3)*(.7+.5*e.y);c=on(c,col*lt,g*s);}return c;}
vec3 floor_(vec2 p,vec3 c,float d){float r=sin(d*120./(1.+d*4.)+6.*ns(p*vec2(3.,6.)));return mix(mix(C1,vec3(.9,.6,.36),.4)*(.5+.05*r),C0*.32,smoothstep(.0,.26,d));}
vec3 air(vec2 p){return specks(vec2(p.x-T*.1,p.y),C3*.28,.05,.24,.8);}`
  },
  {
    id: 'launch',
    name: 'Launch pad',
    colors: pal([0.26, 0.08, 268], [0.79, 0.15, 55], [0.58, 0.13, 258], [0.97, 0.03, 70]),
    light: [0.88, 0.13, 65],
    sun: [-0.66, 0.44],
    mark: [0.5, 0, 1],
    span: [-0.5, 0.5, 1.12],
    code: `
#define ORB .095
#define MOON 0.
vec3 sky(vec2 p,vec2 k){vec3 c=grad(mix(C1,GOLD,.3)*.88,mix(C1,C2,.62)*.62,C0*.76,k.y/1.25);c*=.64+.42*exp(-abs(p.x-S.x)*.4);c+=mix(C3,vec3(1),.5)*stars(p,.09)*smoothstep(.55,.9,k.y);c=shine(c,p,.8,1.);c=mix(c,mix(C1,C3,.3)*.64,smoothstep(.48,.78,haze(k,1.1,4.6,2.))*smoothstep(.15,.4,k.y)*.5);return c+trail(p,.6);}
float crest(float x){return HM*ld(x).r;}
/* The rocket waits with more and more steam, and leaves as the song ends. */
vec3 far(vec2 p,vec2 k,vec3 c){c=layer(c,p,hill(p.x,2.,6.)*.7,2.,mix(C0,C2,.4)*.5,mix(C0,C1,.4)*.55,.35);float s=MS*1.12,go=mix(prog,.62,quiet),up=cover*1.7*pow(smoothstep(.94,1.,prog),2.);vec2 q=(p-vec2(mark.x*K,.13*FS))/s;
  for(int i=0;i<2;i++){float sd=float(i)*2.-1.;vec2 b=q-vec2(.56*sd,.02);float an=atan(-b.x*sd,b.y)-.6-.05*sin(T*.3+sd);c+=mix(SL,vec3(1),.5)*exp(-pow(an*10.,2.))*exp(-length(b)*1.6)*step(0.,b.y)*.34;}
  if(abs(q.x)<.95&&q.y>-.3){vec2 g=q-vec2(-.215,0.);float w=.052,cy=fract(g.y/.1),v=abs(cy*2.-1.),lat=min(abs(abs(g.x)-w)-.006,min(abs(abs(g.x)/w-v)*w*.72-.004,(.5-abs(cy-.5))*.1-.0035));lat=max(lat,max(abs(g.x)-w-.006,g.y-.8));lat=min(lat,min(bx(g-vec2(.1,.58),vec2(.055,.009)),bx(g-vec2(.09,.34),vec2(.05,.009))));lat=min(lat,bx(g-vec2(0.,.86),vec2(.004,.07)));
    c=on(c,mix(C0*.5,vec3(.8,.3,.2),.5)*(.8+.4*smoothstep(.06,-.06,g.x)),lat*s);c+=vec3(1.,.22,.15)*exp(-length(g-vec2(0.,.94))*42.)*(.55+.45*sin(T*1.6));
    vec2 r=q-vec2(0.,.05+up);float bw=.058,u=r.x/bw,bo=max(abs(r.x)-(r.y<.56?bw:bw*sqrt(max(0.,1.-pow((r.y-.56)/.21,1.8)))),max(-r.y,r.y-.77));vec2 e=vec2(abs(r.x)-.086,r.y);float bt=max(abs(e.x)-(e.y<.34?.027:.027*sqrt(max(0.,1.-pow((e.y-.34)/.1,1.8)))),max(-e.y,e.y-.44));float fn=max(max(e.x-.09*(1.-e.y/.17),-e.x),max(-e.y-.02,e.y-.17));
    vec3 red=mix(vec3(.93,.25,.2),C1,.25),wh=vec3(.98,.97,.95);c=on(c,red*(.62+.4*step(r.x,0.)),fn*s);float sb=.5+.5*sqrt(max(0.,1.-pow(e.x/.027,2.)))-.22*r.x/.1;c=on(c,mix(wh,red,step(.3,e.y))*sb,bt*s);float sh=.5+.52*sqrt(max(0.,1.-u*u))-.24*u;vec3 col=mix(wh,red,max(step(.575,r.y),step(abs(r.y-.13),.035)));col=mix(col,C0*.7,step(abs(r.y-.4),.006));c=on(c,col*sh,bo*s);
    c=on(c,C0*.6,(length(r-vec2(0.,.49))-.026)*s);c=on(c,mix(C2,C3,.5),(length(r-vec2(0.,.49))-.019)*s);
    vec2 f=r;f.y=-f.y;float fl=smoothstep(0.,.02,f.y)*exp(-f.y*(5.-2.*min(up,1.)))*smoothstep(.075*(1.+f.y),0.,abs(f.x))*(smoothstep(.0,.02,up)+.0);c+=(mix(vec3(1.,.95,.7),vec3(1.,.55,.15),clamp(f.y*4.,0.,1.))*1.8)*fl*(.8+.2*ns(vec2(f.x*30.,f.y*20.+T*9.)));
    float mw=fbm(q*6.+T*.03)*.9,m=mix(fbm(vec2(q.x*4.2+T*.12,q.y*5.-T*.2)+mw),fbm(vec2(q.x*4.2-T*.12+9.,q.y*5.-T*.2)+mw),smoothstep(-.14,.14,q.x)),hg=(.07+.3*go*go+.25*min(up,1.))*exp(-q.x*q.x*(6.-3.*go)),sk=smoothstep(.09,-.05,q.y-hg-(m-.5)*.34*(.35+go)),lt=clamp(m*1.7-.35+.3*q.y/(hg+.05),0.,1.);vec3 sc=mix(mix(C0,C1,.45)*.62,mix(SL,vec3(1),.6),lt);sc=mix(sc,vec3(1.,.66,.3),exp(-length(q-vec2(0.,.03))*8.)*(.3*go+min(up*4.,.7)));c=mix(c,sc,sk*.96*smoothstep(.95,.7,abs(q.x)));}
  return layer(c,p,hill(p.x,0.,6.)*.62,0.,mix(C0,C1,.2)*.42,C0*.38,.2);}`
  },
  {
    id: 'balloons',
    name: 'Balloon meadow',
    colors: pal([0.36, 0.11, 260], [0.8, 0.14, 0], [0.72, 0.12, 238], [0.98, 0.03, 90]),
    light: [0.98, 0.05, 95],
    sun: [-0.74, 0.9],
    mark: [0.42, 0.86, 1],
    span: [-0.36, 0.36, 0, 0.8],
    code: `
#define ORB .1
#define MOON 0.
#define MIST 0.
#define GROUND
#define THINGS
vec3 sky(vec2 p,vec2 k){vec3 c=grad(mix(C3,C1,.36),mix(C2,C3,.36),mix(C2,C0,.36),k.y/1.25);c=shine(c,p,.5,0.);float u=(length(k-vec2(-.34,-.62))-1.06)/.16;if(u>0.&&u<1.){vec3 rb=clamp(abs(mod(.8*(1.-u)*6.+vec3(0.,4.,2.),6.)-3.)-1.,0.,1.);c=mix(c,mix(rb,vec3(1),.25),.5*smoothstep(0.,.2,u)*smoothstep(1.,.8,u)*smoothstep(1.35,.5,k.y));}
  vec3 lo=mix(C2,C1,.45)*1.02;c=clouds(c,k,.7,.66,31.,vec3(1),lo);return clouds(c,k,.3,.42,12.,vec3(1),lo)+trail(p,.3);}
vec3 loon(vec3 c,vec2 q,float s,vec3 a,vec3 b,float seed){q.y-=.05*sin(T*.4+seed);q.x-=.04*sin(T*.27+seed*2.);if(abs(q.x)>.6||q.y>.6||q.y<-1.1)return c;float t=clamp(-q.y/.74,0.,1.),w=q.y>0.?sqrt(max(0.,.25-q.y*q.y)):.09+.41*pow(max(cos(t*1.5708),0.),.8),d=max(max(abs(q.x)-w,-q.y-.74)*(q.y>0.?.7:.9),q.y-.5),u=asin(clamp(q.x/max(w,.001),-1.,1.))/1.5708;
  float n=mod(floor((u+1.)*4.5),3.);vec3 h=n<.5?a:n<1.5?vec3(1.,.98,.94):b;h=mix(h,b*.9,smoothstep(.02,-.0,abs(q.y+.13)-.055)*step(.5,1.));h*=.74+.34*smoothstep(.55,-.5,q.x-q.y*.55)+.06*cos(u*28.);h=mix(h,SL,.25*smoothstep(.34,.0,length(q-vec2(-.2,.22))));
  c=on(c,vec3(.45,.3,.22)*.8,(min(seg(vec2(abs(q.x),q.y),vec2(.075,-.74),vec2(.06,-.93)),9.)-.005)*s);c+=vec3(1.,.6,.2)*exp(-length(q-vec2(0.,-.8))*22.)*(.3+.6*mid);c=on(c,h,d*s);vec2 e=q-vec2(0.,-.99);return on(c,mix(vec3(.62,.4,.22),vec3(.42,.25,.14),step(.5,fract(e.y*26.)))*(.9-.8*e.x),(bx(e,vec2(.062,.05))-.012)*s);}
vec3 far(vec2 p,vec2 k,vec3 c){vec2 m=mark.xy*K;vec3 g=vec3(.45,.78,.36);vec3 sun1=vec3(1.,.78,.2);
  c=loon(c,(p-m-K*vec2(-.62,.06))/(MS*.22),MS*.22,mix(C2,vec3(.2,.5,1.),.4),sun1,1.);c=loon(c,(p-m-K*vec2(.52,-.04))/(MS*.27),MS*.27,vec3(.5,.36,.86),mix(C1,vec3(1),.2),4.);c=loon(c,(p-m-K*vec2(-.95,-.28))/(MS*.15),MS*.15,vec3(1.,.5,.26),mix(C2,C3,.2),7.);
  c=on(c,mix(g,C2,.5),p.y-hill(p.x,2.,5.)*.62);c=on(c,mix(g,C2,.26)*1.02,p.y-hill(p.x,1.,5.)*.74);return loon(c,(p-m)/(MS*.5),MS*.5,mix(C1,vec3(1.,.25,.4),.45),sun1,2.);}
float crest(float x){vec4 l=ld(x);return HM*(l.g*.9+l.r*.08);}
vec3 bloom_(float r){return r<.25?vec3(1.,.98,.95):r<.5?vec3(1.,.82,.25):r<.75?mix(C1,vec3(1.,.4,.6),.5):vec3(.68,.5,.96);}
vec3 ground(vec2 p,float y,float dn,vec4 l,float done,vec3 t,float bar,float nr){float b=bars(p,l,bar);vec3 g=mix(vec3(.24,.56,.25),vec3(.62,.86,.36),exp(-dn*5.))*(.93+.12*ns(p*vec2(60.,26.)));vec3 lit=mix(g,t,.34*(1.-quiet))*(.88+.24*b),dk=mix(g*.4,C0*.6,.35)*(.9+.3*b);vec3 c=mix(dk,lit,quiet>.5?1.:done);
  for(int i=0;i<2;i++){float f=float(i);vec2 q=p*(26.-f*9.),id=floor(q),e=fract(q)-.5;float r=h1(id+f*9.);if(r<.55)continue;e-=(vec2(h1(id+3.),h1(id+6.))-.5)*.5;float a=atan(e.y,e.x),d=length(e)-.17*(.75+.25*cos(a*5.+r*9.));vec3 fc=bloom_(fract(r*17.))*mix(.5,1.,quiet>.5?1.:done);c=mix(c,fc,smoothstep(.05,-.03,d)*smoothstep(.02,.06,dn)*mix(.55,1.,fine));c=mix(c,vec3(1.,.75,.2)*mix(.5,1.,done),smoothstep(.07,.03,length(e))*smoothstep(.02,.06,dn));}return c;}
vec3 things(vec2 p,vec3 c){float b=.082;for(int i=-1;i<=1;i++){vec3 a=foot((floor(p.x/b)+float(i)+.5)*b,b,3.);if(a.z<.2)continue;float s=.045+.04*fract(a.z*7.),lt=mix(.5+.5*step(p.x,S.x),1.,quiet);vec2 q=(p-vec2(a.x,a.y-.012))/s;q.x-=.09*sin(T*.9+a.x*7.)*q.y*q.y*.6;if(abs(q.x)>.8||q.y>2.)continue;c=on(c,vec3(.22,.56,.24)*lt,(min(max(abs(q.x)-.045,max(-q.y,q.y-1.1)),ell((q-vec2(.17,.45))*rot(-.7),vec2(.2,.08))))*s);vec2 e=q-vec2(0.,1.2);float an=atan(e.y,e.x),d=length(e)-.34*(.72+.28*cos(an*6.));c=on(c,bloom_(fract(a.z*23.))*lt*(.84+.4*e.y),d*s);c=on(c,vec3(1.,.74,.2)*lt,(length(e)-.11)*s);}return c;}`
  },
  {
    id: 'neon',
    name: 'Neon grid',
    colors: pal([0.2, 0.1, 295], [0.72, 0.24, 350], [0.62, 0.19, 265], [0.95, 0.06, 200]),
    light: [0.86, 0.13, 350],
    sun: [-0.7, 0.86],
    mark: [0.42, 0.46, 1],
    span: [-0.5, 0.5, 0.95],
    code: `
#define RIM 1.7
#define MIST .1
#define GROUND
#define FLOOR
vec3 sky(vec2 p,vec2 k){vec3 c=grad(mix(C1,C2,.35)*.78,mix(C2,C0,.35)*.58,C0*.62,k.y/1.25);c+=mix(C3,vec3(1),.5)*stars(p,.11)*smoothstep(.35,.7,k.y);c=shine(c,p,.6,0.);vec2 m=k-mark.xy;float d=length(m),R=.43,v=(m.y+R)/(2.*R),e=PX/K*1.3;c+=C1*(.46*exp(-max(d-R,0.)*4.5)+.16*exp(-max(d-R,0.)*1.3))*(.9+.25*bass);
  float ln=abs(fract(v*9.-T*.07)-.5)-.5*clamp(.66-v,0.,.6)*1.25,on_=v>.66?1.:smoothstep(-e*4.,e*4.,ln);vec3 su=mix(mix(C1,vec3(1.,.15,.5),.4),vec3(1.,.88,.4),smoothstep(.28,.95,v));return mix(c,su,smoothstep(e,-e,d-R)*on_)+trail(p,1.);}
float crest(float x){float b=.052,i=floor(x/b),f=abs(fract(x/b)-.5);return f>.4?.012:HM*max(ld((i+.5)*b).r,.04);}
vec3 wire(vec3 c,vec2 p,float y,float f){float dn=y-p.y,a=(.085+.02*f)*FS,w=1.6*PX;vec2 g=vec2(p.x+.35*dn*sin(p.x*3.+f),dn);float gx=(.5-abs(fract(g.x/a)-.5))*a,gy=(.5-abs(fract(g.y/a*1.35)-.5))*a/1.35;float l=max(smoothstep(w,0.,gx),smoothstep(w,0.,gy));vec3 n=mix(C2,C3,.3);vec3 h=C0*.32+n*l*(.42-.12*f)*exp(-dn*2.2)+n*.2*exp(-dn*9.);h+=mix(n,C3,.4)*smoothstep(3.*PX,0.,dn);return on(c,h,p.y-y);}
vec3 far(vec2 p,vec2 k,vec3 c){c=wire(c,p,crag(p.x,1.6,3.)*(.35+.65*smoothstep(.1,.8,abs(p.x/K-mark.x))),1.);return wire(c,p,crag(p.x,.3,6.)*(.4+.6*smoothstep(.0,.7,abs(p.x/K-mark.x))),0.);}
vec3 ground(vec2 p,float y,float dn,vec4 l,float done,vec3 t,float bar,float nr){float b=.052,st=smoothstep(.12,.2,abs(fract(p.y/.019)-.5));float v=p.y/HM;vec3 hot=mix(mix(C2,C1,smoothstep(.0,.45,v)),mix(C1,vec3(1.,.85,.4),.6),smoothstep(.45,.95,v));hot=mix(hot,t,.35*(1.-quiet));vec3 lit=hot*(.3+.62*mix(1.,st,fine))*(.75+.4*exp(-dn*9.)),dk=mix(C0,C2,.35)*(.34+.36*mix(1.,st,fine));return mix(dk,lit,mix(done,.92,quiet));}
vec3 floor_(vec2 p,vec3 c,float d){float z=1./(d+.03),u=p.x*z*.17,w=z*.34+T*.55,a=abs(fract(u)-.5),b=abs(fract(w)-.5),wu=z*.17*PX*1.2+.006,ww=z*z*.34*PX*1.2+.012;float l=max(smoothstep(.5-wu*1.5,.5-wu*.4,a)*smoothstep(.45,.1,wu),smoothstep(.5-ww*1.5,.5-ww*.4,b)*smoothstep(.45,.1,ww));vec3 n=mix(C1,C2,.35);return c*mix(.5,.16,smoothstep(0.,.25,d))+C0*.12+n*(l*.72+.16*exp(-d*20.))*exp(-d*2.4);}`
  },
  {
    id: 'lotus',
    name: 'Lotus pond',
    colors: pal([0.29, 0.07, 288], [0.82, 0.09, 335], [0.62, 0.1, 275], [0.97, 0.03, 320]),
    light: [0.93, 0.05, 330],
    sun: [-0.62, 0.8],
    mark: [0.34, 0.62, 1],
    span: [-0.5, 0.6, 1.1],
    code: `
#define MIST .4
#define FLOOR
#define AIR
vec3 sky(vec2 p,vec2 k){vec3 c=grad(mix(C1,C3,.2)*.82,mix(C2,C1,.4)*.7,mix(C0,C2,.42)*.72,k.y/1.25);c+=mix(C3,vec3(1),.5)*stars(p,.07)*smoothstep(.6,1.,k.y);vec2 m=k-mark.xy;float d=length(m),R=.33,e=PX/K*1.4;c+=mix(C3,C1,.35)*(.34*exp(-max(d-R,0.)*4.)+.14*exp(-max(d-R,0.)*1.2));float cr=smoothstep(.35,.7,fbm(m*5.5+4.));c=mix(c,mix(C3,C1,.1+.16*cr)*(1.-.22*pow(d/R,4.)),smoothstep(e,-e,d-R)*.96);c=shine(c,p,.45,0.);
  return mix(c,mix(C1,C2,.45)*.72,smoothstep(.46,.7,haze(k,1.,7.,4.))*smoothstep(.2,.42,k.y)*smoothstep(1.1,.7,k.y)*.7)+trail(p,.9);}
float crest(float x){return HM*(ld(x).g*.7+ld(x).r*.24);}
vec3 far(vec2 p,vec2 k,vec3 c){for(int i=2;i>=0;i--){float f=float(i);c=layer(c,p,hill(p.x,f,12.)*(1.-.1*f),f,mix(C0,C2,.4)*.52,mix(C0,C1,.45)*.6,.62);}
  float s=MS*.96;vec2 q=(p-vec2((mark.x+.56)*K,.1*FS))/s;if(abs(q.x)<.74&&q.y<1.05&&q.y>-.1){vec3 ink=C0*.34;vec2 t=q;t.x+=.05*sin(q.y*5.)-.03;c=on(c,ink*.8,min(taper(t,.055,.03,.7),min(seg(t,vec2(0.,.52),vec2(-.24,.78))-.017,seg(t,vec2(0.,.58),vec2(.22,.82))-.016))*s);float cl=0.;
    for(int j=0;j<3;j++){float f=float(j),w=.026+.008*f,x=q.x+.013*f,ty=.98-1.75*x*x-.05*f+.05*ns(vec2(x*9.,f)),dr=max(ty-q.y,0.);x+=(.028*sin(T*.7+x*3.5+f)+.012*sin(T*1.7+x*9.))*dr*dr*1.6;float n=floor(x/w),r=hs(n+f*41.),ln=(.3+.52*r)*(1.-1.25*x*x),fr=abs(fract(x/w)-.5+.2*(hs(n+7.)-.5))*w;float leaf=.0022+.0046*abs(sin(q.y*70.+r*20.));float a=smoothstep(leaf+PX/s*1.2,leaf-PX/s*.4,fr)*smoothstep(ln,ln-.06,dr)*smoothstep(-.005,.01,ty-q.y);cl=max(cl,a*(.95-.1*f));cl=max(cl,smoothstep(.13,.02,dr-.05*ns(vec2(q.x*22.,q.y*22.+f)))*smoothstep(-.004,.012,ty-q.y)*smoothstep(.52,.3,abs(x)));}
    vec3 lf=mix(mix(C0,vec3(.16,.4,.32),.5)*.6,mix(C1,vec3(.5,.8,.6),.4)*.72,smoothstep(.1,-.6,q.x)*.75);c=mix(c,lf,cl);}
  return layer(c,p,hill(p.x,0.,31.)*.5+.05*FS,0.,mix(C0,C2,.3)*.46,C0*.5,.5);}
/* Lily pads and lotus flowers on the water. */
vec3 floor_(vec2 p,vec3 c,float d){c=c*mix(.92,.2,smoothstep(0.,.32,d))+mix(C0,C2,.4)*.08;for(int i=0;i<9;i++){float f=float(i),d0=.05+.034*f+.01*hs(f),s=.055+.42*d0,x=(fract(hs(f+2.)+f*.618)-.5)*A*1.04;vec2 q=vec2(p.x-x+.006*sin(T*.5+f),(d-d0+.003*sin(T*.8+f*2.))*3.)/s;float r=length(q),an=atan(q.y,q.x),dk=1.-.45*smoothstep(.1,.36,d0);if(r<1.2){float nt=abs(an-(.6+f))-.16,e=max(r-1.,-(nt)*r);vec3 g=mix(vec3(.12,.4,.32),C2,.2)*(.75+.35*smoothstep(1.,-.6,q.y)+.07*cos(an*12.));g+=mix(C1,C3,.5)*.3*smoothstep(.82,.97,r);c=mix(c,g*dk,smoothstep(PX/s,-PX/s,e));}
    if(hs(f+5.)>.42){vec2 e=vec2(p.x-x+.006*sin(T*.5+f),d0-d+.004)/(s*.86);if(abs(e.x)<1.&&e.y<1.1&&e.y>-.2)for(int j=0;j<7;j++){float g=float(j<4?j*2:(j-4)*2+1)-3.,a=g*.33;vec2 u=(e-vec2(0.,.04))*rot(-a*-1.);float len=.62-.045*abs(g),w=.15*sin(3.1416*pow(clamp(u.y/len,0.,1.),.72)),dd=max(abs(u.x)-w,max(-u.y,u.y-len));vec3 pc=mix(mix(C1,vec3(1.,.4,.65),.45),C3,clamp(u.y/len*.35+(j<4?.0:.4),0.,1.))*(.8+.3*u.y/len);c=mix(c,pc*mix(.72,1.,dk),smoothstep(PX/s*1.2,-PX/s*1.2,dd));}}}return c;}
vec3 air(vec2 p){return specks(p,mix(vec3(1.,.9,.5),C3,.4)*.7,.22,.26,1.1);}`
  },
  {
    id: 'beach',
    name: 'Palm beach',
    colors: pal([0.37, 0.1, 236], [0.83, 0.12, 197], [0.78, 0.14, 48], [0.98, 0.03, 95]),
    light: [0.96, 0.09, 82],
    sun: [-0.64, 0.74],
    mark: [0.5, 0, 1],
    span: [-0.5, 0.69, 1.11],
    code: `
#define ORB .12
#define MOON 0.
#define MIST 0.
#define GROUND
#define FLOOR
#define AIR
vec3 sky(vec2 p,vec2 k){vec3 c=grad(mix(C2,C3,.42),mix(C1,C3,.4),mix(C1,C0,.36),k.y/1.25);c=shine(c,p,.62,1.);vec3 lo=mix(C2,C1,.45);c=clouds(c,k,.42,.5,17.,vec3(1),lo);return clouds(c,k,.86,.3,25.,vec3(1),lo)+trail(p,.3);}
float crest(float x){vec4 l=ld(x);return HM*(l.g*.92+l.r*.05);}
/* A leaning palm; its leaves are arcs that hang over. */
vec3 palm(vec3 c,vec2 q,float s,float lean,float h,float seed){if(abs(q.x)>1.||q.y>h+.45||q.y<-.1)return c;float v=clamp(q.y/h,0.,1.),sw=.012*sin(T*.6+seed);float tx=lean*v*v+sw*v*v*3.;float d=max(abs(q.x-tx)*.95-mix(.034,.017,v),max(-q.y,q.y-h));vec3 tr=mix(vec3(.6,.42,.3),vec3(.36,.23,.2),smoothstep(-.02,.02,q.x-tx))*(.82+.28*step(.35,fract(q.y*20.)));c=on(c,tr,d*s);vec2 e=q-vec2(lean+sw*3.,h);
  for(int i=0;i<9;i++){float f=float(i),a=mix(-.55,3.7,f/8.)+.05*sin(T*.8+f*1.7+seed),L=.4-.05*hs(f+seed);vec2 dr=vec2(cos(a),sin(a));dr.x=abs(dr.x)<.24?.24*(dr.x<0.?-1.:1.):dr.x;float t=e.x/(dr.x*L);if(t<0.||t>1.)continue;float y=dr.y*L*t-(.3+.1*sin(T*.8+f))*t*t*L*1.6,sl=(dr.y-2.*.48*t)/dr.x,w=.052*sin(3.1416*pow(t,.6))*(.72+.28*abs(sin(t*42.)))+.002;float dd=(abs(e.y-y+.012*t)-w)/sqrt(1.+sl*sl);vec3 g=mix(vec3(.08,.42,.3),vec3(.5,.8,.34),smoothstep(-.03,.03,e.y-y)*.8+.1*hs(f));c=on(c,mix(g,C1,.08),dd*s);}
  c=on(c,vec3(.42,.26,.17),(min(length(e-vec2(-.025,-.03)),length(e-vec2(.03,-.035)))-.024)*s);for(int i=0;i<7;i++){float f=float(i)-3.;c=on(c,mix(vec3(.12,.44,.3),vec3(.5,.76,.36),clamp(q.y*7.,0.,1.)),max(abs(q.x-f*.016-f*.3*q.y*(1.+q.y*3.))-.011*(1.-q.y/(.13-.006*f*f)),max(-q.y-.02,q.y-.13+.006*f*f))*s);}return c;}
vec3 far(vec2 p,vec2 k,vec3 c){float h=.36*FS,ix=(mark.x-1.32)*K;c=on(c,mix(C0,C1,.5)*.95,p.y-h-.1*FS*exp(-pow((p.x-ix)/(.24*K),2.)*2.)-.02*ns(vec2(p.x*20.,1.))*step(abs(p.x-ix),.3*K));
  if(p.y<h+2.*PX){float d=(h-p.y)/FS,w=ns(vec2(p.x*5./FS+T*.1,d*70.-T*.3));vec3 sea=mix(mix(C0,C1,.55)*.95,mix(C1,C3,.22),smoothstep(0.,.3,d));sea+=C3*.16*smoothstep(.62,.9,w)+SL*.5*smoothstep(.55,.85,w)*exp(-abs(p.x-S.x)*3.);c=on(c,sea,p.y-h);}
  vec2 b=(p-vec2((mark.x-.82+.05*sin(T*.04))*K,h-.035*FS+.004*sin(T*.9)))/(MS*.26);b*=rot(.04*sin(T*.7));float bs=MS*.26;c=on(c,vec3(.99,.98,.95)*(.86+.3*b.x),max(max(-b.x-.03,b.x-.42*(1.-(b.y-.12)/.85)),.12-b.y)*bs*.8);c=on(c,mix(C2,vec3(1.,.35,.3),.4),max(max(b.x+.07,-b.x-.36*(1.-(b.y-.12)/.7)),.12-b.y)*bs*.8);c=on(c,vec3(.55,.3,.2),max(max(abs(b.x)-.42+.28*(.1-b.y)*2.,b.y-.09),-b.y-.02)*bs);
  float m=mark.x*K,s=MS;c=on(c,mix(vec3(.97,.85,.62),C3,.2)*.95,p.y-FS*(.12+.2*exp(-pow((p.x-m)/(.62*K),2.))));vec2 q=p-vec2(m,.2*FS);c=palm(c,(q-vec2(.2*s,-.03))/(s*.78),s*.78,.26,.62,3.);return palm(c,q/s,s,-.24,.74,1.);}
vec3 ground(vec2 p,float y,float dn,vec4 l,float done,vec3 t,float bar,float nr){float b=bars(p,l,bar);vec3 sd=mix(vec3(1.,.88,.64),C3,.2)*(.74+.28*exp(-dn*6.))*(.96+.05*sin(dn*70.+4.*ns(p*vec2(3.,5.)))+.05*ns(p*90.));sd=mix(sd,mix(sd,C1,.35)*.72,smoothstep(.09,.04,p.y+.02*sin(p.x*5.+T*.5)));vec3 lit=mix(sd,t,.36*(1.-quiet))*(.88+.22*b),dk=mix(sd*.5,C0*.6,.16)*(.9+.3*b);return mix(dk,lit,quiet>.5?1.:done);}
vec3 floor_(vec2 p,vec3 c,float d){float z=1./(d+.05),a=ns(vec2(p.x*z*.8,z*1.6+T*.3)),b=ns(vec2(p.x*z*.9+4.,z*1.5-T*.26)),v=pow(1.-abs(a-b),12.);vec3 w=mix(C1,C3,.12)*mix(.82,.2,smoothstep(0.,.36,d));c=mix(w,c*.8,.3)+C3*v*.3*exp(-d*6.);float f=d-.018-.012*sin(p.x*4.+T*.5)-.01*ns(vec2(p.x*22.,T*.4));return mix(c,vec3(1),smoothstep(.012,.0,abs(f))*.7+.4*smoothstep(.0,-.02,f));}
vec3 air(vec2 p){vec3 a=vec3(0);for(int i=0;i<4;i++){float f=float(i);vec2 q=p-vec2(mod(T*.05+f*.27+.1,1.)*A*1.2-A*.6,(.82+.07*f)*K+.03*sin(T*.5+f*2.));float s=.034+.008*f;if(abs(q.x)<s*1.2&&abs(q.y)<s*1.4){float fl=.35+.65*(.5+.5*sin(T*2.4+f*3.)),y=abs(q.x)*fl-q.x*q.x*fl*.6/s;a+=(vec3(1)-a)*.8*smoothstep(PX,-PX,max(abs(q.y-y)-s*.11*(1.-abs(q.x)/s),abs(q.x)-s));}}return a;}`
  },
  {
    id: 'leaves',
    name: 'Falling leaves',
    colors: pal([0.27, 0.05, 312], [0.75, 0.12, 60], [0.55, 0.08, 335], [0.95, 0.03, 70]),
    light: [0.88, 0.09, 65],
    sun: [-0.62, 0.52],
    mark: [0.5, 0, 1],
    span: [-0.65, 0.68, 1.2],
    code: `
#define ORB .1
#define MOON 0.
#define MIST .3
#define THINGS
#define AIR
vec3 sky(vec2 p,vec2 k){vec3 c=grad(mix(C1,C3,.25)*.82,mix(C2,C1,.42)*.7,mix(C0,C2,.46)*.74,k.y/1.25);c*=.7+.34*exp(-abs(p.x-S.x)*.5);c=shine(c,p,.75,0.);c=mix(c,mix(C2,C0,.35)*.72,smoothstep(.45,.72,haze(k,1.1,5.,8.))*smoothstep(.25,.6,k.y)*.55);return c+trail(p,.6);}
float crest(float x){return HM*(ld(x).g*.66+ld(x).r*.28);}
vec3 far(vec2 p,vec2 k,vec3 c){for(int i=2;i>=1;i--){float f=float(i);c=layer(c,p,hill(p.x,f,15.),f,mix(C0,C1,.4)*.6,mix(C0,C2,.6)*.7,.5);}c=layer(c,p,hill(p.x,0.,15.)*.86,0.,mix(C0,C1,.32)*.52,C0*.5,.3);
  float s=MS*1.12;vec2 q=(p-vec2(mark.x*K,hill(mark.x*K,0.,15.)*.86-.02))/s;if(abs(q.x)>.75||q.y>1.05||q.y<-.1)return c;vec3 bk=mix(C0,vec3(.3,.18,.16),.5)*.5;vec2 t=q;t.x+=.03*sin(q.y*7.);float d=taper(t,.06,.036,.5)-.05*exp(-max(q.y,0.)*22.);d=min(d,seg(t,vec2(0.,.4),vec2(-.33,.57))-.017);d=min(d,seg(t,vec2(0.,.44),vec2(.27,.66))-.018);d=min(d,seg(t,vec2(0.,.48),vec2(-.07,.78))-.02);d=min(d,seg(t,vec2(-.18,.49),vec2(-.24,.68))-.01);
  float an=.15*sin(T*.85)+.05*mid*sin(T*.85),sx=-.3;vec2 a=q-vec2(sx,.555);a*=rot(an);float rp=min(max(abs(abs(a.x)-.045)-.0028,max(a.y,-a.y-.36)),bx(a-vec2(0.,-.36),vec2(.06,.008)));c=on(c,bk*.9,rp*s);c=on(c,mix(bk,SL,.16*smoothstep(.02,-.05,t.x)),d*s);
  for(int i=0;i<3;i++){float f=float(i),e=9.;for(int j=0;j<7;j++){float g=float(j);vec2 o=vec2(-.42+.14*g,.66+.2*sin(g*.95+.2)-.05*f+.03*hs(g+f*7.));e=sm(e,length((q-o-vec2(.02*f,-.03*f))*vec2(1.,1.12))-(.125+.05*hs(g*3.+f)-.03*f),.05);}float n=ns(q*(30.+9.*f)+f*7.),n2=ns(q*vec2(62.,58.)+f);e+=(n-.5)*.075+(n2-.5)*.045;vec3 lc=mix(mix(C1,vec3(.85,.28,.16),.62)*.62,mix(C1,vec3(1.,.72,.25),.55),clamp(.34*f+.35*n+.5*smoothstep(.1,-.3,q.x-.5*(q.y-.7)),0.,1.));c=on(c,lc*(.7+.13*f+.25*n2),e*s);}return c;}
/* Leaves that have already come down. */
vec3 things(vec2 p,vec3 c){float y=crest(p.x);if(p.y<y+.02&&p.y>y-.16&&p.y>0.){vec2 g=p*34.,id=floor(g),e=fract(g)-.5;float r=h1(id),dn=y-p.y;if(r>.42+2.8*max(dn,0.)){e=(e-(vec2(h1(id+2.),h1(id+4.))-.5)*.4)*rot(r*50.);vec3 l=mix(vec3(.86,.32,.18),vec3(1.,.74,.3),fract(r*13.));c=mix(c,mix(l,C1,.25)*mix(.42+.5*step(p.x,S.x),.85,quiet),smoothstep(.05,-.05,ell(e,vec2(.33,.16)))*fine);}}return c;}
vec3 air(vec2 p){vec3 a=vec3(0);for(int i=0;i<3;i++){float f=float(i),sc=3.6+f*1.6;vec2 q=p*sc;q.y+=T*(.26+.07*f);q.x+=T*(.12+.05*f)+.45*sin(T*.6+q.y*1.1+f*2.);vec2 id=floor(q),e=fract(q)-.5;float r=h1(id+f*19.);if(r<.8)continue;e-=(vec2(h1(id+3.),h1(id+7.))-.5)*.4;e*=rot(T*(r-.5)*4.+r*40.);float fl=.3+.7*abs(cos(T*1.7*r+r*30.));vec3 l=mix(vec3(.9,.36,.2),vec3(1.,.76,.32),fract(r*31.));float d=ell(e,vec2(.115,.055*fl));a+=mix(l,C1,.2)*smoothstep(.02,-.01,d)*.8;}return a*mix(.5,1.,fine);}`
  },
  {
    id: 'planet',
    name: 'Ringed planet',
    colors: pal([0.21, 0.07, 277], [0.77, 0.13, 262], [0.56, 0.17, 312], [0.97, 0.02, 250]),
    light: [0.92, 0.06, 240],
    sun: [-0.74, 0.86],
    mark: [0.42, 0.72, 1],
    span: [-0.57, 0.51, 0, 0.55],
    code: `
#define ORB .045
#define GROUND
#define AIR
vec3 sky(vec2 p,vec2 k){float w=fbm(k*1.7+vec2(T*.006,2.)),n=fbm(k*vec2(1.2,1.9)+w*2.2+vec2(3.,T*.004)),n2=fbm(k*2.6+w*1.5+9.);vec3 c=grad(mix(C2,C1,.45)*.7,mix(C0,C2,.45)*.62,C0*.5,k.y/1.25);c+=mix(C2,C1,n2)*smoothstep(.42,.8,n)*.62*smoothstep(.0,.3,k.y);c+=vec3(1.,.5,.6)*.16*smoothstep(.55,.8,n2)*smoothstep(.4,.7,n);c+=mix(C3,vec3(1),.5)*(stars(p,.16)+.6*stars(p*1.9+3.,.2))*(1.-.4*n);c=shine(c,p,.55,1.);
  vec2 q=(k-mark.xy)*rot(-.38),L=normalize(vec2(-.8,.5));float R=.255,d=length(q),e=PX/K*1.3;c+=mix(C1,C2,.4)*.4*exp(-max(d-R,0.)*7.);vec2 r=q*vec2(1.,3.9);float rr=length(r)/R,bn=.55+.45*sin(rr*34.)*sin(rr*13.+1.)+.2*ns(vec2(rr*40.,1.)),ra=smoothstep(1.32,1.36,rr)*smoothstep(2.18,2.1,rr)*mix(.35,.95,clamp(bn,0.,1.))*(1.-.8*smoothstep(.02,.0,abs(rr-1.78)-.03));float ql=dot(q,L*rot(.38)),sd=smoothstep(R*.98,R*.84,length(q-L*rot(.38)*ql))*smoothstep(0.,-.1,ql)*smoothstep(R*.97,R*1.03,d);vec3 rc=mix(mix(C1,C3,.55),mix(C2,C3,.5),.5+.5*sin(rr*9.))*(1.-.75*sd);
  if(q.y>0.)c=mix(c,rc,ra);if(d<R+e){vec3 N=vec3(q/R,sqrt(max(0.,1.-dot(q,q)/R/R)));float la=N.y+.06*ns(vec2(N.x*3.+T*.05,N.y*9.)),b=fbm(vec2(la*7.,3.+.3*N.x));vec3 pc=mix(mix(C2,C1,.35)*.9,mix(C1,C3,.6),smoothstep(.25,.75,b));pc=mix(pc,vec3(1.,.72,.62),.32*smoothstep(.55,.8,ns(vec2(la*11.,7.))));float li=clamp(dot(N,normalize(vec3(L*rot(.38),.55)))*1.15,0.,1.);pc=pc*(.07+1.02*li)+mix(C1,C3,.5)*.34*pow(1.-N.z,3.)*li;c=mix(c,pc,smoothstep(e,-e,d-R));}if(q.y<=0.)c=mix(c,rc,ra);
  vec2 m=k-mark.xy-vec2(-.52,.2);float dm=length(m);c=mix(c,mix(C3,C1,.3)*(.1+.9*smoothstep(.05,-.04,dot(m,-L)))*(.8+.3*ns(m*60.)),smoothstep(e,-e,dm-.045));return c+trail(p,1.1);}
float crest(float x){return HM*(ld(x).g*.6+ld(x).r*.36);}
vec3 far(vec2 p,vec2 k,vec3 c){c=layer(c,p,crag(p.x,1.5,12.)*.8,1.6,mix(C0,C1,.3)*.5,mix(C0,C2,.4)*.5,.3);return layer(c,p,crag(p.x,.2,5.)*.8,0.,mix(C0,C1,.24)*.42,C0*.4,.2);}
vec3 ground(vec2 p,float y,float dn,vec4 l,float done,vec3 t,float bar,float nr){float b=bars(p,l,bar);vec3 g=mix(mix(C0,C1,.42)*.7,mix(C1,C3,.42)*.82,exp(-dn*5.))*(.84+.3*ns(p*vec2(40.,24.)));for(int i=0;i<2;i++){float f=float(i);vec2 q=p*vec2(5.5+f*5.,11.+f*10.),id=floor(q),e=fract(q)-.5;float r=h1(id+f*7.);if(r<.42)continue;e-=(vec2(h1(id+2.),h1(id+4.))-.5)*.4;float R=.17+.17*h1(id+8.),d=length(e)/R;g*=1.-.42*smoothstep(1.,.75,d)*smoothstep(.0,.05,dn);g+=mix(C1,C3,.5)*.3*smoothstep(.2,.0,abs(d-1.))*smoothstep(-.4,.9,(e.y-e.x*.5)/R)*smoothstep(.0,.05,dn);}
  vec3 lit=mix(g,t,.45*(1.-quiet))*(.8+.36*b)+SL*nr*.3*exp(-dn*8.),dk=mix(g*.36,C0*.4,.4)*(.85+.5*b);return mix(dk,lit,mix(done,.95,quiet));}
vec3 air(vec2 p){return specks(p,mix(C3,C1,.3)*.5,.12,.22,.8);}`
  },
  {
    id: 'fog',
    name: 'Unexplored',
    colors: pal([0.33, 0.022, 245], [0.77, 0.025, 232], [0.62, 0.025, 250], [0.97, 0.01, 220]),
    light: [0.95, 0.02, 220],
    sun: [-0.55, 0.86],
    mark: [0.46, 0, 1],
    span: [-0.17, 0.18, 0.78],
    code: `
#define ORB .085
#define MOON 0.
#define MIST .6
#define AIR
#define THINGS
float fogs(vec2 p,float f){return fbm(vec2(p.x*(.9+.3*f)+T*(.035+.02*f)+f*7.,p.y*(2.6+f)-T*.012));}
vec3 sky(vec2 p,vec2 k){vec3 c=grad(mix(C1,C3,.3)*.86,mix(C1,C2,.4)*.78,mix(C0,C2,.55)*.82,k.y/1.25);c=shine(c,p,.55,0.);return mix(c,mix(C1,C3,.4)*.86,smoothstep(.4,.75,fogs(k,1.))*.45)+trail(p,.4);}
float crest(float x){return HM*(ld(x).g*.7+ld(x).r*.24);}
/* A row of pines, fading into the fog. */
vec3 pines(vec3 c,vec2 p,float f,vec3 col){float b=(.17-.03*f)*FS;for(int j=-1;j<=1;j++){float n=floor(p.x/b)+float(j),r=hs(n+f*13.);if(r<.22)continue;float x=(n+.5+.5*(hs(n+f*5.+2.)-.5))*b,h=(.24+.26*r)*FS*(1.-.12*f),y=hill(x,f,18.)*.9-.02*FS;vec2 q=(p-vec2(x,y))/h;if(q.y<0.||q.y>1.)continue;float s=fract(q.y*6.),w=(1.-q.y)*.25*(.62+.5*(1.-s))+.006;c=on(c,col,(abs(q.x)-w)*h*.8);}return c;}
vec3 far(vec2 p,vec2 k,vec3 c){for(int i=2;i>=0;i--){float f=float(i);vec3 h=mix(mix(C0,C2,.3)*.8,mix(C1,C2,.4)*.8,.34*f);c=pines(c,p,f,h);c=on(c,h,p.y-hill(p.x,f,18.)*.9);c=mix(c,mix(C1,C3,.3)*.84,clamp(smoothstep(.3,.75,fogs(p,f))*.72+.32,0.,1.)*exp(-p.y*(1.9-.3*f)/FS)*.86);}
  float s=MS*.92;vec2 q=(p-vec2(mark.x*K,.16*FS))/s;if(abs(q.x)<.4&&q.y<.8){vec3 wd=mix(C0,vec3(.36,.27,.2),.55)*.85;float g=.82+.3*ns(vec2(q.x*9.,q.y*70.));c=on(c,wd*.75,(bx(q-vec2(0.,.2),vec2(.018,.28))-.004)*s);vec2 e=(q-vec2(0.,.52))*rot(.07);c=on(c,wd*.5,(bx(e-vec2(.006,-.008),vec2(.17,.125))-.012)*s);c=on(c,mix(wd,C1,.28)*1.2*g,(bx(e,vec2(.17,.125))-.012)*s);c=on(c,wd*.6,(min(length(vec2(abs(e.x)-.15,abs(e.y)-.105)),9.)-.007)*s);
    vec2 u=e-vec2(0.,.032);float a=u.x<0.&&u.y<0.?min(length(u-vec2(-.042,0.)),length(u-vec2(0.,-.042))):abs(length(u)-.042);a=min(a,seg(u,vec2(0.,-.042),vec2(0.,-.066)))-.0115;a=min(a,length(u-vec2(0.,-.108))-.0145);c=on(c,mix(C3,vec3(1),.5),a*s);}
  return c;}
vec3 things(vec2 p,vec3 c){return mix(c,mix(C1,C3,.35)*.86,smoothstep(.42,.8,fogs(p*vec2(1.,1.4),3.))*exp(-p.y*3.2)*.62*smoothstep(-.0,.02,p.y));}
vec3 air(vec2 p){return specks(vec2(p.x+T*.05,p.y),C3*.3,.1,.2,.9);}`
  }
]

export const sourceOf = (scene: Scene): string => KIT + scene.code + DEFAULTS
