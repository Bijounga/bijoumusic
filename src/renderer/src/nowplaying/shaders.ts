// The drawing programs (GLSL) behind the Now Playing visuals: each one works out the color of
// every point of the picture from the sound, the beat and the song's cover. They came from the
// example page in now-playing-effects/stage.html, where they can be tried on their own.
//
// HEAD holds what every program shares: the picture size (R), the clock (T), the live sound
// (bass, mid, high, kick = the last beat fading, kt = seconds since it), how far the song has
// opened up (rise), the cover (art) and its four colors (C0 deep, C1 main, C2 second, C3 light).
// KIT, MAT and MORE are smaller sets of helpers used by a few of them.

/** One triangle that covers the whole picture. */
export const FULL = `#version 300 es
out vec2 uv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=p;gl_Position=vec4(p*2.-1.,0,1);}`

export const HEAD = `#version 300 es
precision highp float;in vec2 uv;out vec4 o;uniform vec2 R;uniform float T,dt,bass,mid,high,kick,kt,rise,hasArt,night;uniform vec3 C0,C1,C2,C3;uniform sampler2D art,aud,prev;uniform vec4 drop[6];
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*ns(p);p=p*2.03+7.1;a*=.5;}return s;}
float spec(float x){return texture(aud,vec2(x,1./6.)).r;}float wav(float x){return texture(aud,vec2(x,.5)).r*2.-1.;}float cap(float x){return texture(aud,vec2(x,5./6.)).r;}
vec3 viv(vec3 c,float k){float g=dot(c,vec3(.3,.55,.15));return max(mix(vec3(g),c,k),0.);}
float box(vec2 p,float b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
vec3 fin(vec3 c){c*=1.-.32*pow(length((uv-.5)*vec2(1.05,1.)),2.4)*1.6;c=c/(1.+max(c-.82,0.)*.9);return c+(h1(uv*R+fract(T))-.5)/200.;}
`;
export const SCENE = HEAD+`
const float HZ=-.185;
const vec3 GOLD=vec3(1.,.8,.5);
vec3 day(vec2 p){vec2 s=vec2(0.,mix(-.24,.1,rise));float d=length(p-s),an=atan(p.x-s.x,p.y-s.y);float y=p.y+.05*sin(p.x*1.3);
  vec3 lo=mix(GOLD,C1,.3),md=C1*vec3(1.,.9,1.),hi=mix(C2*.62,C0,.35);vec3 c=mix(lo,md,smoothstep(-.2,.08,y));c=mix(c,hi,smoothstep(.02,.5,y));c*=.3+.52*rise;
  float n0=ns(vec2(an*3.6+T*.085,T*.05))*(.5+.8*ns(vec2(an*8.-T*.065,3.+T*.03)));float ray=hasArt>.5?.05+.95*smoothstep(.1,.8,n0):mix(.42,.16+.6*smoothstep(.05,1.05,n0),smoothstep(.03,.32,d));
  c+=mix(GOLD,C3,.45)*ray*exp(-d*1.55)*(.1+.8*rise)*(.55+.6*mid);c+=mix(GOLD,C3,.35)*((hasArt>.5?.3:.42)*exp(-d*d*13.)+.24*exp(-d*3.2))*(.3+.7*rise+.16*kick);
  float cl=smoothstep(.45,.78,fbm(vec2(p.x*1.4+T*.022,p.y*4.2-T*.005)));vec3 cc=mix(mix(GOLD,C3,.35),C1,smoothstep(-.1,.4,p.y));return mix(c,cc*(.34+.6*rise),cl*.5*smoothstep(-.17,.12,p.y)*(1.-.35*smoothstep(.2,.5,p.y)))+(hasArt>.5?0.:1.)*mix(GOLD,C3,.6)*(smoothstep(.084,.078,d)*.7+.35*exp(-d*9.))*(.35+.65*rise);}
vec3 dark(vec2 p){vec3 c=mix(C0*.5,C0*.12,smoothstep(-.2,.5,p.y));vec2 g=p*vec2(46.),id=floor(g);float r=h1(id);
  c+=vec3(.9)*step(.93,r)*smoothstep(.16,.0,length(fract(g)-.5-.3*(vec2(h1(id+2.),h1(id+5.))-.5)))*(.35+.65*sin(T*(.6+r*2.)+r*90.)*.5+.3)*smoothstep(-.15,.2,p.y);
  for(int i=0;i<3;i++){float f=float(i),x=p.x+.12*sin(p.y*3.+T*.17+f);float y0=.02+.1*f+.09*sin(x*(1.5+f*.5)+T*(.16+.05*f)+f*2.1)+.09*(ns(vec2(x*2.6+f*9.,T*.14))-.5);float v=p.y-y0;
    float fold=.35+.65*ns(vec2(x*17.+f*13.+2.*sin(x*4.+T*.2),T*.35+f));fold*=.6+.8*ns(vec2(x*3.-T*.1,f*4.));
    float a=smoothstep(-.035,.025,v)*exp(-max(v,0.)*(6.2-2.6*mid-f*.8))*fold;c+=mix(C1,C2,clamp(v*3.+f*.28,0.,1.))*a*(.42+.75*mid+.3*rise+.16*kick);}return c;}
vec3 land(vec2 p,vec3 c){for(int i=0;i<3;i++){float f=float(i),x=p.x*(1.25+f*.75)+f*17.3+T*.008*(f+1.);float n=night>.5?1.-abs(ns(vec2(x*1.7,f))*2.-1.)*.75-.32*ns(vec2(x*6.,f+4.)):ns(vec2(x,f))*.8+.2*ns(vec2(x*2.7,f+9.));
    float y=HZ+.012+(night>.5?.21:.17)*(1.-f*.3)*n+.05*spec(.04+abs(p.x)*.45)*(.4+f*.4);float m=smoothstep(.0025,-.0025,p.y-y);
    vec3 h=night>.5?mix(C0*.42,C0*.09,f*.5):mix(mix(C1,GOLD,.35)*(.34+.42*rise),mix(C0,C2,.42)*(.42+.4*rise),(f+.6)/2.6);h+=(night>.5?C1*.16:GOLD*.5*rise)*exp(-(y-p.y)*34.);c=mix(c,h,m);}return c;}
vec3 world(vec2 p){vec3 c=land(p,night>.5?dark(p):day(p));
  if(hasArt>.5){vec2 q=p-vec2(0.,.098+.007*sin(T*.7));float b=.198*(1.+.028*kick+.02*bass),d=box(q,b,.02);c+=(night>.5?C1*.35:GOLD*.5)*exp(-max(d,0.)*13.)*(.35+.5*bass);c*=1.-.35*exp(-max(box(q+vec2(0.,.02),b,.03),0.)*24.);
    vec3 a=texture(art,q/b*.5+.5).rgb;a+=.1*smoothstep(.0,.9,q.y/b*.5+.5-abs(q.x/b)*.2)*vec3(1.);c=mix(c,a,smoothstep(.0022,-.0022,d));}return c;}
vec3 motes(vec2 p){vec3 a=vec3(0);float dir=night>.5?-1.:1.;for(int i=0;i<4;i++){float f=float(i),sc=4.2+f*2.6;vec2 q=p*sc;q.y-=dir*T*(.2+.09*f)*(1.+rise*.6);q.x+=.4*sin(T*.22+f*2.+p.y*2.);vec2 id=floor(q),c=fract(q)-.5;float r=h1(id+f*31.);if(r<(night>.5?.5:.7))continue;
    c-=(vec2(h1(id+3.),h1(id+7.))-.5)*.62;float an=T*(r-.75)*2.,s=(night>.5?1.:.62)*mix(.02,.062,h1(id+11.));c=mat2(cos(an),-sin(an),sin(an),cos(an))*c;float m=night>.5?smoothstep(s*1.1,0.,length(c)):smoothstep(.014,0.,max(abs(c.x),abs(c.y))-s)+.3*exp(-length(c)*15.);
    float tw=.3+.7*pow(.5+.5*sin(T*(.8+r*1.6)+r*60.),2.);a+=(night>.5?mix(C1,C3,.6):mix(r>.86?GOLD:C1,C3,.25))*m*tw*(.45+.9*high)*(night>.5?.6:.35+.75*rise);}return a;}
void main(){vec2 p=(uv-.5)*vec2(R.x/R.y,1.);vec3 c;
  if(p.y>HZ)c=world(p);else{float d=HZ-p.y,z=1./(d+.055),w=ns(vec2(p.x*z*1.3,z*2.4+T*.75))-.5,w2=ns(vec2(p.x*z*3.6+5.,z*5.5-T*1.1))-.5;
    float e=length(vec2(p.x,(d-.1)*2.7)),rg=kt*.62,rip=sin((e-rg)*48.)*exp(-pow((e-rg)*7.,2.))*exp(-kt*2.1);float am=(.05+.2*bass)*(d+.03);
    vec2 q=vec2(p.x+(w+.5*w2)*am*1.7+rip*.012,2.*HZ-p.y+(w*.7+w2*.5)*am*1.9+rip*.02);q.y=max(q.y,HZ+.001);c=world(q)*mix(.86,.5,smoothstep(0.,.33,d))+C0*.1;
    float g=pow(ns(vec2(p.x*z*8.,z*13.+T*1.7)),8.);c+=C3*g*exp(-abs(p.x)*(night>.5?1.5:3.2))*(.35+2.4*high)*(night>.5?.4:.3+rise);c+=C3*max(rip,0.)*.14;c+=C3*.12*exp(-d*90.)*(.3+rise);}
  c+=motes(p);o=vec4(fin(c),1.);}`;
