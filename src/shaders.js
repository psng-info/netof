// Palette sampled from the PSNG logo glow: orchid, coral, crimson, plum, ivory.
export const common = /* glsl */`
precision highp float;
uniform float uTime, uTwist, uBend, uBreath, uFar, uDeep, uBeat, uGlow, uColor, uHue, uSurge, uSurgeR, uPrism, uAether, uVision, uNonEuclid;
const vec3 ORCHID = vec3(.86,.50,.80), CORAL = vec3(.98,.55,.50), CRIMSON = vec3(.91,.17,.36),
           PLUM = vec3(.25,.025,.21), IVORY = vec3(1.,.972,.945);
void stop(int i, out vec3 a, out vec3 b, out vec3 c, out vec3 dk, out vec3 dp, out vec3 gl){
  if(i==0){      a=vec3(.38,.88,.66); b=vec3(.72,.96,.48); c=vec3(.12,.68,.38); dk=vec3(.02,.16,.11); dp=vec3(.06,.34,.20); gl=vec3(.62,1.,.74); }
  else if(i==1){ a=vec3(.98,.86,.42); b=vec3(1.,.70,.30); c=vec3(.88,.54,.08); dk=vec3(.22,.11,.02); dp=vec3(.40,.23,.04); gl=vec3(1.,.92,.62); }
  else if(i==2){ a=vec3(.96,.46,.56); b=vec3(1.,.54,.34); c=vec3(.88,.12,.24); dk=vec3(.22,.02,.08); dp=vec3(.44,.07,.14); gl=vec3(1.,.64,.56); }
  else {         a=vec3(.44,.76,.98); b=vec3(.56,.58,1.); c=vec3(.16,.36,.92); dk=vec3(.03,.05,.24); dp=vec3(.09,.18,.46); gl=vec3(.64,.82,1.); }
}
void palette(float h, out vec3 cA, out vec3 cB, out vec3 cC, out vec3 cDark, out vec3 cDeep, out vec3 cGlow){
  if(uColor<=0.){ cA=ORCHID; cB=CORAL; cC=CRIMSON; cDark=PLUM; cDeep=vec3(.46,.09,.23); cGlow=vec3(1.,.66,.62); }
  else {
    float x = mod(h, 4.); int i0 = int(floor(x))%4; if(i0<0) i0 += 4; int i1 = (i0+1)%4;
    float t = smoothstep(.12, .88, fract(x));
    vec3 a0,b0,c0,dk0,dp0,gl0, a1,b1,c1,dk1,dp1,gl1;
    stop(i0,a0,b0,c0,dk0,dp0,gl0); stop(i1,a1,b1,c1,dk1,dp1,gl1);
    cA   =mix(ORCHID,           mix(a0,a1,t),   uColor);
    cB   =mix(CORAL,            mix(b0,b1,t),   uColor);
    cC   =mix(CRIMSON,          mix(c0,c1,t),   uColor);
    cDark=mix(PLUM,             mix(dk0,dk1,t), uColor);
    cDeep=mix(vec3(.46,.09,.23),mix(dp0,dp1,t), uColor);
    cGlow=mix(vec3(1.,.66,.62), mix(gl0,gl1,t), uColor);
  }
  if(uVision>0.){
    float vw = .5+.5*sin(uTime*.22);
    vec3 vA = mix(vec3(.12,.82,.98), vec3(1.,.74,.28), vw);
    vec3 vB = mix(vec3(1.,.82,.36), vec3(.22,.92,.88), vw);
    vec3 vC = mix(vec3(.58,.22,.96), vec3(.90,.24,.30), vw);
    vec3 vDk = mix(vec3(.012,.008,.052), vec3(.036,.006,.024), vw);
    vec3 vDp = mix(vec3(.04,.03,.17), vec3(.11,.02,.06), vw);
    vec3 vGl = mix(vec3(.45,.92,1.), vec3(1.,.78,.42), vw);
    cA=mix(cA,vA,uVision); cB=mix(cB,vB,uVision); cC=mix(cC,vC,uVision);
    cDark=mix(cDark,vDk,uVision); cDeep=mix(cDeep,vDp,uVision); cGlow=mix(cGlow,vGl,uVision);
  }
  if(uNonEuclid>0.){
    vec3 neA=vec3(.12,.86,.74), neB=vec3(.78,.96,.95), neC=vec3(.16,.44,.94);
    vec3 neDk=vec3(.010,.028,.045), neDp=vec3(.02,.08,.14), neGl=vec3(.32,1.,.88);
    cA=mix(cA,neA,uNonEuclid); cB=mix(cB,neB,uNonEuclid); cC=mix(cC,neC,uNonEuclid);
    cDark=mix(cDark,neDk,uNonEuclid); cDeep=mix(cDeep,neDp,uNonEuclid); cGlow=mix(cGlow,neGl,uNonEuclid);
  }
}
vec3 plain(vec3 d, float h){
  vec3 cA,cB,cC,cDark,cDeep,cGlow; palette(h, cA,cB,cC,cDark,cDeep,cGlow);
  float side = d.x*.5+.5;
  vec3 c = mix(cA, cC, smoothstep(.1,.95,side));
  c = mix(c, cB, .62*smoothstep(.1,.95,abs(d.y)));
  float folds = sin(d.x*3.1+d.z*2.3)*sin(d.y*2.7-d.z*1.9);
  return mix(c, cDark, .62+.20*folds);
}
float axial(vec3 d){ vec3 a = abs(d); return max(a.x,max(a.y,a.z)); }
// what surfaces are lit by: every open corridor ends in a wide light, as in version one
vec3 env(vec3 d){
  vec3 cA,cB,cC,cDark,cDeep,cGlow; palette(uHue, cA,cB,cC,cDark,cDeep,cGlow);
  vec3 c = mix(plain(d, uHue), cGlow, .80*smoothstep(.93,.998,axial(d)));
  return mix(c, vec3(1.,.95,.90), smoothstep(.985,1.,axial(d)));
}
// what the eye sees: the corridors run on, a soft glow and a small light far down each one
vec3 air(vec3 d){
  float ax = axial(d), h = uHue + uColor*ax*.25;
  vec3 cA,cB,cC,cDark,cDeep,cGlow; palette(h, cA,cB,cC,cDark,cDeep,cGlow);
  vec3 c = mix(plain(d, h), cGlow, .55*smoothstep(.97,.9995,ax));
  if(uPrism>0.) c = mix(c, .45+.40*cos(6.2832*(vec3(.0,.33,.67)+ax*1.2+uTime*.15)), uPrism*.28);
  if(uAether>0.) c = mix(c, mix(vec3(.24,.08,.22), vec3(.98,.84,.58), ax*ax), uAether*.35);
  if(uVision>0.){
    vec3 ad = abs(d);
    float m1 = min(ad.x, min(ad.y, ad.z)), m2 = ad.x+ad.y+ad.z - ax - m1;
    float ang = atan(m2, m1 + 1e-4), rad = sqrt(max(1.-ax*ax, 0.));
    float cu = m1/max(ax,1e-4), cv = m2/max(ax,1e-4);
    float web = pow(abs(cos((cu+cv)*18.)*cos((cu-cv)*18.)), 10.)*smoothstep(.99,.68,ax);
    float rays = pow(.5+.5*cos(ang*12.), 4.)*smoothstep(.998,.92,ax);
    float rings = pow(.5+.5*sin(rad*44.-uTime*.9), 6.)*smoothstep(.65,.99,ax);
    float flame = .5+.5*sin(rad*10.-uTime*.5+cos(ang*12.)*.6);
    vec3 goldCyan = mix(vec3(.12,.82,.98), vec3(1.,.72,.24), flame);
    float skyFlash = .5 + .5*sin(uTime*.55 - rings*6.0);
    float burst = pow(max(0., sin(uTime*.38)), 6.);
    vec3 mandala = mix(goldCyan, vec3(1.,.86,.42), rays)*(rays*.24 + rings*.32) + mix(vec3(.48,.22,.96), vec3(1.,.66,.26), flame)*web*.18 + vec3(.90,.96,1.)*pow(rings, 2.2)*(.12 + .22*burst)*skyFlash;
    c = mix(c, c*vec3(.64,.66,.96) + mandala, uVision);
  }
  if(uNonEuclid>0.) c *= mix(1., .62, uNonEuclid);
  return mix(c, vec3(1.,.95,.90), smoothstep(.9996,.99995,ax));
}
// One firing front per unit of w: a sharp head and a soft tail. It starts in a logo's centre, runs out
// through its branches, along the arms, and sets off the next logo as it arrives.
float spike(float w){ w = fract(w); return pow(smoothstep(.80,.965,w),1.6)*smoothstep(1.,.975,w); }
float surge(float dist){
  float s = uSurge*exp(-pow((dist-uSurgeR)/1.5, 2.));
  if(uVision>0.){
    float w1 = exp(-pow((dist - mod(uTime*5.2, 38.))/1.55, 2.));
    float win = exp(-pow((dist - (46. - mod(uTime*4.4, 46.)))/1.45, 2.)) * .85;
    s = max(s, uVision * min(1.15, w1 + win));
  }
  return s;
}
void partnerCol(float pid, out vec3 pA, out vec3 pB){
  int p = int(floor(pid+.5));
  if(p==0){       pA=vec3(.05,.68,.95); pB=vec3(1.,.58,.18); }
  else if(p==1){  pA=vec3(.05,.92,1.);  pB=vec3(1.,.12,.90); }
  else if(p==2){  pA=vec3(.88,.08,.22); pB=vec3(.30,.70,.64); }
  else if(p==3){  pA=vec3(.95,.93,1.);  pB=vec3(.46,.24,.68); }
  else if(p==4){  pA=vec3(1.,.82,.38);  pB=vec3(1.,.42,.45); }
  else if(p==5){  pA=vec3(.14,.76,.48); pB=vec3(.08,.38,.42); }
  else if(p==6){  pA=vec3(.88,.72,.40); pB=vec3(.06,.38,.22); }
  else if(p==7){  pA=vec3(.28,.42,1.);  pB=vec3(1.,.14,.58); }
  else if(p==8){  pA=vec3(.22,.84,1.);  pB=vec3(.78,.32,1.); }
  else if(p==9){  pA=vec3(.32,.66,.90); pB=vec3(.52,.88,.66); }
  else if(p==10){ pA=vec3(.18,.66,.60); pB=vec3(.64,.36,.92); }
  else if(p==11){ pA=vec3(.94,.48,.72); pB=vec3(.98,.76,.86); }
  else if(p==12){ pA=vec3(.98,.62,.46); pB=vec3(1.,.84,.62); }
  else if(p==13){ pA=vec3(.84,.50,.92); pB=vec3(.98,.74,.96); }
  else if(p==14){ pA=vec3(.46,.86,.74); pB=vec3(.82,.96,.90); }
  else if(p==15){ pA=vec3(.95,.38,.54); pB=vec3(1.,.78,.70); }
  else if(p==16){ pA=vec3(.96,.78,.48); pB=vec3(.72,.40,.84); }
  else if(p==17){ pA=vec3(.42,.74,.96); pB=vec3(.74,.90,1.); }
  else {          pA=vec3(.98,.48,.62); pB=vec3(1.,.76,.52); }
}
float haze(float dist){ return 1.-exp(-pow(dist/uFar*1.75,1.7)); }
// Beyond the range only the corridors go on, and they clear up again: from the near haze at uFar to a much
// slower one by twice that. The corridor you look down (k = 1) is clear from close by. fade thins without popping.
float ringHaze(float dist, float k, float fade){
  float h = mix(haze(dist), 1.-exp(-pow(dist/uDeep,1.5)), max(k*smoothstep(1.,4.,dist), smoothstep(uFar*.50,uFar*1.15,dist)));
  return 1.-fade*(1.-h);
}
// twist and bend grow with depth; far away they must level off, or the far corridors would spin and fly off
float reach(float d){ return d<8. ? d : 8.+6.*tanh((d-8.)/6.); }
vec3 warpNE(vec3 v){
  float d = max(-v.z, 0.), r = reach(d), t = .28*smoothstep(0., 1.8, d) + .72*(r/14.);
  float sad = (.38*sin(r*.30 - uTime*.42) + .18*cos(uTime*.23))*t;
  float lt = (.50*log(1. + r*.45) + .24*sin(r*.24 - uTime*.31))*t;
  vec2 q = vec2(v.x*exp(sad), v.y*exp(-sad));
  float lc = cos(lt), ls = sin(lt);
  q = mat2(lc, ls, -ls, lc)*q;
  float dn = max(d, .65); vec2 s = q/dn; float sl = length(s);
  if(sl > 1e-4){
    float fk = clamp(sl*.85, 1e-4, 2.1);
    s *= mix(1., .5*(exp(fk)-exp(-fk))/fk, t*.58);
  }
  return vec3(s*dn + vec2(.11*sin(uTime*.26), -.08*cos(uTime*.19))*d*t, v.z);
}`;

