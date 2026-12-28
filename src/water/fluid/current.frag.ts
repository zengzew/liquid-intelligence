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

  // Treat the stream as a wash of ink. Each layer draws a little of the
  // background through the surface, from unbroken glass to feathered edges.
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
    float ink = .56*wash.r+.29*tendril.r+.21*filament.r+.13*(fine.r-.5);
    float distortion = dot(vec3(wash.r,tendril.r,filament.r)-.5,vec3(.46,.23,.09));
    vec3 n = normalize(normal + vec3(distortion, .26*distortion+.048*(fine.b-.5), .0));
    float facing = clamp(dot(n,view),0.,1.);
    float fresnel = pow(1.-facing, 3.);
    vec3 r = reflect(-view,n);
    vec3 refracted = refract(-view,n,.75);
    vec3 glass = texture2D(uSky,uv+.225*refracted.xy+.19*curl+.05*(filament.rb-.5)).rgb;
    vec3 pearl = mix(vec3(.76,.853,.91),vec3(1.,.98,.93),uDay);
    vec3 carbon = mix(vec3(.003,.009,.016),vec3(.008,.024,.036),uDay);
    vec3 steel = mix(vec3(.128,.248,.33),vec3(.191,.34,.39),uDay);
    float key = .56*r.x + .8*r.y - .21*vPoint.y;
    float edge = -.84*r.x + .52*r.y + .24*vPoint.y;
    float shine = gaussian((key+.32)*5.) * (.17+.83*smoothstep(-.7,.6,r.z))
                + .57*gaussian((edge-.53)*8.) * smoothstep(-.29,.7,r.y);
    float glints = gaussian((key+.26)*23.) * (.22+.54*tendril.r)
                 + .8*gaussian((edge-.54)*64.) * smoothstep(-.19,.33,r.y);
    float pigment = smoothstep(.35,.74,ink+.14*(thickness-.5));
    float clear = smoothstep(.51,.88,1.-ink);
    vec3 liquid = carbon+steel*(.13*filament.r + .21*fresnel+.32*clear)
                + pearl*(.29*shine+.46*glints)*(.25+.64*filament.r);
    vec3 result = mix(liquid,glass,.043+.62*clear+.34*(1.-pigment));
    result += pearl*(.31*fresnel+.115)*smoothstep(.42,.88,filament.r+.3*(fine.r-.5));
    result += pearl*.45*smoothstep(.697,.93,fine.r)*smoothstep(.38,.83,filament.g);
    float silver = gaussian((q.x+.54+curl.x)*54.)+.7*gaussian((q.x-.71)*88.);
    result += pearl*silver*(.02+.39*filament.r);
    float smoke = .34*ink+.34*wash.g+.32*filament.r;
    cover = smoothstep(.29,.71,thickness*(.68+.18*thickness)+smoke-.34);

    // A copper caustic catches the light of the break in the clouds.
    float thread = u+(.204+.211*sin(.86*wave-.43)+.085*cos(1.47*wave+.2))*(1.-vChannel.w);
    float width = clamp(fwidth(thread)*.63,.003,.058);
    float pulse = (.34+.66*gaussian(1.9*sin(wave*.69+2.)))*(1.-.66*uBranch);
    vec3 copper = vec3(1.,.34,.094);
    result += copper*(.97*gaussian(thread/width)+.33*gaussian(thread*46.)+.12*gaussian(thread*9.))*pulse;
    result += copper*gaussian((thread-.052)*126.)*.41*(1.-wash.r);
    return result;
  }

  // A long swell carries the small wind ripples. Project the cloud break
  // into their slopes, so the glints narrow as they approach the horizon.
  vec3 seaLight(vec2 uv, vec3 n) {
    float aspect = uResolution.x / uResolution.y;
    float depth = max(.0, .362*(vChannel.y+.31));
    float nearField = smoothstep(.012,.51,depth);
    float x = (uv.x-sunAxis(aspect))*aspect;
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
    float slope = swell+.3*wind.x+.223*crest.x+.131*broken.x+.085*capillary.x+.04*warp;
    float line = x + .13*wind.y +.12*crest.g +.072*broken.y + .035*warp;
    // The copper line breaks across successive crests before dispersing.
    float mouth = smoothstep(.74,.811,uProgress)*(1.-smoothstep(.836,.915,uProgress));
    float flow = mouth*(1.-smoothstep(.02,.31,depth));
    line = mix(line,x+.026*capillary.y+.052*broken.g,.89*flow);
    float focus = gaussian(line * mix(31.,7.2,sqrt(nearField)));
    float falloff = gaussian(line * mix(9.,3.,nearField));
    float gleam = gaussian((slope+.04)*6.8);
    float ridge = gaussian((slope+.052+capillary.y*.031)*48.);
    vec3 reflection = texture2D(uSky,vec2(uv.x + .19*n.x+.1*wind.x, seaLevel()+.038+abs(slope)*1.01)).rgb;
    vec3 dark = mix(vec3(.008,.023,.032),vec3(.084,.14,.167),uDay);
    vec3 silver = mix(vec3(.408,.505,.56), vec3(.806,.854,.822),uDay);
    vec3 ember = mix(vec3(1.,.55,.287),vec3(1.,.795,.522),uDay);
    vec3 sea = mix(dark,silver,.063+.4*smoothstep(-.19,.27,slope));
    sea = mix(sea,reflection,.19+.56*gleam);
    sea *= .89-.4*nearField;
    sea += silver*ridge*(.093+.21*falloff);
    sea += ember*focus*(.083+.19*gleam+1.3*ridge+flow*(.08+.44*gleam));
    sea += ember*falloff*(.026+.087*gleam);
    float mist = exp(-depth*24.);
    vec3 coast = texture2D(uSky,uv + min(depth,.06)*vec2(.67*wind.x,.91+.56*broken.y)).rgb;
    sea = mix(sea,coast,mist);
    if (shoaling() > 0.) {
      sea = mix(sea,strandline(sea,uv,depth),shoaling());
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
    fade *= 1.-uBranch*smoothstep(.731,.792,uProgress);
    if (uProgress > .7) {
      float depth = seaLevel()-uv.y;
      float broken = texture2D(uWeather,vec2(uv.x*2.7,depth*24.-.27*uTime)).b-.5;
      float wet = smoothstep(.0,.194,depth+.133*broken);
      fade *= (1.-wet)*(1.-smoothstep(.788,.906,uProgress));
    }
    gl_FragColor = vec4(result + grain()*.043, cover*fade);
  }
`;

export default fluidFragment;
