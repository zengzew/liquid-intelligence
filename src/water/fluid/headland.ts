import { atmosphere } from "./atmosphere";

// Work in camera space so the ledge keeps its silhouette as the camera
// pitches. Its much nearer depth gives it the greatest parallax.
export const shoreAnchor = /* glsl */ `
  uniform vec2 uEye;
  vec4 onShore(vec3 vertex) {
    float aspect = uResolution.x/uResolution.y;
    float phone = 1.-smoothstep(.57,1.24,aspect);
    float entry = smoothstep(.0,.177,uProgress);
    vec2 foot = vec2((-.099-.074*phone-.15*entry)*aspect, -.279-.012*phone-.462*entry);
    foot -= uEye*.145;
    vec3 pos = vec3(foot,0.) + (1.+.68*entry)*vertex;
    pos.z -= uDistance;
    return projectionMatrix*vec4(pos*.68,1.);
  }
`;

const shoreFrame = /* glsl */ `
  uniform vec2 uResolution;
  uniform float uTime, uDistance, uProgress;
  ${shoreAnchor}
  #define aspect (uResolution.x/uResolution.y)
  #define phone (1.-smoothstep(.57,1.24,aspect))
`;

export const rockVertex = /* glsl */ `
  ${shoreFrame}
  uniform sampler2D uWeather;
  varying vec3 vRock;
  void main() {
    float x = (.27-uv.x)*(.66+.16*aspect) - 1.89*pow(uv.x,3.);
    float z = -.276 + 1.18*uv.y;
    vec2 p = vec2(x-.16*z,z);
    vec3 a = texture2D(uWeather,.65*p+vec2(.76,.5)).rgb;
    vec3 b = texture2D(uWeather,2.01*p+.27+.094*a.gr).rgb;
    vec3 c = texture2D(uWeather,6.2*p+.83).rgb;
    float shelf = .047*(a.r-.5)+.037*(b.b-.5)+.018*(c.r-.5);
    float slope = (.038+.049*phone)*x - .41*max(0.,-z) - .167*max(0.,z);
    slope += .07*min(0.,x+.12)+.056*sin(13.*x+z*3.)*smoothstep(.23,.75,-x);
    float edge = x - .038 + 1.28*z*z - .099*z + .066*(a.b-.5) + .064*(b.r-.5);
    float fall = pow(max(edge,0.),.86)*1.33;
    float footing = smoothstep(.018,.074,length(p));
    float y = (shelf + slope - fall) * footing;
    vRock = vec3(x-.045*fall,y,z);
    gl_Position = onShore(vRock);
  }
`;

export const rockFragment = /* glsl */ `
  ${atmosphere}
  varying vec3 vRock;
  void main() {
    vec2 p = vRock.xz+.62*vec2(vRock.y,-vRock.y);
    float stone = texture2D(uWeather,2.4*p).b;
    float wet = texture2D(uWeather,8.06*p+.08*stone).r;
    float fissure = texture2D(uWeather,15.6*p).b;
    vec3 point = vRock;
    point.y += (wet-.5)*.0086 + (fissure-.5)*.0042;
    vec3 n = normalize(cross(dFdx(point),dFdy(point)));
    float rock = dot(n,normalize(vec3(.49,.73,-.49)));
    float sky = .6*max(0.,rock)+.4*max(0.,n.y);
    float glint = pow(max(0.,dot(n,normalize(vec3(.465,.805,.381)))),13.)*wet;
    float shade = smoothstep(-.125,.023, vRock.y+.025*stone-.02*vRock.z);
    float occlusion = 1.-.84*gaussian(37.*vRock.x)*gaussian(21.*vRock.z);
    float value = (.044+.105*wet+.06*stone)*sky+.45*glint;
    value *= shade*occlusion*(.34+.74*fissure);
    vec3 rockColor = vec3(.012,.023,.028) + vec3(.74,.88,1.)*value;
    rockColor += uDay * (vec3(.074,.091,.093)*(.36+.64*stone)+value*.73);
    gl_FragColor = vec4(rockColor + grain()*.034,1.);
  }
`;

export const travellerVertex = /* glsl */ `
  ${shoreFrame}
  attribute vec2 fabric;
  uniform vec3 uLanding;
  uniform bool uMirror;
  varying vec3 vN;
  varying vec3 vCoat;
  varying float vDye;
  void main() {
    vec3 p = position;
    float wind = sin(3.1*uTime + p.x*6.+p.z*6.)+.4*sin(6.86*uTime+15.*p.x);
    p.xy += fabric.y*vec2(.039,.026)*wind;
    float turn = (uProgress>.8?.22:.465)+uEye.x*.73;
    p.xz = mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*p.xz;
    gl_Position = onShore(p*(.059-.007*phone));
    if(uMirror) {
      gl_Position = vec4(p.x*1.97, 2.*p.y-1.-.18*p.z,-p.z,1.);
    } else if(uProgress>.8) {
      vec2 foot = (uLanding.xy-.5)*vec2(aspect,1.);
      gl_Position = projectionMatrix*vec4((vec3(foot,-uDistance)+p*uLanding.z)*.67,1.);
    }
    vN = normal;
    vCoat = position;
    vDye = fabric.x;
  }
`;

export const travellerFragment = /* glsl */ `
  ${atmosphere}
  varying vec3 vN;
  varying vec3 vCoat;
  varying float vDye;
  uniform bool uMirror;
  void main() {
    vec3 n = normalize(vN);
    float diffuse = .334+.66*max(.0,dot(n, vec3(.86,.38,.13)));
    float rim = 1.-smoothstep(.09,.50,abs(n.z-.14));
    float weave = texture2D(uWeather,vCoat.xy*vec2(3.,1.5)).b;
    vec3 cloth = mix(vec3(.027,.043,.057),vec3(.981,.281,.051),vDye);
    float fold = .87+.39*(weave-.5)+.26*gaussian(18.*(vCoat.y-.74));
    cloth *= (diffuse+.146*uDay)*fold;
    cloth += vec3(1.,.763,.424)*rim*(.072+.28*vDye)*(.43+.57*max(0.,n.x));
    cloth += vec3(.031,.039,.052)*smoothstep(.84,.94,vCoat.y);
    float show = uMirror || uProgress<.8 ? 1. : smoothstep(.874,.93,uProgress);
    gl_FragColor = vec4(cloth + grain()*.058,show);
  }
`;
