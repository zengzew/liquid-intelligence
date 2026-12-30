import { horizonLight } from "./horizon";
import { passage } from "./passage";

// Light in display space. Refraction and the horizon sample the same sky.
export const atmosphere = /* glsl */ `
  uniform vec2 uResolution, uEye;
  uniform sampler2D uWeather, uSky;
  uniform float uProgress, uDay, uTime, uReading, uHeight;
  ${passage}
  float gaussian(float a) { return exp(-a * a); }

  float portrait() { return 1. - smoothstep(.66, 1.35, uResolution.x / uResolution.y); }
  float ocean() { return smoothstep(.712, .898, uProgress); }
  float nightfall() {
    float ember = gaussian((uProgress - .68) * (uProgress<.68 ? 8.5 : 6.7));
    return mix(ember,.215,ocean()*smoothstep(.79,.94,uProgress));
  }
  // One disc for the sky and the water. The camera clears the low cloud,
  // passes the summit, then holds the moon half behind the horizon.
  // xy are screen coordinates, z is a radius in units of frame height.
  vec3 moonFrame() {
    float p = uProgress, aspect = uResolution.x/uResolution.y;
    float stacked = 1.-smoothstep(1.09,1.11,aspect);
    float rise = smoothstep(.105,.439,p);
    float descent = smoothstep(.469,.746,p);
    float coast = smoothstep(.716,.944,p);
    float compact = 1.-smoothstep(555.,849.,uHeight);
    float ceiling = .675-.091*uReading-compact*(.055+.038*uReading);
    float peak = mix(min(.593,.335*aspect),min(.338,.584*aspect),stacked);
    float radius = peak*(.52+.48*rise);
    vec2 centre = vec2(mix(.748,.57,stacked),mix(.525,ceiling-peak,stacked));
    centre -= (1.-rise)*vec2(.231,.343-.131*stacked);
    float low = .287-.051*portrait();
    float arc = mix(low,.457,coast);
    centre = mix(centre,vec2(tideAxis(aspect),arc),descent);
    float reach = mix(.268,.354-.049*stacked,coast);
    radius = mix(radius,min(reach,aspect*mix(.399,.469,coast)),descent);
    return vec3(centre-.049*uEye,radius);
  }

  vec3 air(vec2 uv, vec2 lightPosition) {
    vec2 d = (uv - lightPosition) * vec2(2.63, 2.88 + 4.8*ocean());
    float light = exp(-dot(d,d));
    float silver = gaussian((uv.y - mix(.31,.51,ocean())) * 6.7) * gaussian(2.12*(uv.x-.59));
    float ember = nightfall();
    vec3 dark = mix(vec3(.036,.063,.083), vec3(.142,.212,.246), .5*uv.x+.24*uv.y);
    vec3 haze = mix(vec3(.71,.793,.805), vec3(.989,.718,.473), ember);
    dark = mix(dark, haze, .926*light);
    dark += vec3(.18,.157,.141) * silver;
    vec3 pale = mix(vec3(.96,.934,.874), vec3(.535,.641,.684), .83*uv.x+.16*uv.y);
    pale = mix(pale, vec3(1.04,1.,.909) - ember*vec3(.0,.072,.155), light);
    pale += vec3(.056,.063,.054) * silver;
    return mix(dark,pale,uDay);
  }

  float grain() {
    vec3 d = fract(gl_FragCoord.xyx * vec3(.1031, .103, .0973));
    d += dot(d, d.yxz + 33.33);
    return fract((d.x + d.y) * d.z) - .5;
  }
`;

export const skyVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, .99, 1.);
  }
`;

export const skyDisplay = /* glsl */ `
  ${atmosphere}
  varying vec2 vUv;
  void main() {
    gl_FragColor = vec4(texture2D(uSky,vUv).rgb + grain()*.047, 1.);
  }