/* Pond: a real little water simulation; every beat is a drop landing on the cover. */
export const POND_SIM = HEAD+`void main(){vec2 e=1./vec2(textureSize(prev,0));vec4 c=texture(prev,uv);float n=texture(prev,uv+vec2(e.x,0)).r+texture(prev,uv-vec2(e.x,0)).r+texture(prev,uv+vec2(0,e.y)).r+texture(prev,uv-vec2(0,e.y)).r;
  float v=(n*.5-c.g)*.991;for(int i=0;i<6;i++){float d=length((uv-drop[i].xy)*vec2(R.x/R.y,1.));float k=d/drop[i].z;k*=k;v-=drop[i].w*(1.-k)*exp(-k);}o=vec4(clamp(v,-2.,2.),c.r,0,1);}`;
export const POND = HEAD+`void main(){vec2 e=1./vec2(textureSize(prev,0));float A=R.x/R.y;vec2 g=vec2(texture(prev,uv+vec2(e.x,0)).r-texture(prev,uv-vec2(e.x,0)).r,texture(prev,uv+vec2(0,e.y)).r-texture(prev,uv-vec2(0,e.y)).r);
  g+=.05*(vec2(ns(uv*vec2(A,1.)*5.+T*.22),ns(uv*vec2(A,1.)*5.+9.-T*.2))-.5);vec2 p=(uv-.5)*vec2(A,1.)+g*.3;
  vec3 bg=hasArt>.5?textureLod(art,p/A+.5,4.6).rgb:mix(C0,C2,smoothstep(-.5,.5,p.y+.3*fbm(p*2.)));bg=viv(bg,1.7);bg=mix(bg,mix(C0,C2,uv.y*.8),.45)*(.86+.14*bass);
  float ca=pow(1.-abs(ns(p*7.+vec2(T*.25,0.))-ns(p*7.3-vec2(0.,T*.21)+4.)),7.)*ns(p*3.+T*.1);bg*=1.12;bg+=mix(C1,C3,.4)*ca*.1;vec3 c=bg;
  if(hasArt>.5){float b=.34,d=box(p,b,.02);c*=1.-.5*exp(-max(d,0.)*11.);vec3 a=texture(art,p/b*.5+.5).rgb*.96;a+=C3*ca*.09;c=mix(c,a,smoothstep(.004,-.004,d));}
  float l=dot(normalize(vec3(-g*8.,1.)),normalize(vec3(-.35,.6,.75)));c*=.62+.52*l;c+=C3*pow(max(l,0.),26.)*smoothstep(.004,.05,length(g))*.6;c+=C1*length(g)*.7;o=vec4(fin(c),1.);}`;
/* Butterfly: the sound wave mirrored into wings, with a zooming trail behind it. */
export const WING = `float wing(vec2 p){float a=atan(p.y,abs(p.x))/1.5708,b=.12+1.18*exp(-pow((a-.4)/.31,2.))+.86*exp(-pow((a+.52)/.24,2.));float j=wav(.04+.44*abs(a))*.6+wav(.5+.4*abs(a))*.4;return length(p)-(.03+b*(.145+.075*bass+.02*kick)+j*.17*(.55+.6*bass)*b);}`;
export const FLY_SIM = HEAD+WING+`void main(){float A=R.x/R.y;vec2 p=(uv-.5)*vec2(A,1.);float r=length(p),an=.007*sin(T*.11)+.008*sin(r*7.-T*.35);float z=1.-(.0125+.007*bass);vec2 q=mat2(cos(an),-sin(an),sin(an),cos(an))*vec2(abs(p.x),p.y)*z;q+=.0011*vec2(sin(q.y*8.+T*.5),cos(q.x*7.-T*.4));
  float v=texture(prev,q/vec2(A,1.)+.5).r*.978-.0009;float d=wing(p);v=mix(v,.1+.25*mid,smoothstep(.012,-.012,d));v=max(v,smoothstep(.014,.0,abs(d))*(.42+.5*bass));v=max(v,smoothstep(.02,.0,abs(r-.3-.03*sin(atan(p.y,p.x)*4.+T)))*kick*.95);o=vec4(clamp(v,0.,1.),0,0,1);}`;
export const FLY = HEAD+WING+`void main(){vec2 p=(uv-.5)*vec2(R.x/R.y,1.);float v=texture(prev,uv).r,r=length(p);vec2 e=2./vec2(textureSize(prev,0));float gx=texture(prev,uv+vec2(e.x,e.y)).r-texture(prev,uv-vec2(e.x,e.y)).r;
  vec3 c=mix(C0*.2,C0*.95,smoothstep(0.,.22,v));c=mix(c,C2,smoothstep(.16,.46,v));c=mix(c,C1,smoothstep(.42,.78,v));if(hasArt>.5){vec3 a=viv(textureLod(art,p*.62+.5+gx*.1,3.6).rgb,1.5);c=mix(c,c*.55+a*(v*1.15+.05),.5);}c*=1.+1.7*gx;c+=C2*.1*exp(-r*2.4)*(.4+bass);
  float d=wing(p),i=smoothstep(.004,-.004,d);c=mix(c,mix(C0*.55,C2*.9,smoothstep(-.2,.02,d)),i*.72);c+=C1*exp(-abs(d)*38.)*(.3+.45*bass);c=mix(c,C3,smoothstep(.0062,.0022,abs(d)));float y=wav(.03+abs(p.x)*.5)*.13*smoothstep(.02,.3,abs(p.x))*exp(-abs(p.x)*.6);c=mix(c,C3,smoothstep(.0045,.0012,abs(p.y-y))*smoothstep(.0,.03,d)*.85);o=vec4(fin(c),1.);}`;
export const BARS = HEAD+`void main(){float A=R.x/R.y,n=floor(clamp(A*27.,24.,60.)),x=uv.x*n,i=floor(x),f=fract(x),fl=.2;vec2 w=uv;float k=1.;if(uv.y<fl){w.y=2.*fl-uv.y;k=.3*smoothstep(0.,fl,uv.y);w.x+=.004*sin(uv.y*90.+T*2.);}
  float u=(i+.5)/n,s=spec(u)*.66,c1=cap(u)*.66,y=w.y-fl;vec3 bg=hasArt>.5?textureLod(art,(uv-.5)*vec2(1.,1./A)+.5,5.).rgb:C0;bg=mix(bg,C0,.5)*.3;
  vec3 pic=hasArt>.5?texture(art,(w-vec2(.5,.56))*vec2(1.,1./A)+.5).rgb:mix(C2,C3,y*1.5);pic=mix(pic,mix(C2,mix(C1,C3,smoothstep(.3,.62,y)),smoothstep(0.,.34,y)),hasArt>.5?.42:0.)*1.05;pic=viv(pic,1.65)*1.25+.07;
  float in1=smoothstep(.0,.06,f-.09)*smoothstep(.0,.06,.91-f);float seg=smoothstep(.0,.12,fract(y*46.)-.12);float bar=step(y,s)*step(0.,y)*in1*mix(1.,seg,.55);float cp=step(abs(y-c1-.012),.0045)*in1;
  vec3 c=bg+mix(vec3(0),pic,bar)*k+C3*cp*k;c+=C1*.1*exp(-abs(uv.y-fl)*14.)*(.4+bass);o=vec4(fin(c),1.);}`;
/* Orb: rings inside rings, each one moved by its own slice of the sound; the cover is the label. */
export const ORB = HEAD+`void main(){vec2 p=(uv-.5)*vec2(R.x/R.y,1.);float L=length(p),an=atan(p.y,p.x);vec2 eye=.074*vec2(cos(T*.45)+.45*sin(T*1.03+1.),sin(T*.62)+.45*cos(T*1.17))*(1.+.35*mid);float R0=.365*(1.+.06*bass+.02*kick);
  vec3 c=mix(C0*.2,C0*.05,smoothstep(.1,.95,L));float w=smoothstep(R0,.75,L),fd=L-R0-.07*w*sin(an*3.+T*.35)-.16*w*(ns(p*2.6+vec2(T*.12,-T*.09))-.5)-.03*bass;
  float ln=abs(fract(fd*19.-T*.16)-.5)*2.;c+=mix(C2,C1,.35)*smoothstep(.12,.0,ln-.02)*step(R0,L)*exp(-(L-R0)*2.7)*(.26+.75*mid);c+=C1*.42*exp(-max(L-R0,0.)*8.5)*(.3+.7*bass);
  for(int i=0;i<9;i++){float k=float(i)/8.,s=spec(.04+k*.62);vec2 q=p-eye*k*1.45;float a=atan(q.y,q.x),r=R0*pow(1.-k*.62,1.08)*(1.+.085*s*(i==0?0.:1.)+.012*s*sin(a*(3.+float(i))+T*(1.+k))+(.055+.05*mid)*k*(1.-k)*4.*sin(a*2.+T*.55+k*2.4));float d=length(q)-r;
    vec3 h=k<.5?mix(C1,C2,k*2.):mix(C2,C0*.55,k*2.-1.);h*=.84+.34*(q.y/r)+.3*s;c*=1.-.34*exp(-max(d,0.)*42.)*(i==0?.0:1.);c=mix(c,h,smoothstep(.0017,-.0017,d));c+=C3*.16*smoothstep(.0035,.0,abs(d+.002))*smoothstep(-.4,1.,q.y/r);}
  vec2 q=p-eye*1.45;float r=.118*(1.+.05*kick),t=-T*.32;q=mat2(cos(t),-sin(t),sin(t),cos(t))*q;float d=length(q)-r;if(hasArt>.5)c=mix(c,texture(art,q/r*.5+.5).rgb*1.05,smoothstep(.0018,-.0018,d));c=mix(c,C0*.18,smoothstep(.0018,-.0018,length(q)-.011));o=vec4(fin(c),1.);}`;