const vertexCommon = /* glsl */`
in vec3 iPos; in vec4 iQuat; in vec3 iData; // scale, phase, fade
vec3 rot(vec4 q, vec3 v){ return v + 2.*cross(q.xyz, cross(q.xyz, v) + q.w*v); }
vec4 project(vec3 w){
  vec4 v = viewMatrix*vec4(w,1.);
  float d = max(-v.z,0.), r = reach(d), a = uTwist*r, c = cos(a), s = sin(a);
  v.xy = mat2(c,s,-s,c)*v.xy + vec2(0., uBend*d*r);
  if(uNonEuclid>0.) v.xyz = mix(v.xyz, warpNE(v.xyz), uNonEuclid);
  return projectionMatrix*v;
}
float breath(float ph){ return 1.+uBreath*.055*sin(uTime*.85-ph*6.2832); }
float relief(vec2 p, float ph){
  float r = length(p), a = r>1e-4 ? atan(p.y,p.x) : 0.; // atan(0,0) is undefined
  return -.20*r*r + uBreath*.05*r*r*sin(a*3.+uTime*.7+ph*6.2832);
}`;

const lighting = /* glsl */`
vec3 shade(vec3 n, vec3 vdir, float occ, float pulse, float dist){
  vec3 cA,cB,cC,cDark,cDeep,cGlow; palette(uHue, cA,cB,cC,cDark,cDeep,cGlow);
  float key = dot(n, normalize(vec3(.35,.8,.45)))*.5+.5;
  float face = max(dot(n,-vdir),0.);
  float l = (.30+.42*key+.36*face)*occ;
  vec3 shadow = mix(cDark, env(n)*.62, .55);
  vec3 c = mix(shadow, mix(cC,cA,n.x*-.5+.5)*.9+.12, smoothstep(.08,.48,l));
  c = mix(c, IVORY, smoothstep(.36,.80,l));
  c += env(reflect(vdir,n))*pow(1.-face,3.)*mix(.30,.58,uVision);
  c = mix(c, mix(mix(vec3(1.,.16,.38), min(cC*1.18,1.), uColor), mix(vec3(1.,.82,.34), vec3(.20,.96,.82), uNonEuclid), max(uVision, uNonEuclid)), min(pulse*1.5,1.)*.85);
  c = mix(c, mix(vec3(1.,.93,.80), vec3(.95,1.,.98), uNonEuclid), smoothstep(mix(.55,.46,uVision),1.,pulse)*mix(.9,1.,uVision));
  if(uVision>0.) c += (vec3(.14,.74,1.)*pow(1.-face,2.4)*.38 + vec3(1.,.98,.92)*smoothstep(.58,1.1,pulse)*.72)*uVision;
  if(uNonEuclid>0.) c += vec3(.96,.52,.24)*pow(1.-face,2.6)*.38*uNonEuclid;
  if(uPrism>0.) c = mix(c, .55+.45*cos(6.2832*(vec3(.0,.33,.67)+face*.6+uTime*.18)), uPrism*.38);
  if(uAether>0.) c = mix(c, mix(vec3(1.,.82,.54), vec3(.98,.94,.86), face), uAether*.42);
  return mix(c, air(vdir), haze(dist));
}`;