`;

export const skyFragment = /* glsl */ `
  ${atmosphere}
  varying vec2 vUv;

  // The wind shears the high clouds faster than the low banks of fog.
  vec3 cloudField(vec2 uv) {
    float p = uProgress;
    vec2 q = (uv-.5)*vec2(uResolution.x/uResolution.y, 1.);
    q.y += .4*p;
    vec2 wind = vec2(.005,-.0007)*uTime;
    vec2 a = q * vec2(.33,.47) + .031*uEye + wind*.34;
    vec2 bend = texture2D(uWeather, a + .52).rg - .5;
    vec3 front = texture2D(uWeather,a + .155*bend + vec2(.35,.67)).rgb;
    vec2 b = q * vec2(.65,1.35) + vec2(.87,.72) + wind + .064*uEye;
    b += .096*bend + .138*(front.rg-.5);
    vec3 vapor = texture2D(uWeather, b).rgb;
    vec2 c = b * 3.9 + .29*(vapor.rg-.5) + wind;
    float drift = texture2D(uWeather,c).r;
    float high = (front.r-.5) + .36*(vapor.r-.5) + .13*(drift-.5);
    float low = texture2D(uWeather,q * vec2(.27,1.45) + .35*wind+.1*bend+vec2(.7,.4)).r;
    return vec3(high,low-.5,drift-.5);
  }

  // The camera moves the stars. The wind changes their visibility.
  float starlight(vec2 uv, float vapor) {
    vec2 view = (uv-.5+.024*uEye)*vec2(uResolution.x/uResolution.y,1.);
    vec2 cell = (view-vec2(.018,.121)*uProgress)*39.;
    vec3 seed = fract(floor(cell).xyx*vec3(.1423,.1567,.1131));
    seed += dot(seed,seed.zyx+31.32);
    vec3 star = fract((seed.yxz+seed.zzy)*seed.zxy);
    vec2 ray = fract(cell)-.062-.876*star.xy;
    float size = .019+.022*pow(star.z,15.);
    float dust = exp(-dot(ray,ray)/(size*size));
    float clear = 1.-smoothstep(-.13,.12,vapor);
    return dust*(.35+.69*clear)*smoothstep(.501,1.,star.z);
  }

  ${horizonLight}

  // Vertical cuts through the fog carry the sense of falling even in
  // distant parts of the frame. Wind draws their lower ends off-axis.
  float rainVeil(vec2 uv, float cloud) {
    float h = uv.y + .32*uProgress;
    float x = (uv.x-.52)*(uResolution.x/uResolution.y)+.02*uEye.x;
    float wind = .014*sin(h*6. + uTime*.23 + 5.*x);
    float f = (x + wind*(1.-h) + .011*h)*14.5+.52;
    float cell = floor(f);
    float j = fract((cell*.1047+.79)*fract(cell*.664+.46)*37.61);
    float length = .16+.59*j;
    float gap = fract(f)-.12-.76*fract(j*8.8);
    float edge = max(.011,fwidth(f)*.56);
    float body = gaussian(gap/edge);
    float thin = gaussian((gap+.036)/edge);
    float weight = smoothstep(.0,.1,h-length)*(.15+.85*fract(j*15.));
    float veil = texture2D(uWeather,vec2(x*1.53,h*.034+.022*uTime)).r;
    return (body+.36*thin)*weight*(.28+.82*veil)*smoothstep(-.27,.12,-cloud);
  }

  void main() {
    vec2 uv = vUv;
    float aspect = uResolution.x / uResolution.y;
    float small = portrait(), dusk = nightfall();
    vec3 disc = moonFrame();
    vec2 opening = vec2(.61,.343-.091*small)-.046*uEye;
    vec2 lightPosition = mix(opening,disc.xy,smoothstep(.076,.338,uProgress));
    vec2 d = (uv - lightPosition) * vec2(aspect, 1.);
    vec3 clouds = cloudField(uv);
    float vapor = clouds.x + .43*clouds.y;
    vec3 sky = air(uv+.058*clouds.xy,lightPosition);
    float height = uv.y - lightPosition.y;
    float ceiling = smoothstep(-.17,.37,height+.5*vapor);
    float glow = exp(-dot(d,d)*14.);
    vec3 storm = mix(vec3(.01,.022,.034),vec3(.202,.292,.335),uDay);
    vec3 mist = mix(vec3(.85,.886,.87),vec3(1.,.97,.894),uDay);
    float rain = smoothstep(.016,.36,vapor+.026) * (.72+.28*ceiling);
    sky = mix(sky,storm,rain*(.74-.22*glow));
    sky = mix(sky,mist,(.395+.125*glow)*smoothstep(.07,.5,-vapor)*(.34+.66*ceiling));
    sky += (.115-.039*uDay) * (clouds.y+.5*clouds.z);
    float gap = gaussian((height+.031*clouds.y)*10.) * exp(-d.x*d.x*7.);
    sky += gap*mix(vec3(.132,.113,.086),vec3(.226,.076,.025),dusk);
    sky += dusk*(.09+glow)*vec3(.178,.073,.015);

    float summit = gaussian((uProgress-.436)*6.8);
    vec3 blue = mix(vec3(.081,.105,.215),vec3(.331,.475,.555),uDay);
    sky = mix(sky,blue,summit*(.526+.14*ceiling));
    sky = mix(sky,blue,.22*ocean()*ceiling);
    if (uProgress>.153 && uProgress<.695 && uDay<1.) {
      float clear = smoothstep(.153,.362,uProgress)*(1.-smoothstep(.483,.695,uProgress));
      float stars = starlight(uv,vapor)*smoothstep(.409,.813,uv.y);
      sky += stars*clear*(1.-uDay)*vec3(.86,.912,1.);
    }
    vec3 mistLight = sky;
    if (uProgress>.105) sky = moonlight(sky,uv,clouds,disc);
    float fall = rainVeil(uv,clouds.x);
    sky = mix(sky,storm,fall*(.46-.2*uDay)*(1.-smoothstep(.24,.47,uProgress))*smoothstep(.24,.56,uv.x));
    if (uProgress>.108 && uProgress<.724) sky = iceField(sky,uv,clouds);
    if (uProgress<.331) sky = volcanicPlain(sky,uv,clouds);
    if (uProgress>.47 && uProgress<.891) sky = braidedDelta(sky,uv,clouds,mistLight);
    if (uProgress>.742) sky = cape(sky,uv,clouds,disc);

    float shadow = gaussian((uv.x-.175)*3.15) * gaussian((uv.y-.58-.17*small)*3.7);
    shadow = max(shadow,small*gaussian((uv.y-.81)*4.4));
    float cut = mix(.714-.109*uReading,.552-.125*uReading,1.-smoothstep(525.,849.,uHeight));
    float mask = smoothstep(cut-.07,cut+.054,uv.y);
    shadow *= mix(1.,mix(.48+.52*mask,mask,small),summit);
    // The large portrait moon can reach into the text falloff.
    shadow *= mix(1.,smoothstep(-.04,.125,length(d)-disc.z),ocean());
    sky = mix(sky, mix(vec3(.025,.052,.069), vec3(.936,.927,.88), uDay),
              shadow * (.84-.39*gaussian((uProgress-.231)*10.)));
    float lens = smoothstep(.365,.83,length((uv-.5)*vec2(1.,.91)));
    sky *= 1.-(.76-.56*uDay)*lens;
    gl_FragColor = vec4(sky,1.);
  }
`;
