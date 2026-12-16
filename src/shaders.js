// Palette sampled from the PSNG logo glow: orchid, coral, crimson, plum, ivory.
export const common = /* glsl */`
precision highp float;
uniform float uTime, uTwist, uBend, uBreath, uFar, uDeep, uBeat, uGlow;
const vec3 ORCHID = vec3(.86,.50,.80), CORAL = vec3(.98,.55,.50), CRIMSON = vec3(.91,.17,.36),
           PLUM = vec3(.25,.025,.21), IVORY = vec3(1.,.972,.945);
vec3 plain(vec3 d){
  float side = d.x*.5+.5;
  vec3 c = mix(ORCHID, CRIMSON, smoothstep(.1,.95,side));
  c = mix(c, CORAL, .62*smoothstep(.1,.95,abs(d.y)));
  float folds = sin(d.x*3.1+d.z*2.3)*sin(d.y*2.7-d.z*1.9);
  return mix(c, PLUM, .62+.20*folds);
}
float axial(vec3 d){ vec3 a = abs(d); return max(a.x,max(a.y,a.z)); }
// what surfaces are lit by: every open corridor ends in a wide light, as in version one
vec3 env(vec3 d){
  vec3 c = mix(plain(d), vec3(1.,.66,.62), .80*smoothstep(.93,.998,axial(d)));
  return mix(c, vec3(1.,.95,.90), smoothstep(.985,1.,axial(d)));
}
// what the eye sees: the corridors run on, a soft glow and a small light far down each one
vec3 air(vec3 d){
  vec3 c = mix(plain(d), vec3(1.,.66,.62), .55*smoothstep(.97,.9995,axial(d)));
  return mix(c, vec3(1.,.95,.90), smoothstep(.9996,.99995,axial(d)));
}
// One firing front per unit of w: a sharp head and a soft tail. It starts in a logo's centre, runs out
// through its branches, along the arms, and sets off the next logo as it arrives.
float spike(float w){ w = fract(w); return pow(smoothstep(.80,.965,w),1.6)*smoothstep(1.,.975,w); }
float haze(float dist){ return 1.-exp(-pow(dist/uFar*1.75,1.7)); }
// Beyond the range only the corridors go on, and they clear up again: from the near haze at uFar to a much
// slower one by twice that. The corridor you look down (k = 1) is clear from close by. fade thins without popping.
float ringHaze(float dist, float k, float fade){
  float h = mix(haze(dist), 1.-exp(-pow(dist/uDeep,1.5)), max(k*smoothstep(1.,4.,dist), smoothstep(uFar,uFar*2.,dist)));
  return 1.-fade*(1.-h);
}
// twist and bend grow with depth; far away they must level off, or the far corridors would spin and fly off
float reach(float d){ return d<8. ? d : 8.+6.*tanh((d-8.)/6.); }`;

const vertexCommon = /* glsl */`
in vec3 iPos; in vec4 iQuat; in vec3 iData; // scale, phase, fade
vec3 rot(vec4 q, vec3 v){ return v + 2.*cross(q.xyz, cross(q.xyz, v) + q.w*v); }
vec4 project(vec3 w){
  vec4 v = viewMatrix*vec4(w,1.);
  float d = max(-v.z,0.), r = reach(d), a = uTwist*r, c = cos(a), s = sin(a);
  v.xy = mat2(c,s,-s,c)*v.xy + vec2(0., uBend*d*r);
  return projectionMatrix*v;
}
float breath(float ph){ return 1.+uBreath*.055*sin(uTime*.85-ph*6.2832); }
float relief(vec2 p, float ph){
  float r = length(p), a = r>1e-4 ? atan(p.y,p.x) : 0.; // atan(0,0) is undefined
  return -.20*r*r + uBreath*.05*r*r*sin(a*3.+uTime*.7+ph*6.2832);
}`;

const lighting = /* glsl */`
vec3 shade(vec3 n, vec3 vdir, float occ, float pulse, float dist){
  float key = dot(n, normalize(vec3(.35,.8,.45)))*.5+.5;
  float face = max(dot(n,-vdir),0.);
  float l = (.30+.42*key+.36*face)*occ;
  vec3 shadow = mix(PLUM, env(n)*.62, .55);
  vec3 c = mix(shadow, mix(CRIMSON,ORCHID,n.x*-.5+.5)*.9+.12, smoothstep(.08,.48,l));
  c = mix(c, IVORY, smoothstep(.36,.80,l));
  c += env(reflect(vdir,n))*pow(1.-face,3.)*.30;
  c = mix(c, vec3(1.,.16,.38), min(pulse*1.5,1.)*.85);
  c = mix(c, vec3(1.,.93,.80), smoothstep(.55,1.,pulse)*.9);
  return mix(c, air(vdir), haze(dist));
}`;

