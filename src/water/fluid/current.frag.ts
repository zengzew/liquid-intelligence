import { atmosphere } from "./atmosphere";

const fluidFragment = /* glsl */ `
  ${atmosphere}
  uniform float uTime, uDistance;
  varying vec3 vPoint;
  varying vec3 vNormal;
  varying vec4 vChannel;

  // Wide light sources model the volume. Narrow ones slide across the folds.
  vec3 studio(vec3 r, vec3 pos) {
    vec3 pearl = mix(vec3(.81, .955, 1.), vec3(1., .977, .902), uDay);
    vec3 glow = mix(vec3(.13, .47, .54), vec3(.61, .83, .84), uDay);
    vec3 gold = mix(vec3(.99, .764, .48), vec3(1., .77, .49), uDay);
    vec3 dim = mix(vec3(.008, .043, .082), vec3(.06, .229, .288), uDay);
    float key = .68*r.x + .72*r.y + .19*pos.x - .35*pos.y;
    float edge = -.88*r.x + .47*r.y + .28*pos.y;
    float warm = .3*r.z + .83*r.y - .43*r.x;
    vec3 light = dim + glow*.5*gaussian((r.x+.7)*2.6);
    light += glow*.46*gaussian((key+.38)*4.);
    light += pearl*(.59*gaussian((key+.35)*10.) + .37*gaussian((key+.21)*46.))
           * (.2 + .8*smoothstep(-.58,.38,r.z));
    light += pearl*(.26*gaussian((edge-.46)*5.) + .89*gaussian((edge-.47)*42.))
           * smoothstep(-.26,.48,r.y);
    light += gold*(.43*gaussian(6.*(warm+.48)) + .68*gaussian(48.*(warm+.42)))
           * gaussian(1.7*(r.x-.68));
    light += pearl*(.62*gaussian(3.9*(r.y-.87)) + .32*gaussian(42.*(r.y-.79)))
           * gaussian(1.6*r.x+.42);
    return light;
  }

  vec3 currentLight(vec2 uv, vec3 view, vec3 normal, vec3 reflected) {
    float angle = vChannel.x, t = vChannel.y, u = cos(angle), wave = vChannel.z;
    float facing = clamp(dot(normal,view), 0., 1.);
    float fresnel = pow(1.-facing, 3.3);
    vec3 through = refract(-view,normal,.75);
    vec3 field = studio(reflected, vPoint);
    vec3 bounce = studio(normalize(through + vec3(.38*sin(.84*wave+4.8*u),
                         .3*sin(5.2*u-1.1*wave), .56)), vPoint);
    vec3 bg = air(uv+.14*through.xy);
    vec3 deep = mix(vec3(.013,.128,.169), vec3(.013,.283,.342), uDay);
    vec3 marine = mix(vec3(.066,.507,.507), vec3(.195,.53,.514), uDay);
    vec3 ice = mix(vec3(.77,.927,1.), vec3(1.,.987,.927), uDay);
    float vein = .5 + .5*sin(6.*u + 1.1*wave + 2.4*through.y + .62*sin(3.*u-1.12*wave));
    vec3 body = mix(deep, marine, .11+.46*vein+.2*sin(5.*through.x+.83*wave));

    // Absorption depends on the thickness of this section. Draw the internal
    // filaments in moving material coordinates, so they follow the bends.
    float thickness = abs(sin(angle));
    float ink = .5+.5*cos(.92*wave-1.35*u+.98*cos(4.3*u+1.1*wave));
    float streak = u+.16*sin(.93*wave+.69*u)+.046*sin(1.6*wave+1.9*u)-.12*through.x;
    float filament = gaussian((streak+.635)*36.) + .69*gaussian((streak-.37)*62.)
                   + .34*gaussian((streak-.41)*86.);
    float lace = sin(23.*streak + 2.*sin(8.*streak+.44*wave))*.5+.5;
    vec3 base = mix(bg, body, (.205+.326*thickness+.144*lace+.176*ink)*mix(1.,.835,uDay));
    base += ice*(.031+.116*filament)*thickness;
    base = mix(base, bounce, .12+.23*vein);
    vec3 result = mix(base, field, .092+.80*fresnel+.18*abs(reflected.x)+.07*vein);
    result += field*field*(.126+.136*ink);
    vec3 core = mix(vec3(.027,.424,.495), vec3(.065,.375,.416), uDay);
    float paths = streak+.12*cos(3.6*u+1.4*wave)+.06*sin(.8*wave);
    float stream = gaussian((paths+.43)*7.6) + .72*gaussian((paths-.64)*14.);
    float lines = gaussian((paths+.298)*52.) + .67*gaussian((paths+.525)*39.)
                + .53*gaussian((paths-.722)*78.);
    float dash = .5+.5*cos(1.2*wave+angle);
    result = mix(result, core, stream*(.35+.13*dash));
    // Slide a fine band of light through the thicker body of each bend.
    float caustic = .45*sin(wave*1.33 + u*4.) + .15*cos(wave*2.37 - streak*5.);
    float filamentPath = u + caustic + .07*sin(wave*1.78 + 3.*streak);
    float flash = gaussian((filamentPath-.22)*21.) + .53*gaussian((filamentPath+.56)*34.);
    result += ice*(.21*lines*dash + flash*.16*thickness*(.28+ink));
    result += marine*flash*.12;
    float rim = 1.-smoothstep(.0,.22,thickness);
    result = mix(result,deep,rim*.63);
    result += ice*(.29*gaussian((thickness-.14)*9.)+.09*fresnel)*(.5+.5*vein);
    result += ice*gaussian((t-.45)*3.)*.06*gaussian((u+.64*sin(.8*wave))*28.);
    result += ice*(.102+.146*ink)*filament;
    result = mix(result,bg,uDay*(.032+.116*ink));
    float sparkle = pow(max(dot(reflected,normalize(vec3(-.64,.55,.48))),0.),76.);
    result += ice*sparkle*.49;
    float quiet = 1.-smoothstep(.08,.34,thickness);
    result = mix(result,core*.66+ice*.17,quiet*.42);
    return mix(result,vec3(dot(result,vec3(.27,.58,.15))),.075+.122*uDay);
  }

  // Reflect the grazing light across broad swells and smaller travelling
  // crests. In the distance, the bright path contracts towards the sky.
  vec3 seaLight(vec2 uv, vec3 normal, vec3 reflected) {
    float aspect = uResolution.x / uResolution.y;
    float edge = max(0., .515-uv.y);
    float nearField = smoothstep(.018,.54,edge);
    float phase = 2.1*vChannel.z + 9.7*vChannel.y - .23*uTime;
    float x = (uv.x-.64) * clamp(aspect,.75,1.6);
    float fold = normal.z*sign(normal.y) + .16*normal.x;
    float warp = sin(.86*phase-4.1*x) + .55*sin(1.78*phase+4.8*x);
    float swell = fold * mix(12., 2.6, sqrt(nearField));
    swell += .08*sin(1.72*phase + 6.5*x + .7*warp);
    swell += .043*sin(3.38*phase - 9.5*x + 1.7*warp);
    float crest = gaussian((swell+.08)*6.5);
    float glint = gaussian((swell+.125)*34.);
    float ripple = gaussian((swell-.225)*20.);
    float softness = gaussian((swell-.125)*3.45);
    float streak = x - .45*normal.x - .022*warp;
    float path = gaussian(streak * mix(10.,4.6,nearField));
    vec3 ink = mix(vec3(.006,.055,.085),vec3(.08,.265,.30),uDay);
    vec3 jade = mix(vec3(.09,.31,.395),vec3(.41,.64,.648),uDay);
    vec3 silver = mix(vec3(.50,.692,.8),vec3(.982,.926,.829),uDay);
    vec3 pearl = mix(vec3(.76,.916,1.),vec3(1.,.886,.718),uDay);
    vec3 water = mix(ink,jade,.12+.64*smoothstep(-.22,.31,swell));
    water = mix(water,silver,.46*crest + .22*ripple + .22*softness);
    water *= 1.-.49*nearField;
    water += pearl*path*(.075+.32*crest+.18*softness+.42*glint);
    water += silver*glint*(.135+.16*path);
    water += .045*studio(reflected,vPoint);
    float mist = exp(-edge*19.);
    return mix(water, air(uv)+.19*path*pearl, .75*mist);
  }

  void main() {
    vec2 uv = gl_FragCoord.xy / uResolution;
    vec3 view = normalize(vec3(0., 0., uDistance) - vPoint);
    vec3 n = normalize(vNormal);
    if (dot(n, view) < 0.) n = -n;
    vec3 reflected = reflect(-view, n);
    float sea = smoothstep(.31, .93, vChannel.w);
    vec3 result = vec3(0.);
    if (sea < 1.) result = currentLight(uv, view, n, reflected);
    if (sea > 0.) result = mix(result, seaLight(uv, n, reflected), sea);
    result = mix(result, 1.-exp(-max(vec3(.0),result)*1.48), .33);
    gl_FragColor = vec4(result + grain()*.016, 1.);
  }
`;

export default fluidFragment;