export const neuronVert = common + vertexCommon + /* glsl */`
in vec3 aNormal;
out vec3 vN, vW; out vec2 vP; out float vPh, vFront, vInk;
void main(){
  vec3 p = position; vP = p.xy; vPh = iData.y; vFront = aNormal.z; vInk = iData.z;
  p.z += relief(p.xy, iData.y);
  vec3 n = normalize(aNormal + vec3(.40*p.xy*aNormal.z, 0.));
  vW = iPos + rot(iQuat, p*iData.x*breath(iData.y));
  vN = rot(iQuat, n);
  gl_Position = project(vW);
}`;
export const neuronFrag = common + lighting + /* glsl */`
uniform sampler2D uInk;
in vec3 vN, vW; in vec2 vP; in float vPh, vFront, vInk; out vec4 o;
void main(){
  vec3 d = vW-cameraPosition; float dist = length(d); d /= dist;
  float r = length(vP);
  float pulse = min(1., spike(r*.8-uBeat+vPh)*smoothstep(.22,.45,r)*uGlow + surge(dist));
  vec3 c = shade(normalize(vN), d, mix(.80,1.06,smoothstep(.05,.6,r)), pulse, dist);
  if(vInk<0.){
    vec3 pA, pB; partnerCol(floor(-vInk+.5)-1., pA, pB);
    float tw = .60*(1.-smoothstep(.36,.98,r))*(1.-haze(dist));
    vec3 pc = mix(pA, pB, smoothstep(.18,.86,r));
    c = mix(c, c*(.35+.85*pc)+pc*.22, tw);
  }
  if(vFront>0. && r<.34 && vInk>.5){
    float ink = texture(uInk, vP/2.12+.5).r;
    c = mix(c, mix(vec3(.07,.01,.05), air(d), haze(dist)), ink);
  }
  o = vec4(c,1.);
}`;

