// Все шейдеры сцены. Единица длины = ширина открытки, z смотрит на зрителя, камера на расстоянии CAM.
export const CAM = 3.2, CH = 1.48, THICK = 0.012, LIGHTS = 12, SEG = 18;

const HEAD = `#version 300 es
precision highp float; precision highp int;
#define CAM ${CAM.toFixed(2)}
#define NL ${LIGHTS}
#define PI 3.14159265
`;
const PROJ = `
uniform mat4 uM; uniform vec4 uV;
vec4 proj(vec3 w){ float q=(CAM-w.z)/CAM; return vec4(w.x*uV.x+uV.z*q, w.y*uV.y+uV.w*q, -w.z*.4*q, q); }
`;
const NOISE = `
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vn(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.; a*=.5; } return s; }
`;
// Свет: мягкий студийный источник слева сверху плюс всё, что горит в сцене
const LIGHT = `
uniform vec4 uLP[NL]; uniform vec3 uLC[NL]; uniform float uGlint;
const vec3 KEY=normalize(vec3(-.50,.62,.78)); const vec3 KEYC=vec3(1.0,.86,.80);
vec3 studio(vec3 r,float a){
  vec3 c=mix(vec3(.030,.010,.016),vec3(.15,.075,.085),smoothstep(-.6,1.,r.y));
  c+=KEYC*2.6*exp((dot(r,normalize(vec3(-.42,.50,.78)))-1.)/(.030+a*.32));
  c+=vec3(1.,.55,.45)*.9*exp(-pow((r.x-.80)/(.10+a*.35),2.))*smoothstep(-.9,.2,r.y);
  return c;
}
`;

export const quadVS = `${HEAD}
out vec2 uv; void main(){ vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1)*2.; uv=p; gl_Position=vec4(p*2.-1.,0,1); }`;

// ---------- ночь: дым, подсвеченный салютом ----------
export const skyFS = `${HEAD}${NOISE}
in vec2 uv; out vec4 o; uniform vec2 uRes; uniform float uT; uniform vec4 uF[6]; uniform vec3 uFC[6]; uniform float uWarm;
void main(){
  vec2 p=uv*uRes; float m=min(uRes.x,uRes.y); vec2 q=p/m;
  vec3 c=mix(vec3(.0125,.0026,.0052),vec3(.0024,.0012,.0036),smoothstep(0.,.95,uv.y));
  c+=vec3(.022,.0045,.0040)*exp(-uv.y*4.2)*(.75+.5*uWarm);
  float s=fbm(q*2.1+vec2(uT*.012,-uT*.006)), s2=fbm(q*4.3-vec2(uT*.02,0.)+s);
  float smoke=smoothstep(.25,.85,s*.65+s2*.45);
  c*=.8+.5*s;
  for(int i=0;i<6;i++){ vec2 d=(p-uF[i].xy)/uF[i].z; float r=dot(d,d);
    c+=uFC[i]*(exp(-r*1.6)*(.12+.55*smoke)+.050/(1.+r*1.2)); }
  // дальние звёзды
  vec2 g=q*46.; vec2 id=floor(g); float h=h21(id); vec2 f=fract(g)-.5-(vec2(h21(id+3.),h21(id+9.))-.5)*.7;
  c+=vec3(.9,.8,.8)*.10*step(.93,h)*exp(-dot(f,f)*260.)*(.6+.4*sin(uT*1.3+h*90.))*smoothstep(.35,.8,uv.y);
  o=vec4(c,1);
}`;

// ---------- размытые огни вдали ----------
export const bokehVS = `${HEAD}
layout(location=0) in vec4 aP; layout(location=1) in vec4 aC; uniform vec2 uRes; uniform float uT; uniform vec2 uPar; out vec2 v; out vec3 c;
void main(){ vec2 k=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; v=k; float w=.72+.28*sin(uT*(.25+aP.w*.5)+aP.w*40.);
  c=aC.rgb*w; vec2 p=aP.xy*uRes+k*aP.z*min(uRes.x,uRes.y)+uPar*aP.z*90.; p.y+=sin(uT*.11+aP.w*30.)*6.; gl_Position=vec4(p/uRes*2.-1.,0,1); }`;