/* Hologram: a tiny pixel canvas (lines, readouts, the cover) shown through an old dithered display. */
export const HOLO = HEAD+`uniform sampler2D holo;uniform float px;float b2(vec2 a){a=floor(a);return fract(a.x/2.+a.y*a.y*.75);}float b4(vec2 a){return b2(.5*a)*.25+b2(a);}float b8(vec2 a){return b4(.5*a)*.25+b2(a);}
void main(){vec2 g=vec2(textureSize(holo,0)),q=floor(uv*g);float gl=step(.985,h1(vec2(floor(q.y/3.),floor(T*9.))))*kick;q.x+=floor(gl*5.);vec3 t=texelFetch(holo,ivec2(q),0).rgb;float n=b8(q);vec3 c=floor(t*3.+n)/3.;
  vec3 b=vec3(0);for(int i=0;i<12;i++){float a=float(i)*2.4,r=.004+.0022*float(i);b+=texture(holo,uv+vec2(cos(a)*r*R.y/R.x,sin(a)*r)).rgb;}c+=b/12.*(.6+.3*bass);vec2 f=fract(uv*g);c*=.8+.2*smoothstep(0.,.3,f.y)*smoothstep(1.,.7,f.y);c+=C2*.02;o=vec4(fin(c),1.);}`;
export const KIT = `uniform sampler2D ink,strip;uniform float prog,spin,stripA;const vec2 LT=vec2(-.55,.835);
float rb(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}float cb(vec2 p,vec2 b,float c){vec2 q=abs(p)-b;return max(max(q.x,q.y),(q.x+q.y+c)*.7071);}
float sg(vec2 p,vec2 a,vec2 b){vec2 q=p-a,d=b-a;return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.));}mat2 ro(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float ringText(vec2 q,float r0,float h,float turn){float N=max(1.,floor(6.2832*r0/(h*stripA)+.5)),r=length(q),a=-atan(q.y,q.x)/6.2832+turn;float v=(r-r0)/h+.5;return v<0.||v>1.?0.:textureGrad(strip,vec2(a*N,v),vec2(.002,0.),vec2(0.,.02)).a;}
`;
/* Turntable: a little machine that plays the song. The needle is the song position, the label is the cover. */
export const MAT = `float PX;vec2 G(float d){vec2 g=vec2(dFdx(d),dFdy(d));return g/max(length(g),1e-7);}
void lay(inout vec3 c,float d,float sh,vec3 col,float bev){vec2 g=G(d);float k=dot(g,LT),s=max(d,0.)/(sh*(1.-.62*k));c*=1.-.72*exp(-s*s*1.5);float e=smoothstep(-bev,-bev*.15,d);col*=1.+k*e*.6;col+=pow(max(k,0.),4.)*e*.3;c=mix(c,col,smoothstep(PX,-PX,d));}
void rod(inout vec3 c,float d,float w,float sh,vec3 col,float metal){vec2 g=G(d);float t=clamp(d/w,0.,1.),k=dot(g,LT);float s=max(d-w,0.)/(sh*(1.-.62*k));c*=1.-.7*exp(-s*s*1.5);vec3 n=vec3(g*t,sqrt(max(1.-t*t,0.)));float l=dot(n,normalize(vec3(LT,.75)));
  vec3 a=col*(.16+.85*max(l,0.));a+=col*metal*.55*smoothstep(.1,.0,abs(dot(n.xy,LT)+.62));a+=pow(max(l,0.),26.)*(.35+.5*metal);c=mix(c,a,smoothstep(PX,-PX,d-w));}`;
export const DECK = HEAD+KIT+`uniform sampler2D vin,scr;`+MAT+`
void main(){float A=R.x/R.y,z=max(1.,1.6/A);PX=1.1/R.y*z;vec2 p=(uv-.5)*vec2(A,1.)*z;vec2 orb=vec2(-.035,.285),rc=vec2(.275,-.055),pv=vec2(.705,.285);
  vec3 c=mix(C0*.2,C0*.05,smoothstep(.2,1.,length(p)))+C2*.05*exp(-length(p-orb)*2.);vec2 cr=abs(fract(p*4.+.5)-.5);c+=C2*.16*step(max(min(cr.x,cr.y)*90.,max(cr.x,cr.y)*16.),.5);
  rod(c,abs(abs(p.y)-.345),.016,.03,vec3(.2,.2,.23),.7);
  vec3 iv=mix(vec3(.8,.79,.82),C3,.35);
  // perforated plate, then the painted board
  float d=rb(p-vec2(-.01,0.),vec2(.755,.42),.022);vec2 hh=fract(p*82.)-.5;vec3 col=vec3(.43,.43,.48)*(.86+.28*(p.y-.4*p.x));col*=1.-.68*smoothstep(.33,.24,length(hh));lay(c,d,.05,col,.007);
  d=min(cb(p-vec2(-.315,-.045),vec2(.385,.335),.1),cb(p-vec2(.16,.205),vec2(.46,.165),.07));col=iv*(.79+.22*(p.y-.5*p.x)+.025*ns(p*240.));col+=C2*.4*exp(-length(p-orb)*7.)*(.25+.75*mid);col=mix(col,vec3(.16),.75*smoothstep(PX,0.,abs(d+.014)-.0007));
  vec4 k=texture(ink,uv);col=col*(1.-k.a)+k.rgb;lay(c,d,.035,col,.0045);
  for(int i=0;i<4;i++){vec2 q=p-(i==0?vec2(-.665,.2):i==1?vec2(-.6,-.345):i==2?vec2(.565,.335):vec2(-.255,-.345));lay(c,length(q)-.0095,.01,vec3(.55)*(1.-.6*step(abs(q.x+q.y),.0022)),.003);}
  // the lamp: the cover's own colors, swirling
  lay(c,length(p-orb)-.094,.03,vec3(.13),.012);{vec2 q=(p-orb)/.079;float rr=length(q);vec2 w=q*(.62+.3*rr)+.55*vec2(ns(q*1.7+T*.3),ns(q*1.7+7.-T*.26))-.27;vec3 a=hasArt>.5?viv(textureLod(art,w*.42+.5,3.2).rgb,1.8)*1.25:mix(C2,C1,ns(w*3.));a=mix(a,mix(C2,C1,ns(w*2.4+T*.2)),.42);a*=.5+.75*mid+.3*kick;a+=C3*pow(max(1.-rr,0.),1.6)*.5*(.4+mid);a*=1.-.5*pow(rr,5.);a+=.5*smoothstep(.34,.0,length(q-vec2(-.36,.45)));c=mix(c,a,smoothstep(PX/.079,-PX/.079,rr-1.));c+=mix(C2,C1,.4)*exp(-max(length(p-orb)-.079,0.)*24.)*.3*(.3+mid)*step(1.,rr);}
  // meter tubes inside a copper loop, a pulse of light runs round it on each beat
  vec2 lc=vec2(-.405,.165);d=abs(rb(p-lc,vec2(.165,.13),.05));rod(c,sg(p,vec2(-.24,.232),vec2(-.135,.27)),.0105,.022,vec3(.93,.5,.25),1.);rod(c,d,.0125,.028,vec3(.95,.52,.27),1.);float la=atan(p.y-lc.y,p.x-lc.x)/6.2832,pu=fract(la-.06+kt*.85);c+=mix(C1,C3,.5)*smoothstep(.0125,.0,d)*exp(-pu*9.)*exp(-kt*1.6)*1.2;
  for(int i=0;i<7;i++){float f=float(i),x=lc.x-.111+f*.037,v=spec(.05+f*.115);vec2 q=p-vec2(x,lc.y);float t=sg(q,vec2(0.,-.082),vec2(0.,.082));rod(c,t,.0125,.012,vec3(.17,.17,.2),.25);float lit=smoothstep(.012,-.004,q.y+.088-.176*v)*smoothstep(.0098,.0072,t);vec3 h=mix(C2,C1,clamp((q.y+.09)/.17,0.,1.));c=mix(c,h*1.1+.25*smoothstep(.006,.0,abs(q.x+.002)),lit);c+=h*exp(-t*70.)*.22*v;}
  // knob with a lit ring, screen, keys
  {vec2 q=p-vec2(-.655,.29);float l=length(q),a=atan(q.x,q.y)/3.1416;lay(c,l-.076,.03,vec3(.16,.16,.18),.01);c=mix(c,mix(vec3(.05),C1,step(a*.62+.5,.12+.76*mid)*step(abs(a),.8)),smoothstep(.0042,.003,abs(l-.064)));lay(c,l-.05,.02,vec3(.6,.6,.64)*(.8+.35*pow(abs(cos(atan(q.y,q.x)-2.2)),6.)),.008);vec2 e=ro((mid-.5)*4.2)*q;c=mix(c,vec3(.95,.52,.27),smoothstep(PX,-PX,rb(e-vec2(0.,.03),vec2(.0035,.013),.003)));}
  {vec2 q=p-vec2(-.505,-.115);d=rb(q,vec2(.148,.088),.014);lay(c,d,.016,vec3(.07),.006);vec2 u=q/vec2(.138,.078);vec3 a=texture(scr,u*.5+.5).rgb*1.08+textureLod(scr,u*.5+.5,3.).rgb*.35;a*=.92+.08*sin(q.y*1500.);a+=.1*smoothstep(.0,.05,u.y*.5+u.x*.35-.32);c=mix(c,a,smoothstep(PX,-PX,rb(q,vec2(.138,.078),.009)));}
  for(int i=0;i<4;i++){vec2 q=p-vec2(-.292,-.045-.0465*float(i));float v=i==0?high:i==1?mid:i==2?bass:kick;vec3 h=i==3?C3:mix(C1,vec3(1.,.42,.16),.55-.15*float(i));lay(c,rb(q,vec2(.021,.0175),.004),.012,vec3(.1),.004);c=mix(c,h*(.16+1.05*v)+.25*v*exp(-dot(q,q)*9000.),smoothstep(PX,-PX,rb(q,vec2(.0145,.0115),.002)));c+=h*v*.2*exp(-length(q)*42.);}
  // the record
  {vec2 q=p-rc;float l=length(q),a=atan(q.y,q.x);lay(c,l-.385,.045,vec3(.2,.2,.23),.008);float gv=ns(vec2(l*330.,2.)),gb=smoothstep(.75,.8,ns(vec2(l*58.,9.)));vec3 v=vec3(.022)+.02*gv;float s1=pow(abs(cos(a-2.16)),22.),s2=pow(abs(cos(a-.62)),40.);v+=(mix(C2,C3,.35)*s1*.52+C1*s2*.34)*(.45+.75*gv)*(1.-.55*gb)*(.62+.5*mid);v+=C2*.05*(1.-smoothstep(.0,.38,l));v*=1.-.5*smoothstep(.004,.0,abs(l-.352));
    vec2 e=ro(spin)*q,vu=e/.74+.5;float gl=textureLod(vin,vu,4.6).a+.7*textureLod(vin,vu,3.).a;v=mix(v,mix(C1,C3,.45)*1.12,texture(vin,vu).a*.96);v+=mix(C1,C2,.25)*gl*(.22+.4*mid+.2*kick);lay(c,l-.37,.02,v,.004);vec3 lb=hasArt>.5?texture(art,e/.13*.5+.5).rgb:mix(C2,C1,.5+.5*sin(atan(e.y,e.x)*3.));lb*=.95+.12*dot(q,LT)/.13;lay(c,l-.13,.008,lb,.003);lay(c,l-.0125,.012,vec3(.72,.72,.76),.006);}
  // tonearm: swings in from the rim to the label as the song goes by
  {vec2 w=rc-pv;float D=length(w),L=.475,rr=mix(.35,.185,prog)+.0012*sin(spin*2.),th=acos(clamp((D*D+L*L-rr*rr)/(2.*D*L),-1.,1.)),b=atan(w.y,w.x)+th;vec2 u=vec2(cos(b),sin(b)),n=vec2(-u.y,u.x),tip=pv+u*L;
    lay(c,length(p-pv)-.084,.035,vec3(.2,.2,.22),.012);c=mix(c,C1*(.5+.8*bass),smoothstep(.0035,.0022,abs(length(p-pv)-.07)));rod(c,sg(p,pv-u*.05,pv-u*.105),.026,.04,vec3(.42,.42,.46),.8);rod(c,sg(p,pv-u*.05,tip-u*.03),.0085,.05,vec3(.95,.55,.3),1.);lay(c,length(p-pv)-.043,.02,vec3(.68,.68,.72),.014);lay(c,length(p-pv)-.02,.008,vec3(.95,.52,.27),.008);
    vec2 q=vec2(dot(p-tip+u*.012,u),dot(p-tip+u*.012,n));lay(c,rb(q,vec2(.034,.0155),.005),.028,vec3(.12),.005);c=mix(c,C1*(.7+.6*kick),smoothstep(PX,-PX,rb(q-vec2(.017,0.),vec2(.004,.009),.002)));c+=C1*.35*exp(-length(p-tip)*55.)*(.4+bass);}
  c+=mix(C2,C1,.5)*.045*bass;o=vec4(fin(c),1.);}`;
