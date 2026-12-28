import { horizonLight } from "./horizon";
import { passage } from "./passage";

// Light in display space. Refraction and the horizon sample the same sky.
export const atmosphere = /* glsl */ `
  uniform vec2 uResolution, uEye;
  uniform sampler2D uWeather, uSky;
  uniform float uProgress, uDay, uTime;
  ${passage}
  float gaussian(float a) { return exp(-a * a); }

  float portrait() { return 1. - smoothstep(.66, 1.35, uResolution.x / uResolution.y); }
  float nightfall() { return gaussian((uProgress - .68) * (uProgress<.68 ? 8.5 : 6.7)); }
  float ocean() { return smoothstep(.712, .898, uProgress); }
  vec2 lightPosition() {
    float turn = gaussian((uProgress-.239)*9.6);
    float voice = gaussian((uProgress-.46)*9.);
    vec2 lamp = vec2(.571 + .128*turn + .055*voice + .11*nightfall(),
                     .35 + .36*turn + .236*voice - .09*portrait());
    return mix(lamp, vec2(.659,.508), ocean()) - .046*uEye;
  }

  vec3 air(vec2 uv) {
    vec2 d = (uv - lightPosition()) * vec2(2.63, 2.88 + 4.8*ocean());
    float light = exp(-dot(d,d));
    float silver = gaussian((uv.y - mix(.31,.51,ocean())) * 6.7) * gaussian(2.12*(uv.x-.59));
    float ember = nightfall();
    vec3 dark = mix(vec3(.036,.063,.083), vec3(.142,.212,.246), .5*uv.x+.24*uv.y);
    vec3 haze = mix(vec3(.71,.793,.805), vec3(.954,.607,.367), ember);
    dark = mix(dark, haze, .926*light);
    dark += vec3(.18,.157,.141) * silver;
    vec3 pale = mix(vec3(.96,.934,.874), vec3(.535,.641,.684), .83*uv.x+.16*uv.y);
    pale = mix(pale, vec3(1.04,1.,.909) - ember*vec3(.0,.13,.235), light);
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
  uniform float uReading, uHeight;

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
    float small = portrait(), dusk = nightfall(), horizon = ocean();
    vec2 d = (uv - lightPosition()) * vec2(aspect, 1.);
    vec3 clouds = cloudField(uv);
    float vapor = clouds.x + .43*clouds.y;
    vec3 sky = air(uv+.058*clouds.xy);
    float height = uv.y - lightPosition().y;
    float ceiling = smoothstep(-.17,.37,height+.5*vapor);
    float sun = exp(-dot(d,d)*14.);
    vec3 storm = mix(vec3(.01,.022,.034),vec3(.202,.292,.335),uDay);
    vec3 mist = mix(vec3(.85,.886,.87),vec3(1.,.97,.894),uDay);
    float rain = smoothstep(.016,.36,vapor+.026) * (.72+.28*ceiling);
    sky = mix(sky,storm,rain*(.74-.22*sun));
    sky = mix(sky,mist,(.395+.125*sun)*smoothstep(.07,.5,-vapor)*(.34+.66*ceiling));
    sky += (.115-.039*uDay) * (clouds.y+.5*clouds.z);
    float gap = gaussian((height+.031*clouds.y)*10.) * exp(-d.x*d.x*7.);
    sky += gap*mix(vec3(.132,.113,.086),vec3(.226,.076,.025),dusk);
    sky += dusk*(.09+sun)*vec3(.231,.074,.006);

    if (uProgress>.157 && uProgress<.62) sky = moonlight(sky,uv,clouds);
    if (uProgress>.52) sky = settingSun(sky,uv,clouds);
    float fall = rainVeil(uv,clouds.x);
    sky = mix(sky,storm,fall*(.46-.2*uDay)*(1.-smoothstep(.24,.47,uProgress))*smoothstep(.24,.56,uv.x));
    if (uProgress>.108 && uProgress<.724) sky = iceField(sky,uv,clouds);
    if (uProgress<.331) sky = volcanicPlain(sky,uv,clouds);
    if (uProgress>.47 && uProgress<.891) sky = braidedDelta(sky,uv,clouds);
    if (uProgress>.742) sky = cape(sky,uv,clouds);

    float shadow = gaussian((uv.x-.175)*3.15) * gaussian((uv.y-.58-.17*small)*3.7);
    shadow = max(shadow,small*gaussian((uv.y-.81)*4.4));
    sky = mix(sky, mix(vec3(.025,.052,.069), vec3(.936,.927,.88), uDay),
              shadow * (.84-.39*gaussian((uProgress-.231)*10.)));
    float lens = smoothstep(.365,.83,length((uv-.5)*vec2(1.,.91)));
    sky *= 1.-(.76-.56*uDay)*lens;
    gl_FragColor = vec4(sky,1.);
  }
`;