export const bokehFS = `${HEAD}
in vec2 v; in vec3 c; out vec4 o;
void main(){ float r=length(v); float d=1.-smoothstep(.90,1.,r); o=vec4(c*d*(.55+.45*smoothstep(.35,.95,r)),0); }`;

// ---------- салют: каждая звезда летит по честной баллистике, хвост = её прошлые положения ----------
export const fireVS = `${HEAD}
layout(location=0) in vec3 aD; layout(location=1) in vec4 aR;
uniform vec2 uRes; uniform vec4 uO,uK,uS; uniform vec3 uA,uB; uniform mat3 uRot; out vec4 c; out float e;
vec2 at(float t,vec3 d,float v){ float k=uK.x,x=(1.-exp(-k*t))/k; vec2 p=d.xy*v*x*(1.+d.z*.10); p.y-=uK.y*(t-x)/k; return p; }
void main(){
  int k=gl_VertexID>>1; float s=float(gl_VertexID&1)*2.-1., q=float(k)/${(SEG - 1).toFixed(1)};
  vec3 d=uRot*aD; float inner=step(1.-uS.w,aR.w); float v=uO.z*uK.x*(1.+(aR.x-.5)*.16)*mix(1.,.52,inner);
  float life=uK.w*(.78+.44*aR.y), t=uO.w, tr=uK.z*(.75+.5*aR.x);
  float t1=max(t-tr*q,0.), t0=max(t-tr*(q+.06),0.);
  vec2 p=at(t1,d,v), b=at(t0,d,v), g=p-b; float l=length(g); g=l>1e-4?g/l:vec2(0,1);
  float age=t1/life, head=t/life;
  float lum=pow(max(1.-age,0.),1.5)*pow(1.-q,1.6)*step(head,1.35);
  float tw=mix(1.,step(.45,fract(sin(floor(t*22.+aR.z*50.)*12.9+aR.z*78.)*4375.)),uS.y*smoothstep(.45,.75,head));
  float hot=exp(-t1*5.5);
  vec3 col=mix(mix(uA,uB,inner),vec3(1.,.40,.10)*.65,smoothstep(.45,1.1,age+q*.35)*uS.z);
  col=mix(col,vec3(1.,.86,.66)*1.5,hot);
  float w=uS.x*(1.-.55*q)*(.8+.5*hot);
  c=vec4(col*lum*tw,1.); e=s; if(t<=0.||head>1.35||t1<=0.&&q>0.&&t0<=0.) c=vec4(0);
  vec2 P=uO.xy+p+vec2(-g.y,g.x)*s*w*1.5-g*(k==0?-w:0.);
  gl_Position=vec4(P/uRes*2.-1.,0,1);
}`;
export const fireFS = `${HEAD} in vec4 c; in float e; out vec4 o; void main(){ o=vec4(c.rgb*exp(-e*e*3.2),0); }`;

// ---------- искры и блики ----------
export const sparkVS = `${HEAD}
layout(location=0) in vec4 aL; layout(location=1) in vec4 aC; uniform vec2 uRes; out vec2 v; out vec3 c;
void main(){ vec2 k=vec2(gl_VertexID&1,gl_VertexID>>1); vec2 d=aL.zw-aL.xy; float l=max(length(d),1e-3); d/=l; vec2 n=vec2(-d.y,d.x);
  float w=aC.w*1.8; vec2 p=mix(aL.xy-d*w,aL.zw+d*w,k.x)+n*(k.y*2.-1.)*w; v=vec2(k.x,k.y*2.-1.); c=aC.rgb; gl_Position=vec4(p/uRes*2.-1.,0,1); }`;