/* Poster: a techno print with the cover melted into a liquid disc. */
export const POSTER = HEAD+KIT+`float qn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}float sm(vec2 p){return qn(p*1.6)*.74+qn(mat2(.8,.6,-.6,.8)*p*3.1+3.7)*.26;}float ln(float d,float w,float e){return smoothstep(w+e,w,abs(d));}
// distance from a point that wanders round the disc, bent by two slow waves: read as bands, it gives large crescents
float lq(vec2 u){vec2 c=1.25*vec2(cos(T*.27+.6),sin(T*.36)),w=u+.2*vec2(sin(u.y*2.1+T*.41),cos(u.x*1.9-T*.33));w+=(.05+.05*bass)*vec2(sin(w.y*4.4-T*.6),cos(w.x*4.+T*.5));vec2 q=w-c;float d=length(q);return d*.37+.075*sin(atan(q.y,q.x)*2.+T*.23)*smoothstep(.05,.7,d)-T*.075;}
vec3 lp(float x){x=fract(x)*5.;int i=int(x);float f=fract(x);vec3 a,b;if(i==0){a=C1;b=C1*.62+C2*.16;f=smoothstep(.35,1.,f);}else if(i==1){a=C1*.62+C2*.16;b=mix(C0,C2,.18);f=smoothstep(.5,1.,f);}else if(i==2){a=mix(C0,C2,.18);b=mix(C2,C3,.62);f=smoothstep(.86,1.,f);}else if(i==3){a=mix(C2,C3,.62);b=C2;f=smoothstep(.12,.42,f);}else{a=C2;b=C1;f=smoothstep(.88,1.,f);}return mix(a,b,f);}
float ah(vec2 e,float s){return max(abs(e.x)*.87+e.y*.5-s*.5,-e.y-s*.5);}
void main(){float A=R.x/R.y,px=1.3/R.y;vec2 p=(uv-.5)*vec2(A,1.);
  float gr=fbm(p*5.+3.),fx=abs(p.x+.0035*(ns(p.yy*9.)-.5)),fy=abs(p.y-.02+.0035*(ns(p.xx*9.)-.5)),fo=exp(-fx*330.)+exp(-fy*330.);vec3 c=vec3(.052,.05,.056)*(.72+.6*gr);c*=1.+.32*(exp(-fx*16.)*sign(p.x)+exp(-fy*16.)*sign(p.y-.02));c+=C0*.05;float worn=.8+.34*ns(p*70.);
  vec2 q=p-vec2(.05,-.072);float l=length(q),a=atan(q.y,q.x),R0=.288*(1.+.018*kick+.03*bass);vec2 u=q/R0;
  // liquid
  float e1=.02,n=lq(u);vec2 dn=vec2(lq(u+vec2(e1,0.))-n,lq(u+vec2(0.,e1))-n)/e1;float rr=min(length(u),1.);
  vec3 ir=lp(n),pic=hasArt>.5?viv(textureLod(art,u*(.34+.1*rr*rr)+dn*.24+.5,1.4).rgb,1.7):ir;vec3 b=mix(ir,pic*1.1,.3)*(.94+.16*mid);
  vec3 nn=normalize(vec3(u*(.55+.5*rr*rr*rr)-dn*.55,1.));float sp=max(dot(nn,normalize(vec3(-.42,.6,.68))),0.);b=viv(b,1.28)*(.74+.4*sp);b+=mix(C3,vec3(1.),.5)*(pow(sp,46.)*.42+pow(max(dot(nn,normalize(vec3(.66,-.42,.55))),0.),30.)*.2);b=mix(b,mix(C2,C3,.5),.42*smoothstep(.9,.99,rr)*smoothstep(-.1,.9,dot(u,normalize(vec2(-.5,.8)))));b*=1.-.62*pow(rr,9.);b+=C1*.1*kick*(1.-rr);
  c=mix(c,vec3(.012),smoothstep(px,-px,l-R0*1.06));c=mix(c,b,smoothstep(px,-px,l-R0));
  // printed rings; the segments are a live meter
  vec3 k1=C1*worn,k2=mix(C2,C1,.12)*worn;c=mix(c,k1,ln(l-R0*1.075,.0022,px));float sa=abs(atan(q.x,q.y))/3.1416,sn=36.,sf=fract(sa*sn),sv=spec(.03+.92*(floor(sa*sn)+.5)/sn);float body=step(.16,sf)*step(sf,.84);float ro0=(l-R0*1.105)/(R0*.15);c=mix(c,k1*.3,body*step(0.,ro0)*step(ro0,.16));c=mix(c,mix(k1,C3,.35*smoothstep(.5,1.,ro0)),body*step(0.,ro0)*step(ro0,.16+.84*sv));
  float tx=ringText(q,R0*1.315,.021,T*.012);c=mix(c,k1,tx*smoothstep(.1,.35,abs(abs(a)-1.57)));
  float da=abs(mod(a-3.14-.35*sin(T*.21)+3.1416,6.2832)-3.1416);c=mix(c,k2,ln(l-R0*1.41,.0018,px)*step(da,.75));da=abs(mod(a-.25*sin(T*.17+2.)+3.1416,6.2832)-3.1416);c=mix(c,k1,ln(l-R0*1.41,.0018,px)*step(da,.62));c=mix(c,k2,ln(l-R0*1.47,.0014,px)*step(abs(da-.2),.55));
  float sk=fract(a/6.2832*32.+.5)-.5;float on=smoothstep(.0016+px,.0016,abs(sk)*6.2832/32.*l)*step(R0*.37,l)*step(l,R0*1.07)*step(abs(a-.35),1.05);vec3 li=mix(C1,C0,.0);c=mix(c,li,on*.8);c=mix(c,li,ln(l-R0*.37,.0016,px)*.9);c=mix(c,li,ln(l-R0*.7,.0014,px)*step(.38,fract(a/6.2832*40.-T*.5))*.75);for(int i=0;i<2;i++){float g=2.05+3.1416*float(i)*1.12;vec2 e=ro(g)*q-vec2(R0*.7,0.);c=mix(c,li,smoothstep(px,-px,ah(e,R0*.062)));}
  // top right box: the live wave, and bass, mids and highs as three circles
  vec2 bx=vec2(A*.5-.12,.455);vec2 s=(p-bx+vec2(.425,.125))/vec2(.2,.125);if(s.x>.04&&s.x<.96&&s.y>0.&&s.y<1.)for(int i=0;i<3;i++){float wx=.05+.8*s.x+.05*float(i),y=.47+(wav(wx-.016)+wav(wx-.008)+wav(wx)+wav(wx+.008)+wav(wx+.016))*.2*(.8-.16*float(i));c=mix(c,i==0?k1:k2,smoothstep(.03,.008,abs(s.y-y))*(1.-.25*float(i)));}
  vec2 t=p-bx+vec2(.112,.066);c=mix(c,k1,ln(length(t-vec2(0.,.016))-.012-.026*bass,.0012,px));c=mix(c,k2,ln(length(t-vec2(-.021,-.015))-.01-.026*mid,.0012,px));c=mix(c,C3*worn,ln(length(t-vec2(.021,-.015))-.01-.03*high,.0012,px));
  // the ruler along the bottom is the song position
  float x0=-A*.5+.045,x1=A*.5-.44,xm=mix(x0,x1,prog);c=mix(c,k1,step(x0,p.x)*step(p.x,xm)*ln(p.y+.452,.0035,px));c=mix(c,C3,smoothstep(px,-px,abs(p.x-xm)*1.4+abs(p.y+.452)-.011));
  vec4 k=texture(ink,uv);float gh=texture(ink,uv+vec2(.0045*kick,0.)).a;c=mix(c,C2,gh*.45*kick*(1.-k.a));c=c*(1.-k.a)+k.rgb*mix(1.,worn,.55);c+=fo*.06*ns(p*55.)*(.4+ns(p*7.));c*=.97+.06*ns(p*380.);o=vec4(fin(c),1.);}`;
