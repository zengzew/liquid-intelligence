import { horizonLight } from "./horizon";

// Both the near rock and distant terrain are shaded in display space.
export const atmosphere = /* glsl */ `
  uniform vec2 uResolution, uEye;
  uniform sampler2D uWeather;
  uniform vec3 uDisc;
  uniform float uProgress, uDay, uTime, uReading, uHeight;
  float gaussian(float a) { return exp(-a * a); }

  float portrait() { return 1. - smoothstep(.66, 1.35, uResolution.x / uResolution.y); }
  float nightfall() {
    return smoothstep(.09,.4,uProgress)*(1.-smoothstep(.49,.78,uProgress));
  }

  vec3 air(vec2 uv, vec2 lightPosition) {
    vec2 d = (uv - lightPosition) * vec2(2.63, 2.88);
    float light = exp(-dot(d,d));
    float silver = gaussian((uv.y - .31) * 6.7) * gaussian(2.12*(uv.x-.59));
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

  void main() {
    vec2 uv = vUv;
    float aspect = uResolution.x / uResolution.y;
    float small = portrait(), dusk = nightfall();
    vec3 disc = vec3(uDisc.xy-.049*uEye,uDisc.z);
    vec2 opening = vec2(.61,.343-.091*small)-.046*uEye;
    vec2 lightPosition = mix(opening,disc.xy,smoothstep(.02,.27,uProgress));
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

    float summit = smoothstep(.50,.795,uProgress);
    vec3 blue = mix(vec3(.081,.105,.215),vec3(.331,.475,.555),uDay);
    sky = mix(sky,blue,summit*(.526+.14*ceiling));
    if (summit>0. && uDay<1.) {
      float stars = starlight(uv,vapor)*smoothstep(.409,.813,uv.y);
      sky += stars*summit*(1.-uDay)*vec3(.86,.912,1.);
    }

    // The far range rises behind the dunes while the nearer ridges pass
    // below the lens. Their silhouettes always overlap during the crossings.
    vec3 mistLight = sky;
    sky = moonlight(sky,uv,clouds,disc);
    if (uProgress>.46) sky = iceField(sky,uv,clouds);
    if (uProgress>.09 && uProgress<.85) sky = braidedDelta(sky,uv,clouds,mistLight);
    if (uProgress<.42) sky = volcanicPlain(sky,uv,clouds,mistLight);

    float shadow = gaussian((uv.x-.175)*3.15) * gaussian((uv.y-.58-.17*small)*3.7);
    shadow = max(shadow,small*gaussian((uv.y-.81)*4.4));
    float cut = mix(.714-.109*uReading,.552-.125*uReading,1.-smoothstep(525.,849.,uHeight));
    float mask = smoothstep(cut-.07,cut+.054,uv.y);
    shadow *= mix(1.,mix(.48+.52*mask,mask,small),summit);
    sky = mix(sky, mix(vec3(.025,.052,.069), vec3(.936,.927,.88), uDay), .84*shadow);
    float lens = smoothstep(.365,.83,length((uv-.5)*vec2(1.,.91)));
    sky *= 1.-(.76-.56*uDay)*lens;
    gl_FragColor = vec4(sky + grain()*.016,1.);
  }
`;