export const neuronVert = common + vertexCommon + /* glsl */`
in vec3 aNormal;
out vec3 vN, vW; out vec2 vP; out float vPh, vFront;
void main(){
  vec3 p = position; vP = p.xy; vPh = iData.y; vFront = aNormal.z;
  p.z += relief(p.xy, iData.y);
  vec3 n = normalize(aNormal + vec3(.40*p.xy*aNormal.z, 0.));
  vW = iPos + rot(iQuat, p*iData.x*breath(iData.y));
  vN = rot(iQuat, n);
  gl_Position = project(vW);
}`;
export const neuronFrag = common + lighting + /* glsl */`
uniform sampler2D uInk;
in vec3 vN, vW; in vec2 vP; in float vPh, vFront; out vec4 o;
void main(){
  vec3 d = vW-cameraPosition; float dist = length(d); d /= dist;
  float r = length(vP);
  float pulse = spike(r*.8-uBeat+vPh)*smoothstep(.22,.45,r)*uGlow;
  vec3 c = shade(normalize(vN), d, mix(.80,1.06,smoothstep(.05,.6,r)), pulse, dist);
  if(vFront>0. && r<.34){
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
  float face = max(dot(n,-d),0.), rim = 1.-face, calm = 1.-min(pulse*1.2,1.), deep = smoothstep(.6,2.6,dist);
  vec3 tint = mix(vec3(.98,.72,.73), vec3(.82,.20,.32), smoothstep(0.,.8,warm));
  tint = mix(tint, vec3(.46,.09,.23), deep*.85);
  c *= mix(vec3(1.), tint*mix(vec3(.60,.30,.46), vec3(1.), smoothstep(0.,.65,turn)), calm);
  c *= mix(vec3(1.), vec3(.62,.30,.50), rim*rim*calm);
  return mix(c, air(d), h);
}`;
export const helixVert = common + vertexCommon + helix + /* glsl */`
out vec3 vN, vW; out float vWarm, vTurn, vPulse, vFar, vOwn;
void main(){
  vFar = iData.z; // 1 near, -fade for the far corridor rings
  vOwn = own(iPos, rot(iQuat, vec3(0.,0.,1.)));
  float a = position.x*TAU, b = position.y*TAU, strand = position.z/uStrands, m = merge(iPos, vOwn);
  float f = winding(a,strand), w = uHelix*(1.-m), R = iData.x;
  vec3 er = vec3(cos(a),sin(a),0.), ea = vec3(-sin(a),cos(a),0.), ez = vec3(0.,0.,1.);
  vec3 off = er*cos(f)+ez*sin(f);
  vec3 p = er*R+off*w, t = normalize(ea*(R+cos(f)*w)+(ez*cos(f)-er*sin(f))*w*uWind);
  vec3 n1 = normalize(cross(t,ez)), n = n1*cos(b)+cross(n1,t)*sin(b);
  vec3 c = iPos+rot(iQuat,p); float dist = distance(c,cameraPosition);
  vPulse = beat(a,iData.y)*(1.-m);
  vW = c+rot(iQuat,n)*max(girth(a,m)*(1.+.40*vPulse), dist*uPx*mix(.40,.75,vOwn)); vN = rot(iQuat,n);
  vWarm = .5+.5*cos(a*4.); vTurn = mix(dot(rot(iQuat,off), normalize(cameraPosition-c))*.5+.5, .5, m);
  gl_Position = project(vW);
}`;
export const helixFrag = common + lighting + fibre + /* glsl */`
in vec3 vN, vW; in float vWarm, vTurn, vPulse, vFar, vOwn; out vec4 o;
void main(){
  vec3 d = vW-cameraPosition; float dist = length(d); d /= dist;
  o = vec4(fibre(normalize(vN), d, vWarm, vTurn, vPulse, dist, ringHaze(dist, vOwn, vFar<0. ? -vFar : 1.)),1.);
}`;