/* ---------- ten more, each one started from a look in the saved videos ---------- */
/* ring = seconds since each of the last six beats, bc = beats so far, sn and st = which 8-beat part we are in and for how long, lum = darkest and lightest tone of the cover */
export const MORE = `uniform float ring[6],bc,sn,st;uniform vec2 lum;
float gray(vec3 c){return dot(c,vec3(.3,.59,.11));}float tone(vec3 c){return smoothstep(lum.x,lum.y,gray(c));}
vec3 pic(vec2 u,float cells){return textureLod(art,u,max(0.,log2(float(textureSize(art,0).x)/cells))).rgb;}vec2 mir(vec2 u){return 1.-abs(mod(u,2.)-1.);}
mat2 tw(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}float hit(float d,float v,float w){float s=0.;for(int i=0;i<6;i++){float e=(d-ring[i]*v)/w;s+=exp(-e*e)*exp(-ring[i]*1.3);}return min(s,1.);}
`;
/* Symbols: the cover written in little signs, on a card that turns; signs rain down beside it. */
export const SYMBOLS = HEAD+MORE+`uniform sampler2D glyph;
void main(){float A=R.x/R.y;vec2 p=(uv-.5)*vec2(A,1.);float N[5]=float[5](30.,52.,20.,40.,66.);int k=int(sn);float n=N[k%5];vec2 id=floor(p*n),c=(id+.5)/n;
  // every 8 beats the signs change size, spreading from the middle
  if(length(c)>st*1.5){n=N[(k+4)%5];id=floor(p*n);c=(id+.5)/n;}vec2 f=fract(p*n);
  float an=.6*sin(T*.42),D=2.1,X=c.x*D/(cos(an)*D+c.x*sin(an)),Y=c.y*(D-X*sin(an))/D,b=.42*(1.+.02*bass);float h=h1(id),i;vec3 bg=C1,ink=C0*.22;
  if(max(abs(X),abs(Y))<b){float L=tone(pic(vec2(X,Y)/b*.5+.5,n*.84));i=(1.-L)*14.6;i+=(h1(id+floor(T*2.2+h*3.))-.5)*(1.2+3.*high);i+=5.*hit(length(c),.95,.05);}
  else{float sp=.16+.3*h1(vec2(id.x,3.)),y=c.y+T*sp,len=.34,s=floor(y/len+h1(vec2(id.x,5.))*7.),fr=fract(y/len+h1(vec2(id.x,5.))*7.),v=spec(.04+abs(c.x)/A*1.5);i=step(h1(vec2(id.x,s)),.14+.62*v)*step(fr,.35+.6*v)*(9.*(1.-fr)+1.5);ink=mix(ink,C2*.55,.65);}
  float z=.86+.2*bass*h+.12*kick;vec2 g=clamp((f-.5)/z+.5,.0,1.);float dd=n/R.y*1.1/z;i=clamp(floor(i),0.,15.);float m=textureGrad(glyph,vec2((i+clamp(g.x,.03,.97))/16.,g.y),vec2(dd/16.,0.),vec2(0.,dd)).r;o=vec4(mix(bg,ink,m),1.);}`;