export const sparkFS = `${HEAD} in vec2 v; in vec3 c; out vec4 o; void main(){ o=vec4(c*exp(-v.y*v.y*4.)*smoothstep(0.,.7,v.x)*smoothstep(1.,.92,v.x),0); }`;
export const glowVS = `${HEAD}
layout(location=0) in vec4 aP; layout(location=1) in vec4 aC; uniform vec2 uRes; out vec2 v; out vec3 c; flat out float k;
void main(){ v=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; c=aC.rgb; k=aP.w; gl_Position=vec4((aP.xy+v*aP.z)/uRes*2.-1.,0,1); }`;
export const glowFS = `${HEAD} in vec2 v; in vec3 c; flat in float k; out vec4 o;
void main(){ float r=length(v); float f=max(1.-r,0.); float g;
  if(k<.5) g=f*f*(.05/(r*r+.045));
  else { float s=sin(k),q=cos(k); vec2 a=mat2(q,-s,s,q)*v; vec2 b=mat2(.7071,-.7071,.7071,.7071)*a; a=abs(a);b=abs(b);
    g=f*f*(.016/(r*r+.010)+ .010/(a.x+.006)*exp(-a.y*4.)*smoothstep(.10,.0,a.x)+.010/(a.y+.006)*exp(-a.x*4.)*smoothstep(.10,.0,a.y)
      +.30*(.010/(b.x+.006)*exp(-b.y*9.)*smoothstep(.08,.0,b.x)+.010/(b.y+.006)*exp(-b.x*9.)*smoothstep(.08,.0,b.y))); }
  o=vec4(c*g,0); }`;

