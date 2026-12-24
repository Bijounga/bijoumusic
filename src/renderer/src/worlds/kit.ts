// What every scene of the Worlds theme shares: how a picture is framed, the light, the song's land,
// the mirror of the water, and the shapes the scenes are put together from.
//
// Coordinates: x runs from the middle, y up from the water line, and one unit is as high as the
// waveform's strip. The sky and the far things are drawn in "k", which is scaled so the same picture
// fits a small tile and a whole window.

/** One triangle that covers the whole canvas; the scissor picks the part that is drawn. */
export const FULL = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}`

export const KIT = `#version 300 es
precision highp float;out vec4 o;
uniform vec4 box,clip,mark,hush;uniform vec3 lay;uniform vec2 cam,sunAt;uniform float rad,fade,T,bass,mid,high,kick,kt,rise,prog,headp,spin,cover,quiet,fine,beat,melt,rim;
uniform float ring[6];uniform vec3 C0,C1,C2,C3,SL;uniform sampler2D art,aud,land,past,tint;
const vec3 GOLD=vec3(1.,.8,.5);const float HM=.5,SR=.17;float A,PX,K,TOP,FS,MS,SH,LIFT=0.;vec2 S;
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float hs(float n){return h1(vec2(n,n*.37+2.));}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*ns(p);p=p*2.03+7.1;a*=.5;}return s;}
float rdg(float x){return 1.-abs(ns(vec2(x,4.))*2.-1.);}
float spec(float x){return texture(aud,vec2(x,1./6.)).r;}
vec3 viv(vec3 c,float k){float g=dot(c,vec3(.3,.55,.15));return max(mix(vec3(g),c,k),0.);}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float seg(vec2 p,vec2 a,vec2 b){vec2 q=p-a,r=b-a;return length(q-r*clamp(dot(q,r)/dot(r,r),0.,1.));}
float bx(vec2 p,vec2 b){vec2 q=abs(p)-b;return length(max(q,0.))+min(max(q.x,q.y),0.);}
float ell(vec2 p,vec2 r){return (length(p/r)-1.)*min(r.x,r.y);}
/* Upright, w0 wide at the foot and w1 at the top, h high, standing on 0. */
float taper(vec2 p,float w0,float w1,float h){return max(abs(p.x)-mix(w0,w1,clamp(p.y/h,0.,1.)),max(-p.y,p.y-h));}
float sm(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
/* Paints a shape: d is the distance to its edge. */
vec3 on(vec3 c,vec3 col,float d){return mix(c,col,smoothstep(PX,-PX,d));}
/* The song's land: crest, smooth shape, shape from further off, bars. */
vec4 ld(float x){float u=x*lay.x+lay.y;if(lay.z<.5)u=clamp(u,.0003,.9997);return texture(land,vec2(u,lay.z));}
/* The sound of a moment ago (u = when, b = which pitch); a made-up one where no song plays. */
float mem(float u,float b){return mix(.5*texture(past,vec2(u,b)).r+.5*texture(past,vec2(u-.004,b+.07)).r,.3+.5*ns(vec2(u*11.,b*9.+3.)),quiet);}
vec3 grad(vec3 lo,vec3 md,vec3 hi,float v){return mix(mix(lo,md,smoothstep(0.,.4,v)),hi,smoothstep(.25,1.,v));}
/* Light around the cover, with soft beams. */
vec3 shine(vec3 c,vec2 p,float much,float beams){vec2 q=p-S;float d=length(q),an=atan(q.x,q.y);float n0=ns(vec2(an*3.4+T*.08,T*.05))*(.5+.8*ns(vec2(an*8.-T*.06,3.+T*.03)));
  float ray=mix(.42,.34+.5*smoothstep(0.,1.,n0),beams);float g=(ray*exp(-d*1.15)*(.3+.42*mid)+.4*exp(-d*d*8.)+.3*exp(-d*1.9))*(.62+.42*rise+.16*kick)*much;return mix(c,SL,clamp(g,0.,.86));}
/* The last seconds of sound as light in the sky, trailing behind the cover. */
vec3 trail(vec2 p,float much){float dx=S.x-p.x,age=dx/2.9;if(dx<0.||age>1.||quiet>.5)return vec3(0);vec3 a=vec3(0);float base=HM*ld(p.x).g;
  for(int i=0;i<4;i++){float f=float(i),t=headp-age*.92,v=mem(t,.07+.22*f);
    float y0=mix(S.y-.07+.045*f,base+.09+.13*f+.05*sin(p.x*(1.9+f*.7)+T*(.22+.07*f)+f*2.),smoothstep(0.,.75,dx)),w=p.y-y0;
    float fold=.5+.5*ns(vec2(p.x*24.+f*9.+sin(p.y*6.+f),T*.45));a+=viv(mix(mix(C1,C2,f/3.),C3,.08+.22*v*v),1.35)*smoothstep(-.035,.03,w)*exp(-max(w,0.)*(6.4-3.2*v))*v*v*(1.1+.5*f)*fold;}
  return a*pow(1.-age,1.4)*smoothstep(0.,.3,dx)*much;}
float stars(vec2 p,float dens){p.y-=LIFT;vec2 g=p*19.,id=floor(g);float r=h1(id);return fine*step(1.-dens,r)*smoothstep(.12,0.,length(fract(g)-.5-.5*(vec2(h1(id+2.),h1(id+5.))-.5)))*(.5+.5*sin(T*(.6+r*2.)+r*90.));}
/* Thin drifting cloud. */
float haze(vec2 k,float sx,float sy,float seed){return fbm(vec2(k.x*sx+T*.016+seed,k.y*sy-T*.005));}
/* A row of round, solid clouds standing on y = 0: the distance to their edge. */
float puff(vec2 p,float w,float seed){float i=floor(p.x/w),d=9.;for(int k=-1;k<=1;k++){float n=i+float(k),r=hs(n+seed);if(r<.22)continue;vec2 q=p-vec2((n+.5+.34*(hs(n+seed+5.)-.5))*w,0.);float s=w*(.17+.15*r);
    float e=length(q-vec2(s*.1,s*.62))-s*.72;e=sm(e,length(q-vec2(s*.95,s*.3))-s*.5,s*.12);e=sm(e,length(q-vec2(-s*.85,s*.26))-s*.46,s*.12);e=sm(e,length(q-vec2(-s*.42,s*.82))-s*.42,s*.1);e=sm(e,length(q-vec2(s*1.55,s*.14))-s*.24,s*.1);e=sm(e,length(q-vec2(-s*1.4,s*.12))-s*.22,s*.1);
    d=min(d,max(e,-q.y));}return d;}
vec3 clouds(vec3 c,vec2 k,float y,float w,float seed,vec3 lit,vec3 low){vec2 q=vec2(k.x+T*.006*w*4.,k.y-y);float d=puff(q,w,seed);if(d>.1)return c;float e=smoothstep(.012,-.012,d)*(1.-smoothstep(0.,.35,SH));float sh=smoothstep(-.02,w*.42,q.y)+.22*(ns(q*vec2(9.,12.)/w*.35+seed)-.5);return mix(c,mix(low,lit,clamp(sh,0.,1.)),e*.96);}
/* Rolling hills further off: f = 0 near, 1, 2 far. They follow the song's shape loosely. */
float hill(float x,float f,float seed){return FS*(.07+(.2+.12*f)*(.45+.65*ld(x+.25*f).b)*(.45+ns(vec2(x/FS*(1.25-.3*f)+f*11.+seed,f))));}
float crag(float x,float f,float seed){x/=FS;return FS*(.07+(.2+.12*f)*(.45+.65*ld(x*FS+.25*f).b)*(.45+rdg(x*(1.5-.4*f)+f*9.+seed)*.75+.25*rdg(x*4.6+f*3.+seed))*1.3);}
vec3 layer(vec3 c,vec2 p,float y,float f,vec3 near_,vec3 far_,float mist){vec3 h=mix(far_,near_,1.-f*.36);h+=SL*(.16+.1*f)*exp(-abs(p.x-S.x)*.8)*(.3+.7*exp(-(y-p.y)*10.));h=mix(h,mix(C1,C3,.2)*.5,mist*exp(-p.y*5./FS));return on(c,h,p.y-y);}
float bars(vec2 p,vec4 l,float bar){return bar*smoothstep(PX,-PX,p.y-HM*l.a);}
/* Things standing on the land every b: which one is nearest, and where its foot is. */
vec3 foot(float x,float b,float seed){float n=floor(x/b),cx=(n+.5+.5*(hs(n+seed)-.5))*b;return vec3(cx,HM*ld(cx).g,hs(n+seed+9.));}
vec3 bird(vec3 c,vec2 p,float s,vec3 col,float seed){float f=.5+.5*sin(T*5.+seed*7.);float y=abs(p.x)*(.25+.55*f)-p.x*p.x*(.5+f)/s;float d=max(abs(p.y-y)-s*.09*(1.-abs(p.x)/s),abs(p.x)-s);return on(c,col,d);}
/* Specks of light floating up (or down). */
vec3 specks(vec2 p,vec3 col,float up,float dens,float size){vec3 a=vec3(0);for(int i=0;i<3;i++){float f=float(i),sc=5.+f*3.;vec2 q=p*sc;q.y-=T*(.22+.1*f)*up*(1.+rise*.7);q.x+=.4*sin(T*.24+f*2.+p.y*2.);vec2 id=floor(q),c=fract(q)-.5;float r=h1(id+f*31.);if(r<1.-dens)continue;c-=(vec2(h1(id+3.),h1(id+7.))-.5)*.6;
    float s=mix(.03,.075,h1(id+11.))*size,tw=.3+.7*pow(.5+.5*sin(T*(.8+r*1.6)+r*60.),2.);a+=col*(smoothstep(s,0.,length(c))+.22*exp(-length(c)*14.))*tw*(.35+.75*high);}return a*fine;}
vec3 rain(vec2 p,vec3 col,float slant){vec3 a=vec3(0);for(int i=0;i<3;i++){float f=float(i);vec2 q=p*vec2(34.-f*8.,2.6-f*.5);q.x+=p.y*slant;q.y+=T*(3.4-f*.6)+hs(floor(q.x)+f*30.)*9.;float r=h1(vec2(floor(q.x),floor(q.y)+f*7.));a+=col*step(.72,r)*smoothstep(.13,0.,abs(fract(q.x)-.5))*smoothstep(0.,.5,fract(q.y))*smoothstep(1.,.6,fract(q.y))*.14;}return a;}
`

// What a scene may leave to the kit. A scene that has its own version defines the name first.
export const DEFAULTS = `
#ifndef ORB
#define ORB 0.
#endif
#ifndef REACH
#define REACH 1.5
#endif
#ifndef MOON
#define MOON 1.
#endif
#ifndef MIRROR
#define MIRROR 1.
#endif
#ifndef RIM
#define RIM 1.
#endif
#ifndef MIST
#define MIST .14
#endif
#ifndef THINGS
vec3 things(vec2 p,vec3 c){return c;}
#endif
#ifndef AIR
vec3 air(vec2 p){return specks(p,mix(SL,C3,.4)*.6,.6,.28,1.);}
#endif
#ifndef GROUND
/* Lit where the song has been, dark where it still has to go. */
vec3 ground(vec2 p,float y,float dn,vec4 l,float done,vec3 t,float bar,float nr){float in1=bar*smoothstep(PX,-PX,p.y-HM*l.a);
  vec3 lit=mix(mix(C0,C1,.6)*.5,t,.24+.66*exp(-dn*5.))*(.56+.5*in1);lit+=SL*nr*.42*exp(-dn*7.);vec3 dk=mix(C0*.34,C2*.3,.4)*(.8+.75*in1)+C1*.06*in1+SL*.24*nr*exp(-dn*9.);return mix(dk,lit,done);}
#endif
#ifndef FLOOR
vec3 floor_(vec2 p,vec3 c,float d){return c*mix(.8,.13,smoothstep(0.,.27,d))+C0*.05;}
#endif
/* The cover, turning like a record, with the spectrum as its rays. */
vec3 disc(vec2 p,vec3 c){vec2 q=p-S;float d=length(q),r=SR*(1.+.03*kick+.015*bass);
  if(cover<.5){if(ORB<=0.)return c;r=ORB;c+=SL*.32*exp(-max(d-r,0.)*7.);vec3 m=MOON>.5?mix(SL,vec3(1),.72)*(1.06+.16*(ns(q*3.6/r)-.5)-.1*pow(d/r,4.)):mix(vec3(1.25),SL*1.1,.55*pow(d/r,3.));return on(c,m,d-r);}
  if(d<r*2.1){float a=atan(q.x,q.y)/6.28319+.5,n=60.,i=floor(a*n),f=fract(a*n)-.5,m=abs((i+.5)/n*2.-1.),v=spec(.02+.62*(1.-m)),l=r*(1.13+.62*v*v);
    float w=abs(f)/n*6.28319*d,b=smoothstep(.0062,.0062-1.5*PX,w)*smoothstep(r*1.09-PX,r*1.09+PX,d)*smoothstep(l+PX,l-PX,d);vec3 t=mix(texture(tint,vec2((i+.5)/n,.5)).rgb,vec3(1),.3);c=mix(c,t,b*.92)+t*.16*v*exp(-max(d-r,0.)*16.)*step(r,d);}
  float e=smoothstep(PX,-PX,d-r),k=d/r;if(e<=0.)return c;vec2 u=rot(spin)*q/r;vec3 a=texture(art,u*.5+.5).rgb;
  a*=1.-.3*smoothstep(.72,1.,k);a+=vec3(1)*(.2*smoothstep(1.,-.2,length((q/r-vec2(-.22,.5))*vec2(.95,1.5)))+.5*smoothstep(.93,.985,k)*(.4+.6*smoothstep(-.6,.9,q.y/r)));return mix(c,a,e);}
vec3 front(vec2 p,vec3 c){float y=crest(p.x),dn=y-p.y,m=smoothstep(PX,-PX,-dn),nr=exp(-abs(p.x-S.x)*1.5);c+=SL*.12*exp(-max(-dn,0.)*26.)*nr;if(m<=0.)return c;
  vec4 l=ld(p.x);float done=mix(smoothstep(PX,-PX,p.x-S.x),.62,quiet),z=fract((p.x+A*.5)/PX/5.),bar=smoothstep(.02,.2,z)*smoothstep(.62,.44,z)*fine*(1.-quiet);vec3 t=viv(mix(texture(tint,vec2(p.x/A+.5,.5)).rgb,C1,quiet),1.3);
  vec3 h=ground(p,y,dn,l,done,t,bar,nr);h+=RIM*mix(C3*.32,mix(C3,t,.3),done)*smoothstep(2.6*PX,.4*PX,dn)*(.4+.6*max(done*.7,nr));h=mix(h,SL*.6,MIST*exp(-p.y*11.)*(.4+.6*nr));return mix(c,h,m);}
/* Where the song is written, a day's sky is as deep as it is high up, and no sky is too bright. */
vec3 heaven(vec2 p){if(SH<=0.)return sky(p,p/K);if(MOON<.5)LIFT=SH*max(0.,TOP*.97-p.y)*.9;p.y+=LIFT;vec3 c=sky(p,p/K);return c*mix(1.,min(1.,.43/max(sqrt(dot(c*c,vec3(.21,.72,.07))),.001)),SH);}
vec3 world(vec2 p){vec3 c=heaven(p);c=far(p,p/K,c);c=disc(p,c);if(p.y<REACH)c=things(p,front(p,c));return c;}
void main(){vec2 f=gl_FragCoord.xy,cq=abs(f-clip.xy-clip.zw*.5)-clip.zw*.5+rad;float ed=length(max(cq,0.))+min(max(cq.x,cq.y),0.)-rad,e=clamp(.5-ed,0.,1.)*fade;if(melt>0.)e*=smoothstep(0.,melt,clip.y+clip.w-f.y);if(e<=0.)discard;
  PX=1./cam.y;A=box.z*PX;TOP=(box.w-cam.x)*PX;K=TOP/1.25;FS=pow(K,.4);MS=mark.z*pow(K,.75);vec2 p=vec2(f.x-box.x-box.z*.5,f.y-box.y-cam.x)*PX;
  /* The sky is clear and deep where the song is written on it. */
  SH=hush.z>0.&&p.y>0.?1.-smoothstep(.45,1.,length((p-hush.xy)/hush.zw)):0.;
  S=sunAt;if(cover>.5){vec4 at=ld(sunAt.x);float by=max(at.g,max(ld(sunAt.x+.014*A).g,ld(sunAt.x-.014*A).g));S.y=HM*mix(at.b,by,.72)+SR*.74+.012*sin(T*.6);}
  float d=max(-p.y,0.),rip=0.,z=1./(d+.06);vec2 q=p;
  if(p.y<0.){float n=ns(vec2(p.x*z*1.1,z*2.2+T*.7))-.5,n2=ns(vec2(p.x*z*3.4+5.,z*5.2-T*1.))-.5,am=(.05+.16*bass)*(d+.05);
    float ex=length(vec2(p.x-S.x,(d-.1)*2.6)),rg=kt*.7;rip=sin((ex-rg)*42.)*exp(-pow((ex-rg)*6.,2.))*exp(-kt*2.2)*cover;
    q=vec2(p.x+(n+.5*n2)*am*1.5+rip*.01,max(.002,d*1.85+(n*.7+n2*.5)*am*2.+rip*.02));if(MIRROR<.5)q=vec2(p.x,.004);}
  vec3 c=world(q);
  if(p.y<0.){c=floor_(p,c,d);if(MIRROR>.5){float gl=pow(ns(vec2(p.x*z*7.,z*12.+T*1.6)),7.);c+=mix(SL,C3,.4)*gl*exp(-abs(p.x-S.x)*max(2.2,4.4-6.*d))*(.8+3.*high+rise)*(1.-smoothstep(.06,.3,d))*fine;c+=C3*max(rip,0.)*.1;c+=SL*.22*exp(-d*70.)*(.25+.75*exp(-abs(p.x-S.x)));}}
  if(cover*fine>.5&&abs(p.x-S.x)<3.*PX&&p.y<S.y-SR*.9)c=mix(c,vec3(1),smoothstep(1.35*PX,.5*PX,abs(p.x-S.x))*(p.y>0.?.92:.5*exp(p.y*9.)));
  c+=air(p)*(p.y>0.?1.:.25)*(1.-.8*SH);c=c/(1.+max(c-.8,0.)*.95);if(rim>0.)c=mix(c,vec3(1),max(.85*smoothstep(-3.,-1.,ed),.5*exp(ed/rim)));o=vec4(c+(h1(f+fract(T))-.5)/200.,1.)*e;}`

/** What a tile shows while the graphics card is still preparing its scene. */
export const PLAIN = `#version 300 es
precision highp float;out vec4 o;uniform vec4 box,clip;uniform float rad,fade;uniform vec3 C0,C1,C2;
void main(){vec2 f=gl_FragCoord.xy,cq=abs(f-clip.xy-clip.zw*.5)-clip.zw*.5+rad;float e=clamp(.5-(length(max(cq,0.))+min(max(cq.x,cq.y),0.)-rad),0.,1.)*fade;if(e<=0.)discard;
  float v=(f.y-box.y)/box.w;o=vec4(mix(mix(C0*.35,mix(C1,C2,.4)*.6,smoothstep(.1,.35,v)),C0*.7,smoothstep(.35,1.,v)),1.)*e;}`