/* Radar: hard pixels in three colors; three patterns take turns every 16 beats. */
export const RADAR = HEAD+MORE+`float sg(vec2 p,vec2 a,vec2 b){vec2 q=p-a,d=b-a;return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.));}const float G=236.;
vec4 rings(vec2 p){float l=length(p),a=atan(p.y,p.x)/6.2832+.5;if(l<.026+.02*kick)return vec4(C3,1.);if(l<.165){float r=floor(l*76.),s=floor(fract(a+T*.02)*46.);float on=step(.42-.5*spec(.05+l*2.),h1(vec2(s,r)))*step(.3,fract(l*76.))*step(.24,fract(fract(a+T*.02)*46.));return vec4(C1,on*step(.05,l));}
  float i=floor((l-.17)/.0275),f=fract((l-.17)/.0275),h=h1(vec2(i,2.)),m=floor(9.+h*30.),v=spec(.03+i*.105),t=fract(a+(h-.5)*T*.22+(mod(i,2.)-.5)*.02*bc);float s=floor(t*m),w=mix(.28,.86,h1(vec2(i,7.)));float on=step(h1(vec2(s,i)),.22+.75*v)*step(f,w)*step(.12,fract(t*m)*step(.0,1.));if(l>.415)on=step(.5,fract(a*120.+T*.4))*step(l,.424);if(mod(i,4.)==1.)on=step(f,.24);return vec4(l>.415?C2:mod(i,4.)==3.?C3:C1,on*step(l,.424));}
vec4 globes(vec2 p){vec4 c=vec4(0);float l=length(p),a=atan(p.y,p.x)/6.2832;if(abs(fract(a*40.)-.5)>.46-.0*l||abs(fract(l*11.-T*.12)-.5)>.468)c=vec4(C2,step(l,.424));for(int j=0;j<4;j++){float g=1.5708*float(j)+.0*T;vec2 q=(p-.206*vec2(cos(g),sin(g)))/(.2+.012*bass);float d=dot(q,q);if(d>1.)continue;if(d>.93){c=vec4(C1,1.);continue;}
    for(int s=0;s<2;s++){vec3 n=vec3(q,sqrt(1.-d)*(s==0?1.:-1.));n.xz=tw(T*.35+float(j)*1.6)*n.xz;n.yz=tw(.5+T*.22)*n.yz;float la=asin(clamp(n.y,-1.,1.))*2.864,lo=atan(n.x,n.z)*2.228,cl=sqrt(max(1.-n.y*n.y,.02));vec2 e=abs(fract(vec2(lo,la))-.5);float th=.055;if(.5-e.x<th/cl*.6||.5-e.y<th)c=vec4(C1,1.);vec2 id=floor(vec2(lo,la)+.5),z=(fract(vec2(lo,la)+.5)-.5)*vec2(cl*.45,.35);if(h1(id+float(j)*9.)>.9-.25*spec(.1+.2*float(j))&&length(z)<.05+.03*kick)c=vec4(C3,1.);}}if(l<.03+.02*kick)c=vec4(C3,1.);return c;}
vec4 nodes(vec2 p){vec4 c=vec4(0);float l=length(p),d=1.,hot=0.,ci=1.;for(int i=0;i<6;i++){float g=1.0472*float(i)+.5236,g2=g+1.0472;vec2 P=.315*vec2(cos(g),sin(g)),Q=.315*vec2(cos(g2),sin(g2)),I=.18*vec2(cos(g+.5236),sin(g+.5236));d=min(d,min(sg(p,P,Q),min(sg(p,vec2(0),P),min(sg(p,P,I),sg(p,Q,I)))));d=min(d,sg(p,vec2(0),I));
    for(int k=0;k<2;k++){vec2 z=p-(k==0?P:I);float v=spec(.04+.13*float(i)+.06*float(k)),a=atan(z.y,z.x),r=length(z),w=(.014+(k==0?.085:.05)*v)*(.62+.38*step(0.,sin(a*(k==0?26.:18.)+T)));hot=max(hot,step(r,w));ci=min(ci,abs(r-.026));}}
  float r0=.02+.075*bass*(.62+.38*step(0.,sin(atan(p.y,p.x)*28.-T)));hot=max(hot,step(l,r0));if(d<.0042*(1.+1.2*mid))c=vec4(C1,1.);if(ci<.0026)c=vec4(C1,1.);if(hot>.5)c=vec4(C3,1.);if(abs(l-.405)<.007+.004*kick)c=vec4(C1,1.);if(abs(l-.378)<.004)c=vec4(C2,1.);return c;}
void main(){float A=R.x/R.y;vec2 p=(floor((uv-.5)*vec2(A,1.)*G)+.5)/G;vec3 pan=viv(C2,1.5),blk=C0*.07,c=pan;float l=length(p);if(l<.44){c=blk;float a=fract(atan(p.x,p.y)/6.2832),k=floor(sn*.5),age=mod(sn,2.)<.5?st:9.;if(a>age*1.5)k-=1.;k=mod(k,3.);vec4 v=k<.5?rings(p):k<1.5?globes(p):nodes(p);c=mix(c,v.rgb,v.a);if(abs(a-age*1.5)<.006)c=C3;}
  // side gauges and corner tiles
  vec2 q=abs(p),g=vec2(max(A*.5-.165,.56),.14);vec2 z=vec2(p.x-sign(p.x)*g.x,p.y-sign(p.y)*g.y);float r=length(z);if(r<.125){float v=p.x<0.?(p.y>0.?bass:mid):(p.y>0.?high:kick),a=atan(z.x,z.y);c=blk;float t=a/5.+.5;if(r>.085&&r<.108&&abs(a)<2.5&&fract(t*16.)>.3)c=t<v?C1:C2*.45;if(abs(r-.118)<.0035)c=C2;float n=(v-.5)*5.;if(sg(z,vec2(0),.075*vec2(sin(n),cos(n)))<.0055)c=C3;if(r<.014)c=C3;float sw=fract((a+T*(p.x<0.?1.:-1.)*1.3)/6.2832);if(r<.075&&sw<.12)c=mix(c,C1*.55,step(.5,fract((p.x+p.y)*G*.5)));}
  vec2 cr=vec2(A*.5-.075,.425);if(p.y<0.&&all(lessThan(abs(q-cr),vec2(.04)))){vec2 u=floor((q-cr)/.08*8.+4.);u=abs(u-3.5);float s=sign(p.x)*2.+sign(p.y)*5.+floor(bc*.5);c=step(.46,h1(u+s))>.5||max(u.x,u.y)>3.?blk:pan;}
  if(p.y<0.&&q.x>g.x-.125&&abs(q.y-.32)<.012)c=step(.5,h1(vec2(floor(p.x*60.),floor(T*3.)+sign(p.y))))>.5?blk:pan;o=vec4(c,1.);}`;
/* Tunnel: flying down a corridor of light; the cover waits at the end. */
export const TUNNEL = HEAD+MORE+`vec3 shell(vec2 p,float r,float k,float sd,vec3 col){vec2 q=abs(p);float m=max(max(q.x,q.y),1e-4),z=r/m,sp=z*1.25+T*2.1,px=1.25/R.y;bool v=q.x>q.y;float s=(v?p.y:p.x)/m,face=v?(p.x>0.?1.:2.):(p.y>0.?3.:4.);vec2 w=vec2(s*k,sp),id=floor(w);float h=h1(id+face*7.3+sd*19.);
  if(h<.3)w.y=(sp+floor(sd*3.))*.5;if(h>.78)w.x=s*k*2.;id=floor(w);vec2 f=fract(w),t=px*vec2(k/m*(h>.78?2.:1.),1.25*r/(m*m)*(h<.3?.5:1.));vec2 e=min(f,1.-f);float on=step(.34,h1(id*1.7+face*3.1+sd*5.));
  float L=max(smoothstep(t.x*2.2,t.x*.7,e.x),smoothstep(t.y*2.2,t.y*.7,e.y)*step(t.y,.3));float vol=spec(.04+abs(s)*.75),pu=exp(-abs(z-kt*9.)*.9)*exp(-kt*1.2);float a=L*on*(.38+.85*vol+1.6*pu);a+=step(.88,h1(id+sd+face))*on*(.05+.42*vol*vol+.5*pu);
  float beam=step(.93,h1(vec2(floor(s*k*3.),face+sd)))*smoothstep(.5,.0,abs(fract(s*k*3.)-.5))*(.2+.8*high);a+=beam*.75;return col*a*smoothstep(0.,.9,1.9-z*.125)*smoothstep(1.35,.5,m/r)*smoothstep(.1,.24,m);}
void main(){float A=R.x/R.y;vec2 p=(uv-.5)*vec2(A,1.);vec2 ce=.055*vec2(sin(T*.31),cos(T*.23));vec2 q=(p-ce*(1.-min(length(p),1.)))*vec2(.72,1.);q=tw(.05*sin(T*.21))*q;vec3 c=C0*.05;
  float R0[5]=float[5](.62,.47,.36,.27,.2);for(int i=0;i<5;i++){float f=float(i);vec3 a=mix(C1,C3,.18*f*.5);c+=shell(q,R0[i],3.+mod(f*2.,3.),f,a)*(1.-.1*f);if(i<3)c+=shell(q*1.035+.006*vec2(1.,-1.)*(1.+kick),R0[i]*.93,2.+mod(f,2.)*2.,f+7.,C2)*.62;}
  vec2 u=p-ce;float b=.15*(1.+.07*kick+.05*bass),d=box(u,b,.012);c+=mix(C1,C3,.4)*exp(-max(d,0.)*20.)*(.3+.6*bass);c*=1.-smoothstep(.004,-.002,d);c=mix(c,texture(art,u/b*.5+.5).rgb*1.05,smoothstep(.002,-.002,d));c=mix(c,C3,smoothstep(.0032,.0016,abs(d)));o=vec4(fin(c),1.);}`;
/* Donut: a tumbling ring built from a handful of printed patterns, wrapped in the cover. */
export const DONUT = HEAD+MORE+`float dn(vec3 p){float a=atan(p.z,p.x)/6.2832+.5;float r=.33*(1.+.08*bass)+.1*spec(.04+.7*abs(a*2.-1.));return length(vec2(length(p.xz)-.86,p.y))-r;}
void main(){float A=R.x/R.y,n=46.;vec2 p=(uv-.5)*vec2(A,1.);float hop=.1*exp(-kt*4.5)*sin(min(kt*7.,3.1416));vec2 id=floor(p*n),q=(id+.5)/n,f=fract(p*n);vec3 bg=viv(C2,1.45),blk=C0*.1;
  vec3 ro=vec3(0.,0.,4.),rd=normalize(vec3((q-vec2(0.,.02+hop))*1.02,-1.32));mat2 m1=tw(1.5708+.62*sin(T*.53)+6.2832*smoothstep(0.,1.1,st)),m2=tw(T*.55),m3=tw(.72*sin(T*.37+1.));ro.xz=m3*ro.xz;rd.xz=m3*rd.xz;ro.yz=m1*ro.yz;rd.yz=m1*rd.yz;ro.xz=m2*ro.xz;rd.xz=m2*rd.xz;float t=2.3,d=1.;for(int i=0;i<40;i++){d=dn(ro+rd*t);if(d<.004||t>5.8)break;t+=d*.8;}
  vec2 fp=floor(f*8.),cc=abs(fp-3.5);vec3 c=mix(bg,bg*.72,step(abs(cc.x-cc.y),.1)*step(cc.x,1.6));float sh=length((q-vec2(.0,-.405))*vec2(1.,5.5));if(sh<.36*(1.-hop*2.))c=mix(bg*.55,blk,step(.5,mod(fp.x+fp.y,2.)));
  if(d<.02){vec3 h=ro+rd*t;vec2 e=vec2(.004,0);vec3 N=normalize(vec3(dn(h+e.xyy)-dn(h-e.xyy),dn(h+e.yxy)-dn(h-e.yxy),dn(h+e.yyx)-dn(h-e.yyx)));vec3 L=vec3(-.5,.62,.62);L.xz=m3*L.xz;L.yz=m1*L.yz;L.xz=m2*L.xz;float a=atan(h.z,h.x)/6.2832+.5,b=atan(h.y,length(h.xz)-.86)/6.2832+.5,df=dot(N,normalize(L));vec3 im=pic(mir(vec2(a*4.,b*2.+.25)),40.);
    float v=df*.62+.35+.34*(tone(im)-.5)+.12*hit(abs(a*2.-1.),.8,.1);vec3 li=mix(C3,viv(im,1.5)*1.25+.12,.62);
    float k=0.;if(v<.12)k=0.;else if(v<.3)k=step(abs(cc.x-cc.y),.1)*step(cc.x,.6);else if(v<.46)k=step(.5,mod(fp.x+fp.y,4.)<1.?1.:0.);else if(v<.62)k=1.-step(1.,mod(fp.x,4.))*1.-step(1.,mod(fp.y,4.))*0.;else if(v<.78)k=step(length(cc),3.2)*step(1.3,length(cc));else k=1.;if(v>=.46&&v<.62)k=min(step(mod(fp.x,4.),.5)+step(mod(fp.y,4.),.5),1.);if(v>=.9){li=mix(C1,C3,.25);k=1.;}c=mix(blk,li,k);}o=vec4(c,1.);}`;