// ---------- открытка ----------
export const cardVS = `${HEAD}${PROJ}
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; out vec3 w; out vec3 n; out vec3 l; out vec3 ln;
void main(){ l=aP; ln=aN; vec4 q=uM*vec4(aP,1); w=q.xyz; n=mat3(uM)*aN; gl_Position=proj(w); }`;
export const cardFS = `${HEAD}${NOISE}${LIGHT}
in vec3 w,n,l,ln; out vec4 o; uniform sampler2D tInk,tShade,tBow; uniform vec2 uTilt; uniform mat4 uM; uniform float uBowY,uT;
float paper(vec2 p){ return vn(p*210.)*.5+vn(p*vec2(95.,420.))*.28+vn(p*vec2(400.,120.))*.22; }
void main(){
  vec3 N=normalize(n), V=normalize(vec3(0,0,CAM)-w); mat3 R=mat3(uM);
  bool front=ln.z>.5, back=ln.z<-.5; vec2 p=l.xy; vec2 u=vec2(p.x+.5,.5-p.y/${CH.toFixed(2)});
  float px=length(fwidth(p)), det=1.-smoothstep(.0016,.0045,px), e=.0016;
  float h=paper(p); vec2 g=vec2(paper(p+vec2(e,0))-h,paper(p+vec2(0,e))-h)*det;
  float foil=0., ao=1., ky=1.; vec2 bev=vec2(0);
  vec3 alb=vec3(.066,.0092,.0190); vec4 bow=vec4(0);
  if(front){
    foil=texture(tInk,u).r; float d=.0016;
    bev=vec2(textureLod(tInk,u+vec2(d,0),1.).r-textureLod(tInk,u-vec2(d,0),1.).r,-(textureLod(tInk,u+vec2(0,d/1.48),1.).r-textureLod(tInk,u-vec2(0,d/1.48),1.).r));
    vec2 s=vec2((p.x+.38)/.76,(p.y-uBowY+.42)/.70);
    if(s==clamp(s,0.,1.)){ vec2 t=texture(tShade,s).rg; float ed=smoothstep(0.,.06,min(min(s.x,1.-s.x),min(s.y,1.-s.y))); ao=mix(1.,t.r,ed); ky=mix(1.,t.g,ed); }
    vec2 bu=vec2(u.x,(uBowY-.09+.26-p.y)/.52); if(bu.y==clamp(bu.y,0.,1.)) bow=texture(tBow,bu);
  } else if(back){ alb=vec3(.86,.775,.700); g*=1.25; } else alb=vec3(.42,.30,.27);
  vec3 Np=normalize(N-R*vec3(g*(back?.30:.22)*vec2(back?-1.:1.,1.),0));
  vec3 Nf=normalize(N+R*vec3(-bev*.55+(vec2(vn(p*34.),vn(p*34.+9.))-.5)*.030+(vec2(vn(p*420.),vn(p*420.+5.))-.5)*.05*det,0));
  float nv=max(dot(N,V),.02);
  float kd=max(dot(Np,KEY),0.)*ky;
  vec3 amb=mix(vec3(.080,.060,.070),vec3(.19,.16,.17),Np.y*.5+.5);
  vec3 col=alb*(KEYC*kd*(back?.62:.95)+amb*mix(vec3(ao*ao),vec3(1),.12)*1.5);
  // лёгкий блеск гладкой бумаги
  vec3 Rp=reflect(-V,Np); float fr=.035+.5*pow(1.-nv,5.);
  col+=studio(Rp,.62)*fr*(back?.35:.16)*mix(.3,1.,ky);
  vec3 F0=vec3(.93,.56,.42), Rf=reflect(-V,Nf); float swp=dot(p,normalize(vec2(1.,-.55)))-uGlint;
  vec3 fc=F0*(studio(Rf,.16)*1.25+.20+exp(-swp*swp*60.)*2.6)*mix(.35,1.,ky);
  for(int i=0;i<NL;i++){ vec3 I=uLC[i]; if(I.x+I.y+I.z<.0005) continue;
    vec3 L=uLP[i].xyz-w; float d2=dot(L,L); L/=sqrt(d2); float at=1./(d2+uLP[i].w), wrap=back&&uLP[i].w<.03?0.:1.;
    float nl=max(dot(Np,L),0.); col+=alb*(back?1.:1.25)*I*at*nl*mix(1.,ao,.6)*wrap;
    vec3 H=normalize(L+V); float nh=max(dot(Nf,H),0.); fc+=F0*I*at*wrap*(pow(nh,90.)*2.6+pow(nh,14.)*.30);
    col+=I*at*wrap*pow(max(dot(Np,H),0.),22.)*.035; }
  col=mix(col,fc,foil);
  if(bow.a>.002){ // шёлковая лента: готовый рисунок, который отзывается на свет сцены
    vec3 c=pow(bow.rgb/bow.a,vec3(2.2)); c=-log(1.-min(c,.96))/1.18; float lum=dot(c,vec3(.5,.35,.15));
    float sw=dot(p-vec2(0,uBowY),vec2(1.6,-.9))+uTilt.y*7.-uTilt.x*5., sheen=.86+.42*exp(-sw*sw*3.2)+.9*exp(-swp*swp*40.);
    vec3 add=vec3(0); for(int i=0;i<NL;i++){ vec3 L=uLP[i].xyz-w; float d2=dot(L,L); add+=uLC[i]/(d2+uLP[i].w)*max(dot(N,L)/sqrt(d2),0.); }
    c=mix(c,vec3(lum)*vec3(1.25,.72,.80),.16)*sheen*.80+(c*.9+lum*vec3(1.,.45,.42)*.8)*min(add,vec3(1.6))*.55; col=mix(col,c,bow.a); }
  o=vec4(col,1);
}`;

