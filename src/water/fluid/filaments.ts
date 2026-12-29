import { course } from "./current.vert";

// A few wet fibres detach from the surface on the second bend. Sample the
// same moving cross sections so each end flows back into its parent fold.
export const filamentVertex = /* glsl */ `
  ${course}
  varying vec4 vStroke;

  vec4 strand(float t, float side, float reach, float turn) {
    float width = min(1.62,uResolution.x/uResolution.y);
    float pick = .046+.24*(1.-reach);
    vec4 data;
    vec3 root = shape(vec2(side>0. ? pick : .5-pick,t),data);
    vec3 point = (modelViewMatrix*vec4(root,1.)).xyz;
    float arc = 6.*t+2.3*side-.18*data.z-8.7*reach;
    float tension = .56+.38*cos(arc)+.11*sin(.72*data.z+reach*6.);
    float ease = bell((t-.512-.16*side)*2.05);
    float spread = (.023+.194*turn)*ease;
    point.x += side*width*spread*tension*reach;
    point.y += width*spread*reach*.13*sin(arc+.13*data.z);
    point.z += .06*cos(3.1*t+5.*reach+.32*data.z) + .43*turn*reach;
    return projectionMatrix*vec4(point,1.);
  }

  void main() {
    float id = float(gl_InstanceID);
    float t = uv.y*1.64-.29;
    float turn = bell((uProgress-.218)*14.);
    float reach = .18+.82*(floor(.5*id)+.34*sin(id*24.1))/15.;
    float side = mod(id,2.)*2.-1.;
    vec4 here = strand(t,side,reach,turn);
    vec4 next = strand(t+.001,side,reach,turn);
    vec2 tangent = normalize((next.xy/next.w-here.xy/here.w)*uResolution);
    float seed = fract(14.7*id+.017*id*id);
    float size = max(1.,uResolution.y*.00142)*(1.+2.6*turn*pow(seed,5.));
    float across = uv.x*2.-1.;
    here.xy += (across*size*2.*here.w/uResolution)*vec2(-tangent.y,tangent.x);
    float pulse = .5+.5*sin(.53*uTime+6.57*id+7.*t-uProgress*18.);
    float presence = (.24+.76*turn)*(1.-smoothstep(.68,.77,uProgress));
    presence *= (.26+.74*pulse)*smoothstep(.74,.91,here.x/here.w+1.+turn);
    float accent = (id==20. || id==15.) ? 1. : 0.;
    vStroke = vec4(across,presence,seed,accent);
    gl_Position = here;
  }
`;

export const filamentFragment = /* glsl */ `
  uniform float uDay;
  varying vec4 vStroke;
  void main() {
    float opacity = 1.-smoothstep(.0,.61+.31*vStroke.z,abs(vStroke.x));
    vec3 line = mix(vec3(.808,.922,1.), vec3(.304,.437,.508),uDay);
    if (vStroke.w>.5) line = mix(vec3(1.,.926,.753),vec3(.748,.637,.439),uDay);
    gl_FragColor = vec4(line,opacity*vStroke.y*(.28+.43*vStroke.z));
  }
`;