// The helices: rings of neurons wound around each other, and the long branches of the logos that join them.
const helix = /* glsl */`
uniform float uHelix, uStrands, uWind, uPx;
const float TAU = 6.28318531;
// far away the strands of a ring close up into one; in the corridor you look down (k = 1) only by the range
float merge(vec3 c, float k){ return smoothstep(mix(3.6,uFar-2.,k), mix(4.6,uFar,k), distance(c,cameraPosition)); }
float merge(vec3 c){ return merge(c, 0.); }
// 1 for a ring whose axis runs through the eye, 0 from about one cell to the side
float own(vec3 c, vec3 axis){ vec3 v = cameraPosition-c; return 1.-smoothstep(.45,1.,length(v-axis*dot(v,axis))); }
float girth(float a, float m){ return mix(.0056*(1.+.28*cos(a*4.+3.14159)), .0105, m); }
float winding(float a, float strand){ return a*uWind+strand*TAU; }
// 8 fixed angles around every ring (4 logo corners + 4 midpoints); glints line up through depth and pulse only with depth
float beat(float a, float ph){
  float glint = pow(.5+.5*cos(a*8.), 2.5);
  float w = fract(ph-uBeat);
  float wave = smoothstep(.18,.72,w)*smoothstep(1.,.80,w);
  return (.28+.56*wave)*glint*uGlow;
}`;
const fibre = /* glsl */`
// The same ivory as in the logos. Between two logos a strand warms up, at its turning away it falls into shadow.
vec3 fibre(vec3 n, vec3 d, float warm, float turn, float pulse, float dist, float h){
  vec3 c = shade(n, d, mix(.70,1.06,turn), 0., 0.); // a passing front lights the strand up to the logos' ivory
  vec3 cA,cB,cC,cDark,cDeep,cGlow; palette(uHue + uColor*dist*.015, cA,cB,cC,cDark,cDeep,cGlow);
  float face = max(dot(n,-d),0.), rim = 1.-face, calm = 1.-min(pulse*1.2,1.), deep = smoothstep(.6,2.6,dist);
  vec3 warmA = mix(mix(mix(vec3(.98,.72,.73), mix(cB, vec3(1.), .45), uColor), vec3(1.,.84,.38), uVision), vec3(.78,.98,.94), uNonEuclid);
  vec3 warmB = mix(mix(mix(vec3(.82,.20,.32), cC, uColor), vec3(.14,.82,.98), uVision), vec3(.96,.52,.24), uNonEuclid);
  vec3 tint = mix(warmA, warmB, smoothstep(0.,.8,warm));
  tint = mix(tint, cDeep, deep*.72);
  vec3 sh = mix(mix(mix(vec3(.60,.30,.46), mix(cDark*1.8+.10, vec3(.6), .25), uColor), vec3(.16,.18,.44), uVision), vec3(.04,.16,.22), uNonEuclid);
  vec3 rimC = mix(mix(mix(vec3(.62,.30,.50), mix(cDark*1.8+.12, cA, .35), uColor), vec3(.28,.86,1.), uVision), vec3(.24,.96,.84), uNonEuclid);
  c *= mix(vec3(1.), tint*mix(sh, vec3(1.), smoothstep(0.,.65,turn)), calm);
  c *= mix(vec3(1.), rimC, rim*rim*calm);
  if(uVision>0.) c = mix(c, vec3(1.,.98,.92), smoothstep(.48,1.02,pulse)*.86*uVision) + mix(vec3(.16,.76,1.), vec3(1.,.88,.42), pulse)*pow(rim,2.0)*.48*(1.-h)*uVision;
  if(uNonEuclid>0.) c += mix(vec3(.14,.92,.78), vec3(.98,.58,.26), .5+.5*sin(dist*.55-uTime*1.4))*pow(rim,2.2)*.48*(1.-h)*uNonEuclid;
  return mix(c, air(d), h);
}`;
export const helixVert = common + vertexCommon + helix + /* glsl */`
out vec3 vN, vW; out float vWarm, vTurn, vPulse, vFar, vOwn, vTunnel;
void main(){
  vFar = iData.z; // 1 near, -fade for the far corridor rings
  vec3 axis = rot(iQuat, vec3(0.,0.,1.)), toEye = cameraPosition-iPos;
  float distC = max(length(toEye), 1e-4), lat = length(toEye-axis*dot(toEye,axis)), align = abs(dot(axis, toEye/distC));
  vOwn = 1.-smoothstep(.45,1.,lat);
  vTunnel = max(vOwn, smoothstep(.28,.66,align)*(1.-smoothstep(7.5,13.5,lat)));
  float a = position.x*TAU, b = position.y*TAU, strand = position.z/uStrands, m = merge(iPos, vOwn);
  float f = winding(a,strand), w = uHelix*(1.-m), R = iData.x;
  vec3 er = vec3(cos(a),sin(a),0.), ea = vec3(-sin(a),cos(a),0.), ez = vec3(0.,0.,1.);
  vec3 off = er*cos(f)+ez*sin(f);
  vec3 p = er*R+off*w, t = normalize(ea*(R+cos(f)*w)+(ez*cos(f)-er*sin(f))*w*uWind);
  vec3 n1 = normalize(cross(t,ez)), n = n1*cos(b)+cross(n1,t)*sin(b);
  vec3 c = iPos+rot(iQuat,p); float dist = distance(c,cameraPosition), sg = surge(dist);
  if(uVision>0.){
    float gate = pow(max(0., sin(uTime*.34)), 4.);
    float sw = pow(.5 + .5*sin(c.x*.34 + c.y*.28 - uTime*1.35), 14.) * gate * .95;
    sg = max(sg, uVision * min(1.15, sw));
  }
  vPulse = min(1., beat(a,iData.y)*(1.-m) + sg);
  vW = c+rot(iQuat,n)*max(girth(a,m)*(1.+.40*vPulse+.38*sg)*mix(1.,.62,uVision)*mix(1.,.78,uNonEuclid), dist*uPx*mix(.52,.84,vTunnel)); vN = rot(iQuat,n);
  vWarm = .5+.5*cos(a*4.); vTurn = mix(dot(rot(iQuat,off), normalize(cameraPosition-c))*.5+.5, .5, m);
  gl_Position = project(vW);
}`;
export const helixFrag = common + lighting + fibre + /* glsl */`
in vec3 vN, vW; in float vWarm, vTurn, vPulse, vFar, vOwn, vTunnel; out vec4 o;
void main(){
  vec3 d = vW-cameraPosition; float dist = length(d); d /= dist;
  o = vec4(fibre(normalize(vN), d, vWarm, vTurn, vPulse, dist, ringHaze(dist, vTunnel, vFar<0. ? -vFar : 1.)),1.);
}`;