/* Tiles: the cover laid in patterned tiles; each beat sends a ring outward that turns them over. */
export const TILES = HEAD+MORE+`float mot(float m,vec2 f,float e){vec2 a=abs(f-.5);float d;if(m<1.){d=abs(fract(max(a.x,a.y)*5.)-.5)-.25;d/=5.;}else if(m<2.){float r=min(length(f),length(f-1.));d=(abs(fract(r*4.+.5)-.5)-.25)/4.;}else if(m<3.){d=(abs(fract((f.x+f.y)*2.)-.5)-.25)/2.83;}else if(m<4.){d=(abs(fract(length(f-.5)*5.)-.5)-.25)/5.;}else if(m<5.){d=(f.x-f.y)*.707;}else{d=min(max(a.x-.13,a.y-.44),max(a.y-.13,a.x-.44));}return smoothstep(-e,e,d);}
void main(){float A=R.x/R.y,n=17.,V=1.25;vec2 p=(uv-.5)*vec2(A,1.);vec2 id=floor(p*n+vec2(0.,.5)),c=(id+vec2(.5,0.))/n;float l=length(c),wait=0.,fr=9.;for(int i=0;i<6;i++){if(mod(bc-float(i),2.)>.5)continue;float a=ring[i]-l/V;if(a<0.)wait+=1.;else fr=min(fr,a);}
  float turns=max(floor(bc*.5)-wait,0.),h=h1(id),mv=1.-exp(-fr*7.),m=mod(floor(h*6.)+turns*(1.+floor(h*2.)),6.),am=exp(-fr*5.)*step(fr,8.);vec2 f=fract(p*n+vec2(0.,.5))-.5;float z=1.+.32*sin(min(fr*9.,3.1416))*step(fr,1.);f=tw(1.5708*(floor(h*4.)+turns-1.+mv))*f*z;float in1=step(max(abs(f.x),abs(f.y)),.485);
  vec3 a=pic(mir(c*vec2(1.,1.)/1.02+.5),n*1.15);a=viv(a,1.35);float g=gray(a);a*=mix(1.,(.16+.8*tone(a))/max(g,.04),.55);float v=spec(.03+l*.85);vec3 dk=a*.2+C0*.06,lt=a*(.98+.4*v)+.05;lt=mix(lt,C3,.7*am);dk=mix(dk,C1*.55,.55*am);float k=mot(m,f+.5,n/R.y*1.1);vec3 o1=mix(lt,dk,k);o1=mix(C0*.05,o1,in1);o=vec4(fin(o1),1.);}`;
/* Words: the title, over and over, bent round an eye; the cover is the pupil. */
export const WORDS = HEAD+MORE+`uniform sampler2D word;uniform float wordA;float tx(float x,float y,float dd){return y<0.||y>1.?0.:textureGrad(word,vec2(x/wordA,y),vec2(dd/wordA,0.),vec2(0.,dd)).r;}
void main(){float A=R.x/R.y;vec2 p=(uv-.5)*vec2(A,1.);float bl=mod(sn,2.)<.5?exp(-pow((st-.16)/.075,2.)):0.,op=(1.-.97*bl)*(1.+.1*bass+.06*rise);float hh=.047,W=.225*op*exp(-p.x*p.x*6.2),a=abs(p.y),v=a-W;vec3 c=C0*.05;float turn=floor(sn);vec2 lk=.05*vec2(h1(vec2(turn,1.))-.5,.6*(h1(vec2(turn,2.))-.5))*2.*smoothstep(0.,.18,st)+.05*vec2(h1(vec2(turn-1.,1.))-.5,.6*(h1(vec2(turn-1.,2.))-.5))*2.*(1.-smoothstep(0.,.18,st));
  if(v>0.){v=a-W*(1.-.5*smoothstep(0.,.5,v));v+=wav(.1+abs(p.x)*.42)*.016*(.3+mid);float r=floor(v/hh),f=fract(v/hh);if(v>0.){float s=mod(r,2.)*2.-1.,b=spec(.03+r*.105),up=p.y>0.?f:1.-f;float x=p.x/(hh*.86)+s*(T*.55+r*3.7)+(p.y>0.?0.:5.);float t=tx(x*.86,(up-.07)/.86,1.25/(R.y*hh));vec3 k=mix(C3,mix(C1,C2,clamp((r-3.)/4.,0.,1.)),clamp(r/3.,0.,1.));c=mix(c,k*(.42+.85*b+.25*kick*exp(-r*.3)),t);}}
  else{vec2 q=p-lk;vec2 e=q*vec2(.78,1.);float l=length(e);float j=floor(log(max(l,.01)/.128)/.27);vec3 k=C0*.05;if(j>=0.&&j<6.){float r0=.128*exp(j*.27),h=r0*(exp(.27)-1.),y=(l-r0)/h,rm=r0+h*.5,N=max(1.,floor(6.2832*rm/(h*wordA*.62)+.5)),s=mod(j,2.)*2.-1.,x=-atan(e.y,e.x)/6.2832*N*wordA+s*T*.5*(1.+.4*mid);float t=tx(x,(y-.05)/.9,1.3/(R.y*h));k=mix(k,mix(C1,C3,.35+.35*sin(j*2.))*(.45+.95*spec(.05+j*.15)),t);}
    float r=.112*(1.+.1*kick+.06*bass),d=length(q)-r;k=mix(k,vec3(0.),smoothstep(.012,.004,d));k=mix(k,texture(art,q/r*.5+.5).rgb*(1.08-.35*smoothstep(.6,1.,length(q)/r)),smoothstep(.0018,-.0018,d));k+=.55*smoothstep(.026,.018,length(q-r*vec2(-.42,.46)));k*=.55+.45*smoothstep(0.,.05,W-a);c=k;}
  o=vec4(fin(c),1.);}`;
/* Scan: the cover on white paper, stretched into streaks by the sound, with boxes that jump to its busiest spots. */
export const SCAN = HEAD+MORE+`uniform sampler2D over;uniform vec3 scan;
void main(){float A=R.x/R.y;vec2 p=(uv-.5)*vec2(A,1.);vec3 pa=mix(vec3(.965,.96,.95),C3,.25),c=pa;vec2 g=abs(fract(p*10.)-.5);c=mix(c,pa*.93,step(.5-10.*1.1/R.y,max(g.x,g.y)));vec2 q=p-scan.xy;float b=scan.z;
  float bk=floor(q.y*7.+bc*2.3),h=h1(vec2(bk,bc));q.x+=(h-.5)*.34*step(.62,h1(vec2(bk,bc+4.)))*kick*kick;float ro=floor(q.y*120.)/120.,y=ro/b*.5+.5;
  if(abs(q.y)<b){float s=spec(.02+.86*y),rt=(A*.5-scan.x-b),L=rt*(.05+1.1*s),t=(q.x-b)/L;float x=floor(q.x*150.);vec3 im=texture(art,q/b*.5+.5).rgb;if(abs(q.x)<=b){c=im;}
    else if(q.x>b&&t<1.){vec3 st0=texture(art,vec2(.997-.42*t*t,y)).rgb;float ke=step(h1(vec2(x*.5,ro*90.)),1.25-t*t*1.2);c=mix(c,viv(st0,1.25),ke);}
    else if(q.x<-b){float L2=(scan.x-b+A*.5)*(.04+.8*spec(.9-.8*y)),t2=(-b-q.x)/L2;if(t2<1.&&h1(vec2(x*.5,ro*70.))<1.2-t2*1.2)c=viv(texture(art,vec2(.003+.18*t2*t2,y)).rgb,1.25);}}
  vec4 k=texture(over,uv);c=c*(1.-k.a)+k.rgb;o=vec4(c,1.);}`;
