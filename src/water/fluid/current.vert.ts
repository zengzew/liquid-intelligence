import { coastline } from "./coast";
import { passage } from "./passage";

export const course = /* glsl */ `
  uniform vec2 uResolution;
  uniform float uTime, uProgress, uBranch, uDistance, uReading, uHeight;
  uniform float uTrail[8];
  uniform bool uSurface;

  varying vec3 vPoint;
  varying vec3 vNormal;
  varying vec4 vChannel;

  const float TAU = 6.283185307;
  ${coastline}
  ${passage}
  float bell(float x) { return exp(-x * x); }

  // Hermite interpolation keeps the normal continuous at the eight
  // scroll samples. Limit stretch during a fast fling or a keyboard jump.
  float follow(float t) {
    float f = clamp(t * 7., 0., 6.999);
    int i = int(f);
    float s = fract(f);
    float x = uTrail[i], y = uTrail[i+1];
    float a = .5 * (y - uTrail[max(0, i-1)]);
    float b = .5 * (uTrail[min(7, i+2)] - x);
    float q = mix(x, y, s*s*(3. - 2.*s)) + s*(1.-s)*(a*(1.-s) - b*s);
    return uProgress + clamp(q - uProgress, -.086, .086);
  }

  float currentPhase(float t, float travel) {
    return TAU * (t - travel - .052*uTime);
  }

  // Keep the swells level with the distant headland as the camera lifts.
  // Only the near half of the elliptical cross-section meets the light.
  vec3 seaPoint(float t, vec2 section, float aspect, float travel) {
    float r = (t + .31) / 1.74;
    float x = (aspect * .83 + .31) * section.x;
    float phase = TAU * (r * 2.46 - .068*uTime - travel*1.85);
    float crest = .038*sin(phase + 1.6*x) + .023*sin(1.45*phase - 2.5*x + .8)
                + .019*cos(.47*phase + 3.5*x + .2);
    crest += .008*sin(3.4*phase + sin(4.*x + phase) + 4.6*x)
           + .005*sin(5.4*phase - 8.*x);
    float depth = .19 / (.014 + .63*r);
    float shelf = sandbar(.5+x/aspect,.63*r);
    float shallows = shoaling()*(1.-smoothstep(-.054,.107,shelf));
    float height = -.19 + depth*(crest*(.08 + .66*r) + .004*section.y)*(1.-shallows);
    return vec3(x * depth, height, uDistance * (1. - depth)) * mat3(viewMatrix);
  }

  vec3 shape(vec2 param, out vec4 channel) {
    float angle = TAU * param.x * (uSurface ? .5 : 1.);
    vec2 section = vec2(cos(angle), sin(angle));
    float t = param.y;
    float aspect = uResolution.x / uResolution.y;
    float tail = follow(t);
    float travel = 2.9 * mix(uProgress, tail, .32);
    float wave = currentPhase(t,travel);
    channel = vec4(angle, t, wave, 0.);
    if (uSurface) return seaPoint(t, section, aspect, travel);

    float portrait = 1. - smoothstep(.84, 1.40, aspect);
    float span = min(1.65, aspect);
    float tall = 1. - smoothstep(.48, .87, aspect);
    float course = mix(uProgress, tail, .48);
    float river = smoothstep(.06, .58, course);
    float split = smoothstep(.47, .679, course) * (1. - smoothstep(.724, .82, course));
    float branch = uBranch * (1. - smoothstep(.733, .80, uProgress));
    float opening = 1. - smoothstep(.065,.21,course);
    // Both the bend and the bright folds propagate towards increasing t.
    // The middle of the stream fills the silent second chapter.
    float bend = 5.66*t - 13.4*course + .72 + .09*sin(.37*uTime + 4.*t);
    float sweep = bell((course - .224)*11.);
    float offset = .158 + .048*portrait - .145*sweep;
    offset += (.147 + .072*sweep + .035*river)*sin(bend) + .036*cos(1.68*bend+.3);
    offset += .016*sin(1.15*wave+2.) + .006*sin(2.*wave+.5);
    offset += .044*sin(8.*t - .36*uTime + 2.) + .24*(uProgress-tail);
    offset += (.058 + .042*portrait) * bell((t-.29)*4.) * (1.-sweep);

    float neck = smoothstep(-.065, 1.02, t);
    float width = (.049 + .149*neck + .107*river)
                * (.98 - .22*cos(.77*wave-.75) + .056*sin(1.55*wave) + .027*cos(2.18*wave+1.8));
    width *= span * (.90 - .09*portrait + .225*tall) * (1. - .31*split);
    width *= 1. - .28*opening;
    float fork = split * bell((t-.586)*4.28);
    offset += fork*.09;
    if (branch > 0.) {
      float echo = .058 + .04*sin(1.3*bend);
      offset -= branch*(fork*(.454 + .066*portrait) + echo*(.39 + .45*sin(.69*wave + 1.7)));
      width *= mix(1., .284 + .235*split + .096*sin(.93*wave + 1.), branch);
    }

    // Leave real negative space for the title, including on a tall phone.
    float story = bell((uProgress-.465)*9.) + bell((uProgress-.685)*10.);
    float guard = bell((t-.387+.149*portrait)*(3.86-.65*portrait)) * (1.-sweep);
    // The centreline follows the broad bend, never the small oscillations
    // of the rim. That keeps a fold from turning into a cusp near the moon.
    float allowance = mix(.13,.19,river) * (1.-.44*branch) * (1.-.29*split);
    float spare = .072 + .096*portrait + .05*story - offset + allowance;
    offset += guard*.5*(spare + sqrt(spare*spare+.019));
    offset -= .096*portrait*smoothstep(.39,.66,t) - .013*sin(4.8*t+.65*wave);
    offset -= .016 + .074*portrait*bell(t*5.);
    offset += .147*portrait*story*bell((t-.17)*6.);
    offset += opening*(.086*bell((t-.76)*4.2) + .076*portrait*bell((t-.25)*5.4));
    float compact = portrait*(1.-smoothstep(575.,800.,uHeight));
    float readingRoom = .06 + portrait*(.22 + .075*(1.-tall)) + .15*compact;
    offset += (uReading*readingRoom+.049*compact*story)*bell((t-.46+.046*compact)*4.25);
    // The outer bend clears the lit face as the ridge reaches the moon.
    float summit = bell((course-.416)*9.9);
    offset += (.073+.046*portrait)*summit*bell((t-.566)*4.43);
    width *= 1.-.175*summit;

    // Round the swing at the edge of a portrait frame. Keep a narrow
    // strip visible beside the project as the stream circles the moon.
    float lunar = smoothstep(.263,.353,course)*(1.-smoothstep(.556,.619,course));
    float framing = mix(lunar,1.,uReading*smoothstep(.5,.556,course));
    float turn = bell((t-.229-.067*compact*uReading)*(5.8-2.*uReading));
    float arc = .289+.05*turn+framing*(.057*turn+.011*compact+.015*uReading);
    float limit = arc+.056*tanh((offset-arc)/.104);
    offset = mix(offset,limit,(opening+framing)*portrait*smoothstep(.204,.385,offset));
    width *= 1.-.271*turn*framing*portrait;

    float depth = .13*sin(1.11*bend-.75) + .035*cos(1.56*wave) + .21*(uProgress-tail);

    // Closed elliptical sections have both thickness and a twisting rim.
    // The folds travel at different speeds down the two sides of the lens.
    float roll = .704*sin(.997*bend-.51) + .45*cos(.72*wave-.35)
               + .51*branch + .104*sin(1.8*wave+1.3);
    float radius = 1. + .065*sin(3.*angle + 1.62*wave) + .067*cos(2.*angle-.92*wave+.8)
                 + .034*sin(5.*angle + 1.88*wave);
    float x = section.x * radius;
    float fold = (.107 + .048*cos(1.42*wave+.24)) * section.y * radius;
    fold += .087*sin(3.75*x+.83*wave) + .031*sin(7.1*x+1.04*wave+.2) + .007*sin(14.*x-1.32*wave);
    fold += .12*(x*x-.4)*sin(.72*wave+2.);
    vec2 crossSection = width * mat2(cos(roll), sin(roll), -sin(roll), cos(roll)) * vec2(x,fold);
    float tilt = (-.204*cos(bend) + .098*sin(1.68*bend+.3)) * (1.-.44*split);
    vec3 point = vec3(span*offset + crossSection.x, .5-t-dot(crossSection, vec2(tilt,.09)),
                      depth + crossSection.y - .68*branch);

    // Lay the headwater out in space, then let it fall away into the sea.
    float incline = radians(64. - 35.*smoothstep(.06, .81, course));
    point.yz = mat2(cos(incline), -sin(incline), sin(incline), cos(incline)) * point.yz;
    if (uProgress > .70) {
      // First pin the foot of the stream to the lunar reflection. Unroll
      // the upper bend later, so the horizon can open through the arc.
      float bank = 1.-t-seaLevel();
      float join = smoothstep(.713,.826,uProgress);
      float pull = smoothstep(.758,.903,uProgress);
      float settle = smoothstep(.818,.898,uProgress);
      float fan = 1.-smoothstep(-.165,.152,bank);
      float arc = .174*sin(7.5*bank)-.046*sin(12.*bank);
      float axis = tidePath(aspect,-bank)-.5 + arc*(1.-.51*pull)*smoothstep(.0,.082,bank);
      axis += pull*(.37+.51*pull)*(1.-.74*settle)*smoothstep(.0,.672,bank);
      axis += .019*sin(6.3*t-.39*uTime)*smoothstep(-.05,.25,bank);
      float hold = portrait*(1.-smoothstep(.757,.805,uProgress));
      axis = mix(axis,.45,hold*bell(4.9*(t-.202)));
      // The trailing fold falls into the mouth from above. Keep the
      // submerged end on the same curve as the light on the sea plane.
      float drop = .94*settle*max(.0,bank);
      float flare = (.627-.37*pull)*(1.-.78*settle)+(.95-.52*pull)*fan;
      vec3 landing = vec3(aspect*axis+width*x*flare,
                          .5-t-drop,depth*.34+width*fold);
      landing.xy *= 1.-landing.z/uDistance;
      point = mix(point,landing*mat3(viewMatrix),join);
      channel.w = smoothstep(.715,.805,uProgress)*(1.-smoothstep(.0,.267,bank));
    }
    return point;
  }

`;

const fluidVertex = /* glsl */ `
  ${course}
  void main() {
    vec2 coord = vec2(uv.x, uv.y * 1.74 - .31);
    vec4 unused;
    vec3 center = shape(coord, vChannel);
    vec2 stepUV = vec2(.00065, 0.);
    vec3 tangent = shape(coord + stepUV, unused) - shape(coord - stepUV, unused);
    vec3 along = shape(coord + stepUV.yx, unused) - shape(coord - stepUV.yx, unused);
    vNormal = normalize(normalMatrix * cross(tangent, along));
    vPoint = mat3(viewMatrix) * center;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(center, 1.);
    // An off-axis projection raises the horizon without tipping the sea
    // towards the lens or changing the apparent size of the swells.
    if (uSurface) gl_Position.y += (2.*seaLevel()-1.)*gl_Position.w;
  }
`;

export default fluidVertex;