export const armVert = common + helix + /* glsl */`
in vec4 iA, iD, iC, iR, iS; // see arms.js
out vec3 vN, vW; out float vU, vPulse, vWarm, vTurn, vPid;
const float LAND = .8;
vec4 project(vec3 w){
  vec4 v = viewMatrix*vec4(w,1.);
  float d = max(-v.z,0.), r = reach(d), a = uTwist*r, c = cos(a), s = sin(a);
  v.xy = mat2(c,s,-s,c)*v.xy + vec2(0., uBend*d*r);
  if(uNonEuclid>0.) v.xyz = mix(v.xyz, warpNE(v.xyz), uNonEuclid);
  return projectionMatrix*v;
}
vec3 e1, e2, nz; float wide;
float angleAt(float u){ return iR.x+iR.y*(u-LAND); }
vec3 outward(float a){ float f = winding(a,iR.w); return (e1*cos(a)+e2*sin(a))*cos(f)+nz*sin(f); }
// one plain curve from the branch to its strand, tangent to both; it only falls into the winding at the very end
vec3 along(float u){
  float a = angleAt(u), s = min(u/LAND,1.), q = 1.-s, reach = iR.y*LAND*iR.z;
  vec3 c;
  if(u>=LAND) c = iC.xyz+(e1*cos(a)+e2*sin(a))*iR.z;
  else {
    vec3 p1 = iC.xyz+(e1*cos(iR.x)+e2*sin(iR.x))*iR.z, t1 = (e2*cos(iR.x)-e1*sin(iR.x))*reach;
    c = iA.xyz*((1.+2.*s)*q*q) + iD.xyz*abs(reach)*(s*q*q) + p1*(s*s*(3.-2.*s)) - t1*(s*s*q);
  }
  return c + outward(a)*wide*smoothstep(.50,LAND,u);
}
void main(){
  float axis = iC.w, m = merge(iC.xyz); wide = uHelix*(1.-m);
  nz = axis<.5 ? vec3(1,0,0) : axis<1.5 ? vec3(0,1,0) : vec3(0,0,1);
  e1 = axis<.5 ? vec3(0,0,-1) : vec3(1,0,0); e2 = axis>.5 && axis<1.5 ? vec3(0,0,-1) : vec3(0,1,0);
  float u = position.x, a = angleAt(u), join = smoothstep(.25,.62,u);
  vec3 p = along(u), t = normalize(along(u+.006)-along(u-.006));
  vec3 v = cameraPosition-p; float dist = length(v); v /= dist;
  float rawW = iS.w; vPid = rawW>=1. ? floor(rawW)-1. : -1.; float fade = rawW>=1. ? fract(rawW)/.98 : abs(rawW);
  // the front that leaves the logo fades into the one that travels around the ring
  vPulse = min(1., mix(spike(iD.w+u*iS.y-uBeat)*uGlow, beat(a,iS.z)*(1.-m), join) + surge(dist));
  // exactly the branch at first, exactly the strand at last, and an even taper in between
  float r = mix(iA.w, girth(a,m), smoothstep(0.,LAND,u));
  r *= mix(1., iS.x, smoothstep(.0,.10,u)); // a branch that forks shares its width
  r *= mix(1.,.5,smoothstep(.72,1.,u));    // and it ends hidden inside the strand
  r *= 1.+.40*vPulse;
  r = max(r*mix(1.,.62,uVision), dist*uPx*.40)*fade*smoothstep(0.,.12,iS.x);
  vec3 n = cross(t,v); float nl = length(n); n = nl>1e-4 ? n/nl : vec3(0.,1.,0.);
  float b = position.y*1.5708; vec3 f = cross(n,t); if(dot(f,v)<0.) f = -f;
  vN = n*sin(b)+f*cos(b); vW = p+vN*r;
  vN = normalize(vN + iD.xyz*.30*cos(b)*(1.-smoothstep(.0,.2,u))); // the logo mesh leans its light outwards
  vU = u; vWarm = .5+.5*cos(a*4.); vTurn = mix(dot(outward(a),v)*.5+.5, .5, m);
  gl_Position = project(vW);
}`;
export const armFrag = common + lighting + fibre + /* glsl */`
in vec3 vN, vW; in float vU, vPulse, vWarm, vTurn, vPid; out vec4 o;
void main(){
  vec3 d = vW-cameraPosition; float dist = length(d); d /= dist;
  vec3 n = normalize(vN), c = shade(n, d, 1.06, vPulse, dist);
  vec3 f = mix(c, fibre(n, d, vWarm, vTurn, vPulse, dist, haze(dist)), smoothstep(.05,.62,vU));
  if(vPid>=0.){
    vec3 pA, pB; partnerCol(vPid, pA, pB);
    float tw = .55*(1.-smoothstep(.05,.78,vU))*(1.-haze(dist));
    vec3 pc = mix(pA, pB, vU);
    f = mix(f, f*(.35+.85*pc)+pc*.18, tw);
  }
  o = vec4(f,1.);
}`;

