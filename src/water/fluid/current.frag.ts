import { atmosphere } from "./atmosphere";
import { surfLight } from "./coast";

const fluidFragment = /* glsl */ `
  ${atmosphere}
  ${surfLight}
  uniform float uDistance, uBranch;
  uniform bool uSurface;
  varying vec3 vPoint;
  varying vec3 vNormal;
  varying vec4 vChannel;

  // The same silver highlights run down both branches. Thin parts of
  // each fold let the sky through, even with the moon directly behind.
  vec3 currentLight(vec2 uv, vec3 view, vec3 normal, out float cover) {
    float angle = vChannel.x, u = cos(angle), wave = vChannel.z;
    float thickness = abs(sin(angle));
    float flow = u + .208*sin(.93*wave+1.9*u)+.091*sin(1.43*wave+.87*u+.2)
               + .065*cos(.7*wave+5.1*u);
    vec2 field = vec2(flow, wave*.093);
    vec3 wash = texture2D(uWeather,field*vec2(.48,.64)+.2).rgb;
    vec2 q = field + .21*(wash.rg-.5);
    vec3 tendril = texture2D(uWeather,q*vec2(1.35,.71)+.14).rgb;
    vec2 curl = .061*(tendril.rg-.5)+.021*(wash.br-.5);
    vec3 filament = texture2D(uWeather,(q+curl)*vec2(3.1,.94)+.43).rgb;
    vec3 fine = texture2D(uWeather,(q+curl*1.18)*vec2(11.7,3.6)+.132).rgb;
    float density = .56*wash.r+.29*tendril.r+.21*filament.r+.13*(fine.r-.5);
    float distortion = dot(vec3(wash.r,tendril.r,filament.r)-.5,vec3(.46,.23,.09));
    vec3 n = normalize(normal + vec3(distortion, .26*distortion+.048*(fine.b-.5), .0));
    float facing = clamp(dot(n,view),0.,1.);
    float fresnel = pow(1.-facing, 3.);
    vec3 r = reflect(-view,n);
    vec3 refracted = refract(-view,n,.75);
    vec2 lens = .129*refracted.xy+.119*curl+.013*(filament.rb-.5);
    vec3 glass = texture2D(uSky,uv+lens).rgb;
    glass = mix(glass,texture2D(uSky,uv+.55*lens).rgb,.36);
    vec3 disc = moonFrame();
    vec2 toMoon = (disc.xy-uv)*vec2(uResolution.x/uResolution.y,1.);
    float backlight = (1.-smoothstep(.71,1.44,length(toMoon)/disc.z))
                    * smoothstep(.09,.36,uProgress);
    // The first fold carries a glint down to the basin. At the divide
    // it travels along both rims and reaches the breakers with the tide.
    float path = mix(.13,.668,smoothstep(.013,.813,uProgress));
    float leading = gaussian(6.1*(vChannel.y-path));
    float warmth = nightfall();
    vec3 pearl = mix(vec3(.932,.966,1.),vec3(1.,.979,.912),uDay);
    pearl = mix(pearl,vec3(1.,.909,.753),.76*warmth);
    vec3 shade = mix(vec3(.135,.195,.261),vec3(.081,.145,.191),uDay);
    vec3 metal = mix(vec3(.661,.747,.812),vec3(.493,.573,.623),uDay);
    float key = .56*r.x + .8*r.y - .21*vPoint.y;
    float edge = -.84*r.x + .52*r.y + .24*vPoint.y;
    float light = gaussian((key+.32)*3.86)*(.23+.77*smoothstep(-.7,.6,r.z))
                + .67*gaussian((edge-.53)*7.)*smoothstep(-.29,.7,r.y);
    float glints = gaussian((key+.26)*27.)*(.39+.65*tendril.r)
                 + .94*gaussian((edge-.54)*57.)*smoothstep(-.19,.33,r.y);
    float fold = .49+.28*sin(q.x*8.3-.45*wave+1.1)+.145*cos(q.x*18.+.9*wave)+.28*(tendril.b-.5);
    float lustre = smoothstep(.24,.846,.455*density+.32*fold+.26*filament.g+.117*(fine.r-.5));
    vec3 body = mix(shade,metal,lustre);
    float sheen = .52*light+.475*glints+.213*fresnel;
    body += pearl*(sheen+.19*fold)*(.5+.79*filament.r);
    float thin = 1.-smoothstep(.325,.793,density+.16*(thickness-.5));
    vec3 result = mix(body,glass,.106+.427*thin+.061*backlight-.072*uDay);
    result += pearl*(.215*fresnel+.119)*smoothstep(.44,.84,filament.r+.27*(fine.r-.5));
    result += pearl*.42*smoothstep(.69,.96,fine.r)*smoothstep(.38,.83,filament.g);
    float contour = gaussian((q.x+.54+curl.x)*54.)+.7*gaussian((q.x-.71)*88.);
    result += pearl*contour*(.079+.325*filament.r);
    float veil = .34*density+.34*wash.g+.32*filament.r;
    cover = smoothstep(.316,.74,thickness*(.68+.18*thickness)+veil-.34);
    cover *= 1.-(.265*thin+.053)*(.86+.14*backlight)*(1.-.66*uDay);

    // A moving caustic narrows into the path of light on the sea.
    float thread = u+(.204+.211*sin(.86*wave-.43)+.085*cos(1.47*wave+.2))*(1.-vChannel.w);
    float width = clamp(fwidth(thread)*.63,.003,.058);
    float pulse = (.42+.58*gaussian(1.9*sin(wave*.69+2.)))*(1.-.29*uBranch);
    vec3 platinum = mix(vec3(1.,.948,.803),vec3(1.,.831,.608),warmth);
    float flash = gaussian(thread*10.) + .47*gaussian((thread+.08)*18.);
    result += platinum*leading*(.38*flash+.17*light+.092*fresnel);
    result += platinum*(.82*gaussian(thread/width)+.328*gaussian(thread*42.)+.173*gaussian(thread*8.))*pulse;
    result += platinum*gaussian((thread-.052)*118.)*.35*(1.-wash.r);
    // Compress the highlights together, preserving hue at the white point.
    float peak = max(result.r,max(result.g,result.b));
    float limit = min(.755,peak)+.26*(1.-exp(-4.*max(.0,peak-.755)));
    return result*(limit/max(.001,peak));
  }

  // A long swell carries the small wind ripples. Project the lunar disc
  // into their slopes, so the glints narrow as they approach the horizon.
  vec3 seaLight(vec2 uv, vec3 n) {
    float aspect = uResolution.x / uResolution.y;
    float depth = max(.0, .362*(vChannel.y+.31));
    float nearField = smoothstep(.012,.51,depth);
    float axis = tidePath(aspect,depth);
    float x = (uv.x-tideAxis(aspect))*aspect;
    float sweep = 1.37*vChannel.z + vChannel.y * 7.8;
    float fold = n.z*sign(n.y) + .16*n.x;
    float swell = fold * mix(8.6, 3., sqrt(nearField));
    float warp = sin(.79*sweep+3.1*x) + .43*sin(1.87*sweep-6.8*x);
    float advance = uTime*.061 + uProgress*4.2;
    vec2 plane = vec2(x*.26, log(.043+depth)*1.16);
    plane.x /= .58+depth;
    plane.y += .063*warp+.14*swell;
    vec2 wind = texture2D(uWeather,plane*vec2(.83,.76)-vec2(.005,advance)).rg-.5;
    vec2 trough = plane*vec2(1.45,1.8)+.1*wind + vec2(.018*uTime,-1.61*advance);
    vec3 crest = texture2D(uWeather,trough).rgb-.5;
    vec3 broken = texture2D(uWeather,trough*3.31 + .12*crest.rg+vec2(.51,advance)).rgb-.5;
    vec2 capillary = texture2D(uWeather,plane*vec2(6.4,11.8)+.077*crest.rg-vec2(.0,advance*8.)).rb-.5;
    // Short cross-waves disturb the image of the moon without bending
    // the long swell. Keep their coordinates independent of its slope.
    vec2 ripple = vec2(2.4*x/(.35+depth),7.3*log(.14+depth))+.23*wind;
    vec2 chop = texture2D(uWeather,ripple+vec2(.015,-.12)*uTime).rb-.5;
    float slope = swell+.3*wind.x+.223*crest.x+.131*broken.x+.085*capillary.x+.04*warp;
    slope += .193*chop.x+.093*chop.y;
    // The caustic travels from the last fold to the breakers. As it
    // passes, wave slopes split its reflection into silver fragments.
    float front = .49*smoothstep(.793,.958,uProgress);
    float flow = smoothstep(.749,.816,uProgress)*(1.-smoothstep(front+.01,front+.164,depth));
    float scale = min(1.,1.21*aspect);
    float ray = (uv.x-axis)*aspect/scale;
    float drift = .061*wind.y+.069*crest.g+.054*broken.y+.022*warp+.077*chop.x;
    float line = ray + drift*(.37+.63*nearField);
    float focus = gaussian(line * mix(26.,8.1,sqrt(nearField)));
    float falloff = gaussian(line * mix(9.,4.2,nearField));
    float thread = gaussian((mix(ray,line,.66)+.035*capillary.y)*mix(78.,29.,nearField));
    float facets = smoothstep(-.26,.2,chop.x+.69*capillary.x+.39*broken.g);
    float pulse = gaussian((depth-front)*13.);
    float gleam = gaussian((slope+.04)*6.8);
    float ridge = gaussian((slope+.052+capillary.y*.031)*48.);
    vec2 mirror = vec2(uv.x+.19*n.x+.1*wind.x,seaLevel()+.053+abs(slope));
    vec2 scatter = vec2(.107*crest.x+.085*chop.y,.066+.231*broken.r);
    vec3 reflection = .5*(texture2D(uSky,mirror+scatter).rgb+texture2D(uSky,mirror-scatter).rgb);
    vec3 dark = mix(vec3(.008,.023,.032),vec3(.084,.14,.167),uDay);
    vec3 silver = mix(vec3(.408,.505,.56), vec3(.806,.854,.822),uDay);
    vec3 moon = mix(vec3(1.,.966,.878),vec3(1.,.806,.548),nightfall());
    vec3 sea = mix(dark,silver,.063+.4*smoothstep(-.19,.27,slope));
    sea = mix(sea,reflection,.14*gaussian(3.8*slope)+.43*gleam);
    sea *= .87-.36*nearField;
    sea += silver*ridge*(.07+.172*falloff);
    sea += moon*focus*(.059+.09*gleam+.94*ridge+flow*(.085+.28*gleam));
    sea += moon*falloff*(.023+.062*gleam+.038*flow);
    sea += vec3(.81,.908,1.)*thread*flow*(.23+.24*pulse)*(.27+.81*facets+.42*gleam);
    float mist = exp(-depth*24.);
    vec3 coast = texture2D(uSky,uv + min(depth,.06)*vec2(.67*wind.x,.91+.56*broken.y)).rgb;
    sea = mix(sea,coast,mist);
    if (shoaling() > 0.) {
      sea = mix(sea,strandline(sea,uv,depth,line),shoaling());
    }
    return sea;
  }

  void main() {
    vec2 uv = gl_FragCoord.xy / uResolution;
    vec3 n = normalize(vNormal);
    float fade = smoothstep(-.31,-.155,vChannel.y);
    if (uSurface) {
      vec3 sea = seaLight(uv,n);
      sea = mix(sea,1.-exp(-max(vec3(.0),sea)*1.48),.32*smoothstep(.0,.25,vChannel.y+.31));
      gl_FragColor = vec4(sea + grain()*.043,fade);
      return;
    }
    vec3 view = normalize(vec3(0., 0., uDistance) - vPoint);
    if (dot(n, view) < 0.) n = -n;
    float cover;
    vec3 result = currentLight(uv,view,n,cover);
    if (uBranch>.5) fade *= smoothstep(.457,.568,uProgress)*(1.-smoothstep(.731,.792,uProgress));
    if (uProgress > .7) {
      float depth = seaLevel()-uv.y;
      float broken = texture2D(uWeather,vec2(uv.x*2.7,depth*24.-.27*uTime)).b-.5;
      float wet = smoothstep(.0,.194,depth+.133*broken);
      float open = smoothstep(.806,.905,uProgress);
      fade *= (1.-wet)*(1.-open);
    }
    gl_FragColor = vec4(result + grain()*.043, cover*fade);
  }
`;

export default fluidFragment;