export const armVert = common + helix + /* glsl */`
in vec4 iA, iD, iC, iR, iS; // see arms.js
out vec3 vN, vW; out float vU, vPulse, vWarm, vTurn;
const float LAND = .8;
vec4 project(vec3 w){
  vec4 v = viewMatrix*vec4(w,1.);
  float d = max(-v.z,0.), r = reach(d), a = uTwist*r, c = cos(a), s = sin(a);
  v.xy = mat2(c,s,-s,c)*v.xy + vec2(0., uBend*d*r);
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
  // the front that leaves the logo fades into the one that travels around the ring
  vPulse = mix(spike(iD.w+u*iS.y-uBeat)*uGlow, beat(a,iS.z)*(1.-m), join);
  // exactly the branch at first, exactly the strand at last, and an even taper in between
  float r = mix(iA.w, girth(a,m), smoothstep(0.,LAND,u));
  r *= mix(1., iS.x, smoothstep(.0,.10,u)); // a branch that forks shares its width
  r *= mix(1.,.5,smoothstep(.72,1.,u));    // and it ends hidden inside the strand
  r *= 1.+.40*vPulse;
  r = max(r, dist*uPx*.40)*abs(iS.w)*smoothstep(0.,.12,iS.x);
  vec3 n = cross(t,v); float nl = length(n); n = nl>1e-4 ? n/nl : vec3(0.,1.,0.);
  float b = position.y*1.5708; vec3 f = cross(n,t); if(dot(f,v)<0.) f = -f;
  vN = n*sin(b)+f*cos(b); vW = p+vN*r;
  vN = normalize(vN + iD.xyz*.30*cos(b)*(1.-smoothstep(.0,.2,u))); // the logo mesh leans its light outwards
  vU = u; vWarm = .5+.5*cos(a*4.); vTurn = mix(dot(outward(a),v)*.5+.5, .5, m);
  gl_Position = project(vW);
}`;
export const armFrag = common + lighting + fibre + /* glsl */`
in vec3 vN, vW; in float vU, vPulse, vWarm, vTurn; out vec4 o;
void main(){
  vec3 d = vW-cameraPosition; float dist = length(d); d /= dist;
  vec3 n = normalize(vN), c = shade(n, d, 1.06, vPulse, dist);
  o = vec4(mix(c, fibre(n, d, vWarm, vTurn, vPulse, dist, haze(dist)), smoothstep(.05,.62,vU)),1.);
}`;

// Glow and lettering ring behind each neuron, drawn back to front.
export const haloVert = common + vertexCommon + /* glsl */`
out vec2 vP; out vec3 vW; out float vFade;
void main(){
  vec3 p = position; vP = p.xy; vFade = iData.z;
  p.z += relief(p.xy, iData.y)-.05;
  vW = iPos + rot(iQuat, p*iData.x*breath(iData.y));
  gl_Position = project(vW);
}`;
export const haloFrag = common + /* glsl */`
uniform sampler2D uInk;
in vec2 vP; in vec3 vW; in float vFade; out vec4 o;
void main(){
  float r = length(vP), dist = length(vW-cameraPosition);
  float near = smoothstep(.12,.3,dist);
  vec3 g = mix(ORCHID*.96, CRIMSON, smoothstep(-.65,.6,vP.x));
  g = mix(g, CORAL, .75*smoothstep(.15,.85,abs(vP.y)));
  g = mix(PLUM*1.6, g, smoothstep(.05,.62,r));
  float a = .90*(1.-smoothstep(.45,1.05,r));
  float ink = r>.8 ? texture(uInk, vP/2.12+.5).r : 0.;
  // a thin bright bed keeps the dark lettering legible over busy depth
  float bed = smoothstep(.80,.93,r)*(1.-smoothstep(.99,1.06,r));
  g = mix(g, vec3(1.,.83,.84), bed*.85); a = max(a, bed*.50*smoothstep(3.,1.2,dist));
  g = mix(g, vec3(.10,.015,.07), ink); a = max(a, ink);
  o = vec4(g, a*vFade*near);
}`;

export const skyVert = /* glsl */`
uniform float uTwist, uBend; uniform mat4 uInv, uRot; out vec3 vD;
// far away the twist and bend level off (see reach), so the sky turns with the far corridors and their lights stay on them
void main(){
  vec4 h = uInv*vec4(position.xy,1.,1.); vec3 v = h.xyz/h.w; float k = -v.z, a = -uTwist*14., c = cos(a), s = sin(a);
  vec2 q = mat2(c,s,-s,c)*(v.xy/k-vec2(0.,uBend*14.));
  vD = mat3(uRot)*vec3(q*k, v.z); gl_Position = vec4(position.xy,1.,1.);
}`;
export const skyFrag = common + `in vec3 vD; out vec4 o; void main(){ o = vec4(air(normalize(vD)),1.); }`;