// Glow and lettering ring behind each neuron, drawn back to front.
export const haloVert = common + vertexCommon + /* glsl */`
out vec2 vP; out vec3 vW; out float vFade, vPid;
void main(){
  vec3 p = position; vP = p.xy;
  vPid = iData.z<-.5 ? floor(-iData.z)-1. : -1.;
  vFade = iData.z<-.5 ? fract(-iData.z)/.98 : iData.z;
  p.z += relief(p.xy, iData.y)-.05;
  vW = iPos + rot(iQuat, p*iData.x*breath(iData.y));
  gl_Position = project(vW);
}`;
export const haloFrag = common + /* glsl */`
uniform sampler2D uInk;
in vec2 vP; in vec3 vW; in float vFade, vPid; out vec4 o;
void main(){
  vec3 cA,cB,cC,cDark,cDeep,cGlow; palette(uHue, cA,cB,cC,cDark,cDeep,cGlow);
  if(vPid>=0.){ vec3 pA,pB; partnerCol(vPid, pA, pB); cA=mix(cA,pA,.72); cC=mix(cC,pB,.72); cB=mix(cB,mix(pA,pB,.5),.55); }
  float r = length(vP), dist = length(vW-cameraPosition);
  float near = smoothstep(.12,.3,dist);
  vec3 g = mix(cA*.96, cC, smoothstep(-.65,.6,vP.x));
  g = mix(g, cB, .75*smoothstep(.15,.85,abs(vP.y)));
  g = mix(cDark*1.6, g, smoothstep(.05,.62,r));
  float a = .90*(1.-smoothstep(.45,1.05,r));
  if(uVision>0.){
    float ang = r>1e-4 ? atan(vP.y, vP.x) : 0.;
    float petal = pow(.5+.5*cos(ang*12.+uTime*.25), 3.);
    float spoke = pow(.5+.5*cos(ang*24.-uTime*.40), 5.)*smoothstep(.35,.78,r);
    float ring = pow(.5+.5*sin(r*34.-uTime*.55), 5.);
    float flash = pow(max(0., sin(uTime*.48 - r*8.)), 6.);
    vec3 sac = mix(mix(vec3(.12,.82,.98), vec3(1.,.64,.22), spoke), vec3(1.,.88,.44), petal);
    g = mix(g, mix(sac, vec3(1.,.98,.86), min(1., ring*.55 + flash*.55)), uVision*.84*smoothstep(.18,.88,r));
    a = mix(a, max(a, (.38*petal+.24*spoke+.30*ring+.22*flash)*(1.-smoothstep(.68,1.06,r))), uVision);
  }
  if(uNonEuclid>0.){
    float ang = r>1e-4 ? atan(vP.y, vP.x) : 0.;
    float hring = pow(.5+.5*cos(log(max(r,.08))*18.-uTime*.9), 5.);
    float harc = pow(.5+.5*cos(ang*7.+sin(r*9.-uTime*.5)*1.2), 4.)*smoothstep(.30,.80,r);
    vec3 nec = mix(vec3(.14,.92,.78), vec3(.96,.52,.24), harc);
    g = mix(g, mix(nec, vec3(.86,.98,.94), hring*.55), uNonEuclid*.76*smoothstep(.18,.88,r));
    a = mix(a, max(a, (.36*hring+.28*harc)*(1.-smoothstep(.68,1.06,r))), uNonEuclid);
  }
  float ink = vPid<0. && r>.8 ? texture(uInk, vP/2.12+.5).r : 0.;
  // a thin bright bed keeps the dark lettering legible over busy depth
  float bed = vPid<0. ? smoothstep(.80,.93,r)*(1.-smoothstep(.99,1.06,r)) : 0.;
  g = mix(g, mix(vec3(1.,.83,.84), vec3(1.,.94,.76), uVision), bed*.85); a = max(a, bed*.50*smoothstep(3.,1.2,dist));
  g = mix(g, mix(vec3(.10,.015,.07), vec3(.02,.01,.08), uVision), ink); a = max(a, ink);
  o = vec4(g, a*vFade*near);
}`;

