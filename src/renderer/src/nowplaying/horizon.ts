import type { Levels } from '../audio/songLevels'
import { layersOf } from '../lib/waveLayers'
import { HEAD } from './shaders'

// The Limelight theme's scene. One picture in which everything about the song has a place:
// the cover is the sun, standing where the song is; the waveform is the land, lit where the song
// has already been, with its reflection in the water; the spectrum are the sun's rays; and the
// last seconds of sound (the spectrogram) trail behind it as light in the sky.

/** 0 sunrise hills, 1 night with northern lights, 2 rain over a lake, 3 city, 4 mountains. */
export type Scenery = 0 | 1 | 2 | 3 | 4

export interface HorizonView {
  /** Window size, and the drawn part of it, in pixels from the bottom left. */
  window: [number, number]
  part: [number, number, number, number]
  /** Height of the water line from the bottom of the window. */
  water: number
  /** How many pixels one unit of the scene is. */
  unit: number
  scenery: Scenery
}

export const LAND = 2048
export const PAST = 256
export const PAST_ROWS = 64
/** Seconds of sound kept in the sky. */
export const PAST_SECONDS = 9

const SCENERY: Record<string, Scenery> = {
  hopeful: 0, victory: 0, adventure: 0, happy: 0, beachy: 0, upbeat: 0, goofy: 0,
  chill: 1, dreamy: 1, calm: 1, ambient: 1, mysterious: 1,
  serene: 2, melancholic: 2, loss: 2, sad: 2,
  hype: 3, awkward: 3, intense: 3, electronic: 3, funky: 3,
  epic: 4, bombastic: 4, 'bombastic-heavy': 4, 'build-up': 4, tension: 4, ominous: 4
}

/** The landscape that suits most of a song's tags; the first tag wins a draw. */
export function sceneryFor(tags: string[], id: number): Scenery {
  const votes = [0, 0, 0, 0, 0]
  tags.forEach((tag, i) => {
    const s = SCENERY[tag.toLowerCase()]
    if (s !== undefined) votes[s] += 1 - i * 0.01
  })
  const best = votes.indexOf(Math.max(...votes))
  return (votes[best] > 0 ? best : id % 5) as Scenery
}

/** Averages each step with its neighbors, three times over, which comes out as a smooth bell. */
function soften(from: Float32Array, reach: number): Float32Array {
  let a = from
  for (let k = 0; k < 3; k++) {
    const total = new Float64Array(a.length + 1)
    for (let i = 0; i < a.length; i++) total[i + 1] = total[i] + a[i]
    a = a.map((_, i) => {
      const lo = Math.max(0, i - reach)
      const hi = Math.min(total.length - 1, i + reach + 1)
      return (total[hi] - total[lo]) / (hi - lo)
    })
  }
  return a
}

/** Turns a song's waveform into land. A loud song is one flat wall as a waveform, so its heights are
 *  spread between its own quiet and loud parts: every song gets hills and valleys.
 *  Four values per step: the crest, its smooth shape, the smooth shape from further off, the bars. */
export function landOf(peaks: Float32Array): Uint8Array<ArrayBuffer> {
  const buckets = peaks.length / 2
  const raw = new Float32Array(LAND)
  for (let i = 0; i < LAND; i++) {
    const from = Math.floor((i * buckets) / LAND)
    const to = Math.max(from + 1, Math.floor(((i + 1) * buckets) / LAND))
    for (let j = from; j < to && j < buckets; j++) raw[i] = Math.max(raw[i], (peaks[j * 2 + 1] - peaks[j * 2]) / 2)
  }
  const near = soften(raw, 5)
  const wide = soften(raw, 22)
  const sorted = [...near].sort((a, b) => a - b)
  const high = Math.max(0.001, sorted[Math.floor(LAND * 0.985)])
  const low = Math.min(sorted[Math.floor(LAND * 0.12)], high * 0.8)
  const height = (v: number): number => {
    const share = Math.min(1, v / high)
    const spread = Math.min(1, Math.max(0, (v - low) / (high - low)))
    return share * (0.34 + 0.66 * spread ** 1.3)
  }
  const land = new Uint8Array(LAND * 4)
  const put = (i: number, k: number, v: number): void => {
    land[i * 4 + k] = Math.round(255 * Math.min(1, Math.max(0, v)))
  }
  const far = soften(wide, 60)
  for (let i = 0; i < LAND; i++) {
    const shape = height(wide[i]) * 0.55 + height(near[i]) * 0.45
    const detail = near[i] > 0.0001 ? Math.min(1.35, raw[i] / near[i]) : 0
    put(i, 0, shape * (0.84 + 0.16 * detail))
    put(i, 1, height(wide[i]))
    put(i, 2, height(far[i]))
    put(i, 3, shape * Math.min(1, 0.25 + 0.7 * detail * detail))
  }
  return land
}