// ---------- линия ёлочки ----------
export const lineVS = `${HEAD}${PROJ}
layout(location=0) in vec4 aP; layout(location=1) in vec2 aN; uniform vec2 uC; uniform float uW; out vec2 v; out vec3 w; out vec3 n; out vec2 lp;
void main(){ v=vec2(aP.z,aP.w); vec2 p=aP.xy+uC+aN*aP.w*uW; lp=p; vec4 q=uM*vec4(p,${(THICK / 2 + 0.0006).toFixed(5)},1); w=q.xyz; n=mat3(uM)*vec3(0,0,1); gl_Position=proj(w); gl_Position.z-=.0004*gl_Position.w; }`;
export const lineFS = `${HEAD}${NOISE}${LIGHT}
in vec2 v,lp; in vec3 w,n; out vec4 o; uniform float uLit,uT,uGain; uniform float uW; uniform sampler2D tShade; uniform float uBowY;
void main(){
  float d=abs(v.y)*uW, px=fwidth(v.y)*uW, hw=.00165; float core=1.-smoothstep(hw-px*.7,hw+px*.7,d);
  vec3 N=normalize(n),V=normalize(vec3(0,0,CAM)-w); vec3 R=reflect(-V,N); vec2 s=vec2((lp.x+.38)/.76,(lp.y-uBowY+.42)/.70); float ky=texture(tShade,s).g;
  vec3 foil=vec3(.93,.56,.42)*(studio(R,.3)*.7+.12+exp(-pow(dot(lp,normalize(vec2(1.,-.55)))-uGlint,2.)*60.)*2.)*mix(.35,1.,ky);
  float on=smoothstep(0.,.004,uLit-v.x), since=max(uLit-v.x,0.);
  float hot=exp(-since*26.), flow=.80+.20*sin(v.x*92.-uT*2.6)+.16*(vn(vec2(v.x*60.-uT*.9,3.))-.5);
  vec3 em=mix(vec3(1.,.37,.115)*3.6*flow,vec3(1.,.74,.44)*11.,hot)*on*uGain;
  float halo=(exp(-d*d/(.0036*.0036))*.16+exp(-d/.0045)*.05)*smoothstep(uW,uW*.55,d);
  o=vec4(foil*core*(1.-on)+em*(core+halo),core*(1.-.0*on));
}`;

// ---------- свечение и вывод ----------
export const downFS = `${HEAD} in vec2 uv; out vec4 o; uniform sampler2D t; uniform vec2 uP; uniform float uFirst;
vec3 s(vec2 d){ vec3 c=texture(t,uv+d*uP).rgb; return uFirst>.5?c/(1.+max(c.r,max(c.g,c.b))*.045):c; }
void main(){ vec3 c=s(vec2(0))*4.+s(vec2(-1,-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1)); o=vec4(min(c/8.,vec3(60)),1); }`;
export const upFS = `${HEAD} in vec2 uv; out vec4 o; uniform sampler2D t; uniform vec2 uP; uniform float uK;
void main(){ vec3 c=(texture(t,uv+uP*vec2(-1,-1)).rgb+texture(t,uv+uP*vec2(1,-1)).rgb+texture(t,uv+uP*vec2(-1,1)).rgb+texture(t,uv+uP*vec2(1,1)).rgb)*2.
  +texture(t,uv+uP*vec2(-2,0)).rgb+texture(t,uv+uP*vec2(2,0)).rgb+texture(t,uv+uP*vec2(0,2)).rgb+texture(t,uv+uP*vec2(0,-2)).rgb; o=vec4(c/12.*uK,1); }`;
export const outFS = `${HEAD}${NOISE} in vec2 uv; out vec4 o; uniform sampler2D tS,tB; uniform float uFade,uT,uLow; uniform vec2 uRes;
void main(){ vec3 c=texture(tS,uv).rgb+texture(tB,uv).rgb*.125; vec2 q=uv-.5; c*=1.-dot(q,q)*.42; c*=uFade;
  c=1.-exp(-c*1.18); c=pow(c,vec3(1./2.2)); c=mix(c,c*c*(3.-2.*c),.38);
  // края растворяются в цвете панелей браузера, чтобы не было видно стыка
  float y=uv.y*uRes.y; c=mix(vec3(.043,.016,.027),c,smoothstep(uLow,uLow+80.,y)*smoothstep(0.,34.,uRes.y-y));
  float n=h21(gl_FragCoord.xy+fract(uT)*61.)+h21(gl_FragCoord.yx+fract(uT*1.7)*37.)-1.; o=vec4(c+n*.0085,1); }`;
