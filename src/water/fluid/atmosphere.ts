// Light in display space. Refraction and the horizon sample the same sky.
export const atmosphere = /* glsl */ `
  uniform vec2 uResolution, uEye;
  uniform sampler2D uWeather, uSky;
  uniform float uProgress, uDay, uTime;
  float gaussian(float a) { return exp(-a * a); }

  float portrait() { return 1. - smoothstep(.66, 1.35, uResolution.x / uResolution.y); }
  float nightfall() { return gaussian((uProgress - .68) * 8.5); }
  float ocean() { return smoothstep(.74, .93, uProgress); }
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

  // The same light is occluded on the long bend, reappears in the split
  // and settles on the horizon. Its position is reflected into the water.
  vec3 eclipse(vec3 sky, vec2 uv, vec3 cloud) {
    float p = uProgress, small = portrait();
    float transit = smoothstep(.24,.435,p);
    float breakOut = smoothstep(.46,.69,p);
    float show = smoothstep(.268,.38,p);
    float cover = smoothstep(.245,.365,p)*(1.-smoothstep(.53,.639,p));
    // On vertical displays the text is above the disc. The open story
    // needs more room on a small phone, without moving its button.
    float aspect = uResolution.x/uResolution.y;
    float stacked = 1.-smoothstep(.99,1.1,aspect);
    float compact = 1.-smoothstep(555.,863.,uHeight);
    float room = .114 + .033*uReading + compact*(.064+.073*uReading);
    float height = mix(.335,.626-room*stacked,transit);
    float x = mix(.328,mix(.607,.468,stacked),transit);
    vec2 centre = mix(vec2(x,height),vec2(.67-.051*small,.4-.106*small),breakOut);
    centre = mix(centre,vec2(.659,.509),ocean())-.077*uEye;
    vec2 d = (uv-centre)*vec2(uResolution.x/uResolution.y,1.);
    float radius = mix(.096,min(.21,aspect*.144)+stacked*(.095-.081*aspect),transit);
    radius = mix(radius,.032-.011*small,breakOut) - (.014-.008*small)*ocean();
    float r = length(d)-radius;
    float lit = .57+.42*dot(normalize(d+1.e-6),vec2(-.64,.77));
    float halo = exp(-abs(r)*24.)*lit;
    float edge = exp(-abs(r)*345.)*lit;
    float v = .78*cloud.x+.22*cloud.y;
    float visibility = show*(1.-.89*smoothstep(.018,.334,v - .37*d.y));
    vec3 disc = mix(vec3(.959,.974,.959),vec3(1.29,1.23,.988),breakOut);
    vec3 ash = mix(vec3(.038,.062,.079), vec3(.139,.195,.222),uDay);
    ash += .085*cloud.x + .106*cloud.y;
    float core = 1.-smoothstep(-.001,.001,r);
    vec3 light = mix(disc,ash,cover);
    sky = mix(sky,light,visibility*core*(.9+.1*lit));
    sky += visibility*disc*(.27*halo + .94*edge*cover + .04*exp(-abs(r)*8.));
    return sky;
  }


  // Jagged, receding edges of the same coast seen again at sea level.
  float shore(vec2 uv, float layer) {
    float x = (uv.x-.43)*mix(1.,.56,portrait()) + .43 + layer*.21 + uEye.x*.05;
    float base = mix(.132-.69*uProgress,.478,ocean());
    float bank = .65*pow(abs(x-.54-.21*layer), 1.82) + .013;
    float rock = 0.;
    vec2 a = vec2(x,.32+layer*.35);
    rock += texture2D(uWeather,a*vec2(.45,.7)).r;
    rock += .31*texture2D(uWeather,a*vec2(2.4,.6)).b;
    rock += .096*texture2D(uWeather,a*vec2(8.,.4)).r;
    float height = (.115+bank)*(rock-.55) + .57*bank;
    height *= mix(1.,.49,ocean())*(1.14-.6*layer)*(1.-.15*portrait());
    height += .017*sin((uv.x-.39)*11.) + .039*portrait();
    float r = uv.y - base - height + .05*layer;
    return (1.-smoothstep(-.001,.001,r))*exp(min(0.,r*11.));
  }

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

    sky = eclipse(sky,uv,clouds);
    float fall = rainVeil(uv,clouds.x);
    sky = mix(sky,storm,fall*(.46-.2*uDay)*(1.-smoothstep(.24,.47,uProgress))*smoothstep(.24,.56,uv.x));
    float distant = (1.-smoothstep(.09,.2,uProgress))+horizon;
    if(distant>0.) {
      float hills = shore(uv,0.)*.44 + shore(uv,1.)*.49;
      hills *= 1.-horizon*gaussian((uv.x-.659)*6.6);
      sky = mix(sky,storm,hills*distant*(.81+.39*clouds.x));
    }

    float shadow = gaussian((uv.x-.175)*3.15) * gaussian((uv.y-.58-.17*small)*3.7);
    shadow = max(shadow,small*gaussian((uv.y-.81)*4.4));
    sky = mix(sky, mix(vec3(.025,.052,.069), vec3(.936,.927,.88), uDay),
              shadow * (.84-.39*gaussian((uProgress-.231)*10.)));
    float lens = smoothstep(.365,.83,length((uv-.5)*vec2(1.,.91)));
    sky *= 1.-(.76-.56*uDay)*lens;
    gl_FragColor = vec4(sky,1.);
  }
`;