/** What the land is made of, like the colored waveform: how much of its height the highs take up at
 *  every step, and how much the highs and mids do together. The rest, up to the crest, is bass. */
export function strataOf(levels: Levels): Uint8Array<ArrayBuffer> {
  const [highs, mids, all] = layersOf(levels, LAND - 1)
  const strata = new Uint8Array(LAND * 4)
  for (let i = 0; i < LAND; i++) {
    if (all[i] <= 0) continue
    strata[i * 4] = Math.round((255 * highs[i]) / all[i])
    strata[i * 4 + 1] = Math.round((255 * mids[i]) / all[i])
  }
  return strata
}

export const HORIZON = HEAD + `
uniform vec4 view,geo;uniform float prog,headp,spin,split;uniform int kind;uniform sampler2D land,past,tint,strata;
const vec3 GOLD=vec3(1.,.8,.5);const float HM=.5,SR=.17;
float A,PX,FINE;vec2 S;vec3 SL;
vec4 ld(float x){return texture(land,vec2(clamp(x/A+.5,0.,1.),.5));}
float hs(float n){return h1(vec2(n,n*.37+2.));}
float rdg(float x){return 1.-abs(ns(vec2(x,4.))*2.-1.);}
float crest(float x){vec4 l=ld(x);
  if(kind==3){float b=.105,i=floor(x/b),f=fract(x/b),r=hs(i);float h=ld((i+.5)*b).g*HM*(.66+.5*r)+.035;float top=r>.55?step(.3,f)*step(f,.7)*.032:r<.18?step(.46,f)*step(f,.54)*.07:0.;return f<.05||f>.95?h*.4:h+top;}
  if(kind==4)return HM*(l.r*.74+l.g*.4*(.35*rdg(x*7.)+.65*rdg(x*2.6+3.)));
  return HM*l.r;}
float ridge(float x,float f){float g=ld(x+.25*f).b;
  if(kind==3){float b=.15+.05*f,i=floor(x/b+f*.4);return .1+(.18+.13*f)*(.35+hs(i+f*50.))*(.5+.6*g);}
  float n=kind==4?rdg(x*(1.5-.4*f)+f*9.)*.75+.25*rdg(x*4.6+f*3.):ns(vec2(x*(1.25-.3*f)+f*11.,f));
  return .07+(.2+.12*f)*(.45+.65*g)*(.45+n)*(kind==4?1.35:1.);}
vec3 trail(vec2 p){float dx=S.x-p.x,age=dx/2.9;if(dx<0.||age>1.)return vec3(0);vec3 a=vec3(0);float base=HM*ld(p.x).g;
  for(int i=0;i<4;i++){float f=float(i),t=headp-age*.92;float v=.5*texture(past,vec2(t,.07+.22*f)).r+.5*texture(past,vec2(t-.004,.14+.22*f)).r;
    float y0=mix(S.y-.07+.045*f,base+.09+.13*f+.05*sin(p.x*(1.9+f*.7)+T*(.22+.07*f)+f*2.),smoothstep(0.,.75,dx)),w=p.y-y0;
    float fold=.5+.5*ns(vec2(p.x*24.+f*9.+sin(p.y*6.+f),T*.45));float e=smoothstep(-.035,.03,w)*exp(-max(w,0.)*(6.4-3.2*v))*v*v*(1.1+.5*f)*fold;
    a+=viv(mix(mix(C1,C2,f/3.),C3,.08+.22*v*v),1.35)*e;}
  return a*pow(1.-age,1.4)*smoothstep(0.,.3,dx)*(kind==0?.42:kind==1?2.3:kind==2?.45:.95);}
vec3 sky(vec2 p){vec2 q=p-S;float y=p.y,d=length(q),an=atan(q.x,q.y);vec3 lo,md,hi;
  if(kind==0){lo=mix(GOLD,C1,.4);md=C1*.8;hi=mix(C2*.5,C0,.35);}
  else if(kind==1){lo=mix(C2,C1,.45)*.72;md=mix(C0,C2,.45)*.62;hi=mix(C0,C2,.3)*.6;}
  else if(kind==2){lo=mix(C1,C3,.35)*.6;md=mix(C0,C1,.5)*.62;hi=mix(C0,C2,.35)*.55;}
  else if(kind==3){lo=mix(C1,C2,.55)*.85;md=C2*.42;hi=mix(C0,C2,.2)*.42;}
  else{lo=mix(C1,vec3(1.,.42,.16),.3)*.8;md=mix(C0,C1,.4)*.55;hi=mix(C0,C2,.25)*.45;}
  vec3 c=mix(lo,md,smoothstep(0.,.6,y));c=mix(c,hi,smoothstep(.35,2.4,y));float near=exp(-abs(q.x)*.5);c*=.4+.62*near+.12*rise;
  float big=fbm(vec2(p.x*.42+T*.014,p.y*.55-T*.01));c+=mix(C2,C1,smoothstep(-3.,3.,q.x+2.*(big-.5)))*smoothstep(.36,.78,big)*.3*smoothstep(.2,1.3,y);
  float n0=ns(vec2(an*3.4+T*.08,T*.05))*(.5+.8*ns(vec2(an*8.-T*.06,3.+T*.03)));float ray=kind==2?.4:.34+.5*smoothstep(0.,1.,n0);
  float gw=(ray*exp(-d*1.15)*(.3+.42*mid)+.4*exp(-d*d*8.)+.3*exp(-d*1.9))*(.62+.42*rise+.16*kick)*(kind==0?1.05:kind==2?.6:.72);c=mix(c,SL,clamp(gw,0.,.86));
  float cl=fbm(vec2(p.x*1.15+T*.02,y*3.6-T*.006));if(kind!=1){float k=smoothstep(.46,.8,cl)*smoothstep(.12,.4,y)*(1.-.75*smoothstep(.9,2.2,y));vec3 cc=kind==4?mix(C0*.2,SL,.55*exp(-d*1.6)):mix(mix(C1,C3,.2)*.6,SL,.8*exp(-d*1.1));c=mix(c,cc*(.6+.4*rise),k*(kind==4?.75:.5));}
  if(kind==1||kind==3){vec2 g=p*vec2(19.),id=floor(g);float r=h1(id);c+=mix(C3,vec3(1),.5)*step(kind==1?.86:.95,r)*smoothstep(.13,0.,length(fract(g)-.5-.5*(vec2(h1(id+2.),h1(id+5.))-.5)))*(.45+.55*sin(T*(.6+r*2.)+r*90.))*smoothstep(.3,.8,y+.2*d)*smoothstep(.2,.7,d)*geo.w;}
  return c+trail(p);}
vec3 back(vec2 p,vec3 c){for(int i=2;i>=0;i--){float f=float(i),y=ridge(p.x+T*.0,f),m=smoothstep(PX,-PX,p.y-y),nr=exp(-abs(p.x-S.x)*.8);
  vec3 h=mix(kind==0?mix(C1,GOLD,.3)*.55:kind==4?mix(C0,C1,.35)*.42:mix(C0,C2,.5)*.5,C0*.4,1.-f*.36);h+=SL*(.16+.1*f)*nr*(.3+.7*exp(-(y-p.y)*10.));
  if(kind==3){vec2 g=vec2(p.x*46.,p.y*46.),id=floor(g);vec2 z=abs(fract(g)-.5);h+=mix(C1,C3,.3)*step(z.x,.24)*step(z.y,.26)*step(.8,h1(id+f*9.))*(.34-.08*f)*geo.w;}
  h=mix(h,mix(C1,C3,.2)*.5,(kind==2?.5:.18)*exp(-p.y*5.));c=mix(c,h,m);}return c;}
vec3 sun(vec2 p,vec3 c){vec2 q=p-S;float d=length(q),r=SR*(1.+.03*kick+.015*bass);
  if(d<r*2.1){float a=atan(q.x,q.y)/6.28319+.5,n=60.,i=floor(a*n),f=fract(a*n)-.5,m=abs((i+.5)/n*2.-1.),v=spec(.02+.62*(1.-m)),l=r*(1.13+.62*v*v);
    float w=abs(f)/n*6.28319*d,b=smoothstep(.0062,.0062-1.5*PX,w)*smoothstep(r*1.09-PX,r*1.09+PX,d)*smoothstep(l+PX,l-PX,d);vec3 t=mix(texture(tint,vec2((i+.5)/n,.5)).rgb,mix(mix(C2,C1,smoothstep(1.,.5,m)),C3,smoothstep(.5,.1,m)),split);t=mix(t,vec3(1),.3);c=mix(c,t,b*.92)+t*.16*v*exp(-max(d-r,0.)*16.)*step(r,d);}
  float e=smoothstep(PX,-PX,d-r),k=d/r;if(e<=0.)return c;float cs=cos(spin),sn2=sin(spin);vec2 u=mat2(cs,-sn2,sn2,cs)*q/r;vec3 a=texture(art,u*.5+.5).rgb;
  a*=1.-.3*smoothstep(.72,1.,k);a+=vec3(1)*(.2*smoothstep(1.,-.2,length((q/r-vec2(-.22,.5))*vec2(.95,1.5)))+.5*smoothstep(.93,.985,k)*(.4+.6*smoothstep(-.6,.9,q.y/r)));return mix(c,a,e);}
vec3 layer(float x,float y,float py){vec2 b=y*texture(strata,vec2(x/A+.5,.5)).rg;return mix(mix(C2,C1,smoothstep(PX,-PX,py-b.g)),C3,smoothstep(PX,-PX,py-b.r));}
vec3 front(vec2 p,vec3 c){float y=crest(p.x),dn=y-p.y,m=smoothstep(PX,-PX,-dn),nr=exp(-abs(p.x-S.x)*1.5);c+=SL*.12*exp(-max(-dn,0.)*26.)*nr;if(m<=0.)return c;
  vec4 l=ld(p.x);float done=smoothstep(PX,-PX,p.x-S.x),z=fract((p.x+A*.5)/PX/5.),bar=smoothstep(.02,.2,z)*smoothstep(.62,.44,z)*FINE;vec3 t=texture(tint,vec2(p.x/A+.5,.5)).rgb;
  float in1=bar*smoothstep(PX,-PX,p.y-HM*l.a);if(kind>2)in1=bar*smoothstep(PX,-PX,p.y-y*.86);
  t=viv(t,1.35);vec3 ly=split>0.?viv(layer(p.x,y,p.y),1.12):t;t=mix(t,ly,split);
  vec3 lit=mix(mix(C0,C1,.6)*.5,t,mix(.24+.66*exp(-dn*5.),1.,split))*(mix(.56,.7,split)+.5*in1);lit+=SL*nr*.42*exp(-dn*7.);
  vec3 dk=mix(mix(C0*.34,C2*.3,.4)+C1*.06*in1,mix(C0*.3,ly*.25,.8),split)*(.8+.75*in1)+SL*.24*nr*exp(-dn*9.);
  if(kind==3){vec2 g=vec2(p.x/.0263,p.y/.03),id=floor(g),w=abs(fract(g)-.5);float r=h1(id),on=step(r,.2+.62*spec(.05+.55*fract(id.x*.13+r)))*step(w.x,.27)*step(w.y,.3);lit=mix(C0,C2,.3)*.3+t*.1*exp(-dn*5.)+mix(viv(t,1.9)*1.15,vec3(1.,.86,.55),step(.62,fract(r*7.))*.8)*on*(.7+.45*fract(r*13.))*geo.w+t*.1*exp(-pow(fract(p.y*3.)-.5,2.)*3.)*on;dk=mix(C0,C2,.25)*.3+mix(C2,C3,.3)*step(.9,r)*step(w.x,.27)*step(w.y,.3)*.35*geo.w;}
  if(kind==4){float sn=smoothstep(.09,.0,dn+.05*ns(p*vec2(30.,14.)))*smoothstep(.24,.4,y);lit=mix(lit,mix(C3,t,.25),sn*.65);dk=mix(dk,mix(C2,C3,.3)*.55,sn*.5);}
  vec3 h=mix(dk,lit,done);h+=mix(C3*.32,mix(C3,t,.3),done)*smoothstep(2.6*PX,.4*PX,dn)*(.4+.6*max(done*.7,nr))*(kind==3?.45:1.);
  h=mix(h,SL*.6,(kind==2?.42:.14)*exp(-p.y*11.)*(.4+.6*nr));return mix(c,h,m);}
vec3 world(vec2 p){vec3 c=sky(p);if(p.y<1.1)c=back(p,c);if(geo.w>.5)c=sun(p,c);else c+=SL*.5*smoothstep(SR,SR*.3,length(p-S));if(p.y<.75)c=front(p,c);return c;}
vec3 air(vec2 p){vec3 a=vec3(0);if(kind==2){for(int i=0;i<3;i++){float f=float(i);vec2 q=p*vec2(34.-f*8.,2.6-f*.5);q.x+=p.y*2.2;q.y+=T*(3.4-f*.6)+hs(floor(q.x)+f*30.)*9.;float r=h1(vec2(floor(q.x),floor(q.y)+f*7.));a+=mix(C1,C3,.6)*step(.72,r)*smoothstep(.13,0.,abs(fract(q.x)-.5))*smoothstep(0.,.5,fract(q.y))*smoothstep(1.,.6,fract(q.y))*.14;}return a;}
  float up=kind==4?1.:kind==1?.35:.6;for(int i=0;i<3;i++){float f=float(i),sc=5.+f*3.;vec2 q=p*sc;q.y-=T*(.22+.1*f)*up*(1.+rise*.7);q.x+=.4*sin(T*.24+f*2.+p.y*2.);vec2 id=floor(q),c=fract(q)-.5;float r=h1(id+f*31.);if(r<.72)continue;c-=(vec2(h1(id+3.),h1(id+7.))-.5)*.6;
    float s=mix(.03,.075,h1(id+11.)),tw=.3+.7*pow(.5+.5*sin(T*(.8+r*1.6)+r*60.),2.);a+=(kind==4?mix(vec3(1.,.55,.2),C3,.3):mix(SL,C3,.4))*(smoothstep(s,0.,length(c))+.22*exp(-length(c)*14.))*tw*(.3+.8*high)*(kind==4?1.:.6);}return a;}
void main(){vec2 w=view.xy+uv*view.zw;PX=1./geo.z;A=geo.x*PX;vec2 p=vec2((w.x-geo.x*.5)*PX,(w.y-geo.y)*PX);
  FINE=geo.w*step(0.,p.y);vec4 at=texture(land,vec2(prog,.5));float by=max(at.g,max(texture(land,vec2(prog+.014,.5)).g,texture(land,vec2(prog-.014,.5)).g));
  S=vec2((prog-.5)*A,HM*mix(at.b,by,.72)+SR*.74+.012*sin(T*.6));
  SL=kind==0?mix(vec3(1.,.74,.42),C3,.22):kind==4?mix(vec3(1.,.56,.26),C3,.35):kind==3?mix(C1,C3,.35):mix(C1,C3,.6);vec3 c;
  if(p.y>0.)c=world(p);else{float d=-p.y,z=1./(d+.06),n=ns(vec2(p.x*z*1.1,z*2.2+T*.7))-.5,n2=ns(vec2(p.x*z*3.4+5.,z*5.2-T*1.))-.5;float am=(.05+.16*bass)*(d+.05);
    float ex=length(vec2(p.x-S.x,(d-.1)*2.6)),rg=kt*.7,rip=sin((ex-rg)*42.)*exp(-pow((ex-rg)*6.,2.))*exp(-kt*2.2);
    vec2 q=vec2(p.x+(n+.5*n2)*am*1.5+rip*.01,d*1.85+(n*.7+n2*.5)*am*2.+rip*.02);q.y=max(q.y,.002);c=world(q)*mix(.8,.13,smoothstep(0.,.27,d))+C0*.05;
    float gl=pow(ns(vec2(p.x*z*7.,z*12.+T*1.6)),7.);c+=mix(SL,C3,.4)*gl*exp(-abs(p.x-S.x)*max(2.2,4.4-6.*d))*(.8+3.*high+rise)*(1.-smoothstep(.06,.3,d));c+=C3*max(rip,0.)*.1;c+=SL*.3*exp(-d*70.)*(.25+.75*exp(-abs(p.x-S.x)));}
  if(geo.w>.5&&abs(p.x-S.x)<3.*PX&&p.y<S.y-SR*.9)c=mix(c,vec3(1),smoothstep(1.35*PX,.5*PX,abs(p.x-S.x))*(p.y>0.?.92:.5*exp(p.y*9.)));
  c+=air(p)*(p.y>0.?1.:.25)*geo.w;c=c/(1.+max(c-.8,0.)*.95);o=vec4(c+(h1(uv*R+fract(T))-.5)/200.,1.);}`