// Partner & team emblems with feathered outer motifs sitting organically over neuron hubs.
export const badgeVert = common + vertexCommon + /* glsl */`
in vec3 aNormal;
out vec3 vN, vW; out vec2 vP; out float vPh, vSlot;
void main(){
  vec3 p = position; vP = p.xy; vPh = iData.y; vSlot = iData.z;
  p.z += relief(p.xy, iData.y);
  vW = iPos + rot(iQuat, p*iData.x*breath(iData.y));
  vN = rot(iQuat, aNormal);
  gl_Position = project(vW);
}`;
export const badgeFrag = common + lighting + /* glsl */`
uniform sampler2D uPartners;
in vec3 vN, vW; in vec2 vP; in float vPh, vSlot; out vec4 o;
void main(){
  float r = length(vP)/.84; if(r>1.) discard;
  float idx = floor(vSlot+.5), col = mod(idx, 4.), row = floor(idx/4.);
  vec2 luv = clamp(vP/1.68+.5, .005, .995);
  vec2 uv = vec2((col+luv.x)/4., (2.-row+luv.y)/3.);
  vec4 tex = texture(uPartners, uv); if(tex.a<.01) discard;
  vec3 d = vW-cameraPosition; float dist = length(d); d /= dist; vec3 n = normalize(vN);
  float key = dot(n, normalize(vec3(.35,.8,.45)))*.5+.5, face = max(dot(n,-d),0.);
  vec3 lit = tex.rgb*(.78+.16*key+.14*face);
  lit += env(reflect(d,n))*pow(1.-face,3.)*.24;
  float pulse = min(1., smoothstep(.55,.96,r)*spike(r*.8-uBeat+vPh)*uGlow + surge(dist));
  lit = mix(lit, vec3(1.,.93,.80), pulse*.82);
  float fade = 1.-smoothstep(uFar*.78, uFar, dist);
  o = vec4(mix(lit, air(d), haze(dist)), tex.a*fade);
}`;