/* Pocket: a glossy handheld playing the song; its body uses the same materials as the Turntable. */
export const POCKET = HEAD+MORE+KIT+MAT+`uniform sampler2D over;
void main(){float A=R.x/R.y,z=max(1.,1.78/A);PX=1.1/R.y*z;vec2 p=(uv-.5)*vec2(A,1.)*z;p.y-=.008*sin(T*.6);vec3 c=mix(C0*.34,C0*.07,smoothstep(.1,1.05,length(p)));c+=C1*.12*exp(-length(p)*2.4)*(.4+bass);float hv=hit(length(p),.9,.05);c+=mix(C1,C2,.5)*hv*.22;
  vec3 pl=viv(C2,1.25)*1.02,gr=vec3(.13,.13,.15);float b1=rb(p,vec2(.79,.375),.2),b2=length(p*vec2(.5,1.))-.405,bk=clamp(.5+.5*(b2-b1)/.09,0.,1.),bd=mix(b2,b1,bk)-.09*bk*(1.-bk);
  vec3 col=pl*(.78+.5*(p.y+.12)-.06*p.x);col+=.4*smoothstep(.03,.0,abs(bd+.035))*smoothstep(.0,.36,p.y)*vec3(1.);col+=.22*smoothstep(.12,.36,p.y)*smoothstep(.0,.1,-bd);lay(c,bd,.07,col,.03);
  // shoulder light, speaker
  for(int i=0;i<18;i++){float f=float(i),r=floor(f/6.),x=mod(f,6.);vec2 q=p-vec2(-.7+.036*x+.018*mod(r,2.),-.2-.034*r);lay(c,length(q)-.0105,.006,mix(vec3(.05),C1,.75*bass*step(h1(vec2(f,bc)),.6)),.004);}
  // screen
  {float d=rb(p,vec2(.435,.335),.05);lay(c,d,.02,gr*.8,.012);vec2 hf=vec2(.385,.29);d=rb(p,hf,.028);vec2 u=p/hf;u*=.965+.035*dot(u,u)*.5;vec2 g=vec2(textureSize(over,0)),w=(u*.5+.5)*g,f=fract(w);float v=texelFetch(over,ivec2(clamp(w,vec2(0.),g-1.)),0).r;v=smoothstep(.3,.62,v);vec3 lt=mix(C1,C3,.22)*(1.02-.3*length(u-vec2(-.2,.3))*.6),dk=C0*.2;lt=mix(lt,mix(C2,C1,.55),smoothstep(.1,1.25,length(u-vec2(.55,.35)))*.4);vec3 s=mix(dk,lt,v);s=mix(s,lt,(1.-smoothstep(.0,.13,min(min(f.x,f.y),min(1.-f.x,1.-f.y))))*.3);s*=1.+.1*kick;s*=1.-.35*pow(max(abs(u.x),abs(u.y)),8.);s+=.1*smoothstep(.0,.04,u.y*.5+u.x*.3-.42)*(1.-.5*u.y);if(max(abs(u.x),abs(u.y))>1.02)s=dk;c=mix(c,s,smoothstep(PX,-PX,d));c+=C1*.16*exp(-max(d,0.)*30.)*step(0.,d)*step(rb(p,vec2(.435,.335),.05),0.);}
  // cross pad and buttons light up with the music
  {vec2 q=p-vec2(-.61,.06);lay(c,length(q)-.118,.02,pl*.74,.012);float d=min(rb(q,vec2(.088,.03),.01),rb(q,vec2(.03,.088),.01));lay(c,d,.02,gr,.01);vec2 di=vec2[4](vec2(0,1),vec2(1,0),vec2(0,-1),vec2(-1,0))[int(mod(bc,4.))];c=mix(c,C1,smoothstep(PX,-PX,length(q-di*.062)-.011)*(.25+.75*kick));}
  for(int i=0;i<2;i++){vec2 q=p-(i==0?vec2(.555,-.01):vec2(.685,.09));float v=i==0?mid:high,l=length(q);lay(c,l-.066,.014,pl*.74,.008);vec3 k=mix(C1*.6,C1*1.1+.08,v);k+=.45*smoothstep(.028,.008,length((q-vec2(-.012,.022))*vec2(1.,1.5)));lay(c,l-.053,.02,k,.016);c+=C1*.3*v*exp(-l*18.);}
  for(int i=0;i<2;i++){vec2 q=tw(-.42)*(p-vec2(.565+.1*float(i),-.2));lay(c,sg(q,vec2(-.022,0.),vec2(.022,0.))-.012,.012,gr*1.3,.006);}
  {vec2 q=p-vec2(.62,.235);lay(c,length(q)-.012,.006,mix(vec3(.2,.02,.02),mix(C3,vec3(1.,.3,.2),.35)*1.1,.25+.75*kick),.004);}
  o=vec4(fin(c),1.);}`;
/* Dots: printed dots that swell into three wandering drops; the cover shows through them. */
export const DOTS = HEAD+MORE+`void main(){float A=R.x/R.y,n=25.;vec2 p=(uv-.5)*vec2(A,1.);float an=.42+.22*sin(T*.13);mat2 m=tw(an);vec2 ce[3];ce[0]=vec2(.2*sin(T*.37),.15*cos(T*.51));ce[1]=vec2(.32*A*cos(T*.29+2.),.27*sin(T*.43+1.));ce[2]=vec2(-.33*A*cos(T*.31+1.2),.29*cos(T*.37+3.));vec3 bw=vec3(bass,mid,high);vec2 g=m*p*n,ig=floor(g);float d=9.;
  for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 id=ig+vec2(x,y)+.5,c=(id/n)*m;float s=0.;vec2 sh=vec2(0);for(int i=0;i<3;i++){vec2 e=c-ce[i];float w=exp(-dot(e,e)/(.03+.06*bw[i]+(i==0?.035:.018)));s+=w;sh+=vec2(-e.y,e.x)*w*(i==1?-4.:4.)*(.4+bw[i]);}s+=.5*hit(length(c),.8,.07);float r=.075+.1*spec(.04+.8*h1(id))+.68*smoothstep(.04,.95,s);vec2 q=g-id-(m*sh)*.42;q=pow(abs(q),vec2(2.6));d=min(d,pow(q.x+q.y,1./2.6)-min(r,.92));}
  vec2 cu=p/1.0+.5;vec3 im=viv(texture(art,cu).rgb,1.2);float of=max(abs(cu.x-.5),abs(cu.y-.5))-.5;vec3 ink=viv(textureLod(art,mir(cu),4.5).rgb,1.3)*mix(.62,.2,smoothstep(0.,.35,of));ink=mix(im,ink,smoothstep(-.004,.004,of));vec3 bg=C1*(1.+.03*sin(p.y*3.));o=vec4(mix(ink,bg,smoothstep(-.5,.9,d*R.y/n)),1.);}`;
/* Marbles: 1,764 glossy balls. FADE dims the trails, MBG is the back wall, MBALL is one ball. */
export const FADE = HEAD+`void main(){o=vec4(texture(prev,uv).rgb*.945-.0012,1.);}`;
export const MBG = HEAD+MORE+`void main(){float A=R.x/R.y;vec2 p=(uv-.5)*vec2(A,1.);vec3 c=mix(C0*.42,C0*.1,smoothstep(.05,.95,length(p-vec2(0.,.05))));c+=C2*.1*exp(-length(p)*2.6)*(.3+bass);c+=C1*.1*hit(length(p),.85,.04);o=vec4(fin(c+max(texture(prev,uv).rgb,0.)*.9),1.);}`;
export const MVERT = `#version 300 es
precision highp float;uniform sampler2D pos,bcol;uniform vec2 R;uniform float rad,lines,kick,lift;out vec3 k;out vec2 uv;void main(){int n=textureSize(pos,0).x,i=lines>.5?gl_VertexID/2:gl_VertexID;ivec2 t=ivec2(i%n,i/n);vec4 d=texelFetch(pos,t,0);vec2 a=lines>.5&&gl_VertexID%2==1?d.zw:d.xy;k=texelFetch(bcol,t,0).rgb;k=mix(k,pow(k,vec3(.55)),lift);uv=a;gl_Position=vec4(a*2./vec2(R.x/R.y,1.),0.,1.);gl_PointSize=rad*2.*R.y*(1.+.1*kick)+1.;}`;
export const MLINE = `#version 300 es
precision highp float;in vec3 k;in vec2 uv;out vec4 o;void main(){o=vec4(k*.42+.02,1.);}`;
export const MBALL = `#version 300 es
precision highp float;in vec3 k;in vec2 uv;uniform vec2 R;uniform float rad;uniform vec3 C1,C3;out vec4 o;void main(){vec2 q=gl_PointCoord*2.-1.;q.y=-q.y;q*=1.+.5/(rad*R.y);float d=dot(q,q);float e=1.-smoothstep(1.-2.2/(rad*R.y),1.,d);if(e<=0.)discard;vec3 n=vec3(q,sqrt(max(1.-d,0.))),L=normalize(vec3(-.45,.7,.6));float l=max(dot(n,L),0.);vec3 c=k*(.42+.78*l)+.05;c+=mix(k,C3,.5)*pow(1.-n.z,2.5)*.3;c+=pow(max(dot(n,normalize(vec3(-.3,.5,.95))),0.),24.)*.62;o=vec4(c*e,e);}`;
