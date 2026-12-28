import { atmosphere } from "./atmosphere";

// A low shelf of cooled lava, seen close enough for the rounded moss and
// fractured stone to break the silhouette independently of the far hills.
export const rockVertex = /* glsl */ `
  uniform vec2 uResolution, uEye;
  uniform float uDistance, uProgress, uMossMix;
  uniform sampler2D uWeather, uMoss;
  varying vec3 vRock;
  varying vec2 vPatch;

  void main() {
    float aspect = uResolution.x/uResolution.y;
    float phone = 1.-smoothstep(.57,1.24,aspect);
    float entry = smoothstep(.0,.177,uProgress);
    float x = (.08-uv.x)*(.31+.69*aspect);
    float z = -.19+.86*uv.y;
    vec2 p = vec2(x-.16*z,z);
    vec3 a = texture2D(uWeather, .65*p+vec2(.76,.5)).rgb;
    vec3 b = texture2D(uWeather, 2.01*p+.27+.094*a.gr).rgb;
    vec3 c = texture2D(uWeather, 6.2*p+.83).rgb;
    vPatch = p*vec2(1.06,1.48)+.36+.072*a.rb;
    // Displace only at cushion scale. Finer fibres belong in the surface.
    vec3 lichen = textureLod(uMoss,vPatch,4.).rgb;
    float pile = smoothstep(.034,.32,lichen.g-lichen.b);
    float shelf = .081*(a.r-.5)+.026*(b.b-.5)+.011*(c.r-.5);
    shelf += uMossMix*(.022*pile+.012*lichen.r);
    float slope = -.105*x - .42*abs(z) + .024*sin(x*11.+z*2.);
    float edge = x+.11 + 1.19*z*z + .16*(a.b-.5) + .06*(b.r-.5);
    float y = slope+shelf-.88*pow(max(edge,0.),.89);
    vRock = vec3(x,y,z);

    vec3 foot = vec3((-.083-.08*phone-.16*entry)*aspect,-.448-.41*entry,-uDistance);
    foot.xy -= uEye*.26;
    gl_Position = projectionMatrix*vec4((foot+(1.+.47*entry)*vRock)*.68,1.);
  }
`;

export const rockFragment = /* glsl */ `
  ${atmosphere}
  uniform sampler2D uMoss;
  uniform float uMossMix;
  varying vec3 vRock;
  varying vec2 vPatch;
  void main() {
    vec2 p = vRock.xz+.48*vec2(vRock.y,-vRock.y);
    vec3 material = texture2D(uMoss,vPatch+vec2(.09,-1.35)*vRock.y).rgb*uMossMix;
    float cushion = smoothstep(.034,.28,material.g-material.b);
    float stone = texture2D(uWeather,2.4*p).b;
    float wet = texture2D(uWeather,8.06*p+.08*stone).r;
    float fissure = texture2D(uWeather,15.6*p).b;
    vec3 point = vRock;
    point.y += (wet-.5)*.006 + (fissure-.5)*.004 + .006*material.g;
    vec3 n = normalize(cross(dFdx(point),dFdy(point)));
    float rock = dot(n,normalize(vec3(.49,.83,-.49)));
    float sky = .6*max(0.,rock)+.4*max(0.,n.y);
    float glint = pow(max(0.,dot(n,normalize(vec3(.465,.805,.381)))),13.)*wet;
    float shade = smoothstep(-.185,.042, vRock.y+.025*stone-.02*vRock.z);
    float value = (.044+.105*wet+.06*stone)*sky+.52*glint*(1.-cushion);
    value *= shade*(.34+.74*fissure);
    vec3 rockColor = vec3(.013,.024,.031) + vec3(.74,.88,1.)*value;
    vec3 growth = mix(vec3(.42,.45,.43),vec3(.79,.72,.68),uDay)*material;
    rockColor += growth*(.3+.65*sky+.24*uDay)*(.25+.74*shade)*(.51+.55*cushion);
    gl_FragColor = vec4(rockColor + grain()*.034,1.);
  }
`;