export const skyVert = /* glsl */`
uniform float uTwist, uBend, uTime, uNonEuclid; uniform mat4 uInv, uRot; out vec3 vD;
// far away the twist and bend level off (see reach), so the sky turns with the far corridors and their lights stay on them
void main(){
  vec4 h = uInv*vec4(position.xy,1.,1.); vec3 v = h.xyz/h.w; float k = -v.z;
  vec2 p = v.xy/k;
  if(uNonEuclid>0.){
    vec2 q = p - vec2(.11*sin(uTime*.26), -.08*cos(uTime*.19));
    float ql = length(q);
    if(ql > 1e-4){
      float sl = ql;
      for(int i=0; i<3; i++){
        float fk = clamp(sl*.85, 1e-4, 2.1);
        sl = ql / mix(1., .5*(exp(fk)-exp(-fk))/fk, .58);
      }
      q *= sl / ql;
    }
    float lt = .50*log(1. + 14.*.45) + .24*sin(14.*.24 - uTime*.31);
    float lc = cos(-lt), ls = sin(-lt);
    q = mat2(lc, ls, -ls, lc)*q;
    float sad = .38*sin(14.*.30 - uTime*.42) + .18*cos(uTime*.23);
    q = vec2(q.x*exp(-sad), q.y*exp(sad));
    p = mix(p, q, uNonEuclid);
  }
  float a = -uTwist*14., c = cos(a), s = sin(a);
  vec2 qd = mat2(c,s,-s,c)*(p - vec2(0.,uBend*14.));
  vD = mat3(uRot)*vec3(qd*k, v.z); gl_Position = vec4(position.xy,1.,1.);
}`;
export const skyFrag = common + /* glsl */`
in vec3 vD; out vec4 o;
void main(){
  vec3 d = normalize(vD), c = air(d);
  if(uNonEuclid>0.){
    vec2 p = d.xy / (1. + abs(d.z));
    float rho = clamp(length(p), 0., .985);
    float hd = .5*log((1.+rho)/max(1.-rho, 1e-4));
    float ang = atan(d.y, d.x);
    float horo = pow(.5 + .5*cos(hd*16. - uTime*.85), 5.);
    float spoke = pow(.5 + .5*cos(ang*7. + sin(hd*3.2 - uTime*.45)*1.4), 4.);
    float lattice = pow(.5 + .5*sin(hd*9. + cos(ang*14.)*2.2 - uTime*.55), 6.);
    vec3 neSky = mix(vec3(.008,.025,.045), vec3(.06,.42,.40), horo*.52 + spoke*.24) + vec3(.95,.54,.24)*lattice*.34 + vec3(.72,.98,.92)*horo*spoke*.45;
    c = mix(c, neSky, uNonEuclid*.88);
  }
  o = vec4(c, 1.);
}`;
