// The terrain plates, moon and moving weather share a full-resolution pass.
export const horizonLight = /* glsl */ `
  uniform sampler2D uHighlands, uSummit, uMoon, uDelta;
  uniform float uHighlandsMix, uSummitMix, uMoonMix, uDeltaMix;
  uniform float uMoonAngle;

  // Five-tap Catmull-Rom reconstruction for terrain that fills more than
  // one screen pixel per texel. Bilinear filtering combines the inner pair
  // on each axis. Omit the four small corner weights and renormalize.
  vec4 magnify(sampler2D plate, vec2 uv, vec2 size) {
    vec2 p = uv*size-.5;
    vec2 f = fract(p);
    vec2 w0 = -.5*f*(1.-f)*(1.-f);
    vec2 w3 = -.5*f*f*(1.-f);
    vec2 mid = 1.-w0-w3;
    vec2 base = floor(p)+.5;
    vec2 center = (base+f*(.5+f*(2.-1.5*f))/mid)/size;
    vec2 lo = (base-1.)/size, hi = (base+2.)/size;
    vec4 result = textureLod(plate,center,0.)*mid.x*mid.y;
    result += textureLod(plate,vec2(lo.x,center.y),0.)*w0.x*mid.y;
    result += textureLod(plate,vec2(hi.x,center.y),0.)*w3.x*mid.y;
    result += textureLod(plate,vec2(center.x,lo.y),0.)*w0.y*mid.x;
    result += textureLod(plate,vec2(center.x,hi.y),0.)*w3.y*mid.x;
    return result/(1.-(w0.x+w3.x)*(w0.y+w3.y));
  }

  vec4 terrain(sampler2D plate, vec2 st, float relief) {
    vec2 size = max(vec2(textureSize(plate,0)),vec2(1.));
    vec2 footprint = fwidth(st)*size;
    float scale = max(footprint.x,footprint.y);
    float lod = max(0.,log2(max(1.,scale))-.38);
    vec4 fine = textureLod(plate,st,lod);
    if (scale<1.2) {
      fine = mix(magnify(plate,st,size),fine,smoothstep(.82,1.2,scale));
    }
    // Lift small contrasts inside the terrain only. A bright sky or an
    // alpha cutout at a ridgeline must never produce a sharpening halo.
    vec4 broad = textureLod(plate,st,lod+1.75);
    vec3 detail = fine.rgb-broad.rgb;
    float interior = smoothstep(.95,.999,min(fine.a,broad.a));
    interior *= 1.-smoothstep(.075,.24,abs(detail.g));
    fine.rgb += relief*interior*detail;
    return clamp(fine,0.,1.);
  }

  vec3 volcanicPlain(vec3 sky, vec2 uv, vec3 clouds, vec3 mistLight) {
    float aspect = uResolution.x/uResolution.y;
    float small = portrait();
    // Let the nearer shelf slip past the eye first. The last low ridge
    // stays in front of the low desert until its floor comes into view.
    float pass = smoothstep(.052,.42,uProgress);
    float size = .528+.11*small+.105*pass;
    float span = min(.939,aspect/(2.6*size));
    float origin = .49-.5*span-.045*small-.072*pass;
    vec2 st = vec2(max(.011,origin)+uv.x*span,
                   (uv.y+.044+(.524+.095*small)*pass)/size) + uEye*vec2(.093,.113);
    if(st.y>1.03) return sky;
    vec3 land = terrain(uHighlands,st,.48).rgb;
    // The pale overcast at the top of the plate gives way to the moving sky.
    float luma = dot(land,vec3(.24,.68,.08));
    float edge = 1.-smoothstep(.685,.932,luma)*smoothstep(.53,.623,st.y);
    edge *= 1.-smoothstep(.865,.984,st.y);
    float mist = smoothstep(.16,.76,st.y+.155*clouds.x);
    float shafts = smoothstep(-.2,.12,-clouds.x+.14*clouds.y);
    vec3 light = mix(vec3(.57,.637,.59),vec3(.97,.964,.932),uDay);
    vec3 rock = vec3(.009,.022,.032)+land*light*(.74+.36*shafts);
    rock += vec3(.077,.057,.014)*max(0.,land.g-land.b);
    float veil = mist*(.28+.18*clouds.y+.38*pass)+.076*shafts;
    rock = mix(rock,mistLight,clamp(veil,0.,1.));
    return mix(sky,rock,edge*uHighlandsMix*(1.-smoothstep(.346,.42,uProgress)));
  }

  // The upper maria catch direct light. Scattering and wind soften the
  // lower limb into the same mist that obscures the foot of the mountains.
  vec3 moonlight(vec3 sky, vec2 uv, vec3 clouds, vec3 disc) {
    vec2 d = (uv-disc.xy)*vec2(uResolution.x/uResolution.y,1.)/disc.z;
    float r = length(d);
    float radius = disc.z*uResolution.y;
    float edge = 1.-smoothstep(-.8,.8,(r-1.)*radius);
    float dusk = nightfall();
    float density = .86+.14*smoothstep(.03,.32,uProgress);
    float cloud = smoothstep(-.098,.268,clouds.x+.35*clouds.y-.205*d.y);
    float clear = 1.-cloud*(mix(.59,.355,density)+.097*dusk);
    float low = smoothstep(-.66,.465,d.y+.189*d.x);
    float halo = exp(-4.39*abs(r-1.))+.39*exp(-27.*abs(r-1.));
    vec3 glow = mix(vec3(.69,.805,1.),vec3(1.,.739,.473),dusk);
    sky += glow*(.037+.108*low)*halo*clear*density*(1.-.77*uDay);

    if (edge<=0.) return sky;
    // Rotate the albedo about the lunar axis. The light direction and the
    // limb stay fixed. Explicit mip levels keep the longitude seam invisible.
    vec3 n = vec3(d,sqrt(max(0.,1.-dot(d,d))));
    float longitude = atan(n.x,max(n.z,.0001))+uMoonAngle+.16*(uProgress-1.);
    vec2 st = .5+vec2(longitude*.159155,asin(clamp(n.y,-1.,1.))*.31831);
    float footprint = float(textureSize(uMoon,0).x)*.159155/(radius*max(.24,n.z));
    float lod = max(0.,log2(footprint)-.46);
    float albedo = textureLod(uMoon,st,lod).g;
    float localMean = textureLod(uMoon,st,lod+1.65).g;
    albedo += .27*clamp(albedo-localMean,-.085,.085);
    float reflectance = mix(.73,clamp((albedo-.44)*2.42+.086,.02,1.07),uMoonMix);
    float phase = max(0.,dot(n,vec3(.162,.295,.941)));
    float lambert = .42+.58*pow(phase,.32);
    vec3 ivory = mix(vec3(1.03,1.023,.952),vec3(1.106,.985,.814),dusk);
    vec3 ice = mix(vec3(.182,.246,.395),vec3(.56,.373,.302),dusk);
    float skyLight = mix(.29,.391,smoothstep(.26,.79,uProgress));
    float light = lambert*(.031+.874*reflectance)+skyLight*low;
    vec3 lunar = mix(ice,ivory,light);
    lunar += vec3(.113,.105,.087)*low*(1.-dusk);
    vec3 day = mix(vec3(.211,.337,.452),ivory,.107+.827*light);
    lunar = mix(lunar,day,uDay);
    // Compress the broad highlights without flattening the fine markings
    // on the brighter far side as it rolls into view.
    float bright = max(lunar.r,max(lunar.g,lunar.b));
    if (bright>.78) {
      float region = textureLod(uMoon,st,lod+4.1).g;
      float markings = clamp(albedo-region,-.11,.065)*uMoonMix;
      float tone = .78+.196*(1.-exp(-5.1*(bright-.78)));
      tone += .86*markings*smoothstep(.78,1.14,bright);
      lunar *= tone/bright;
    }
    float fog = smoothstep(-.869,-.216,d.y+.146*clouds.y);
    float show = density*clear*(1.-.053*uDay)*(.65+.35*low)*fog;
    float bank = gaussian(15.*(uv.y-disc.y+.29*disc.z+.077*clouds.x));
    show *= 1.-.34*bank*dusk;
    return mix(sky,lunar,edge*show);
  }

  // Wind lifts snow off the leeward edge. Work in the summit's own UVs
  // so the source stays attached to the peak through every camera move.
  float spindrift(vec2 st) {
    float lee = .381-st.x;
    if (lee<-.008 || lee>.19 || st.y<.69) return 0.;
    vec2 wind = vec2(.033,-.004)*uTime;
    vec2 eddy = texture2D(uWeather,st*vec2(1.8,2.9)+wind).rg-.5;
    float h = st.y-.95+.55*lee+(.024+.34*lee)*eddy.y;
    float plume = gaussian(h/(.022+.55*lee));
    float gust = texture2D(uWeather,vec2(st.x*4.1,h*6.)+wind*2.+.12*eddy).r;
    return plume*smoothstep(-.008,.007,lee)*(1.-smoothstep(.012,.19,lee))
           *smoothstep(.23,.85, gust+.28*eddy.x);
  }

  vec3 iceField(vec3 sky, vec2 uv, vec3 clouds) {
    float p = uProgress, small = portrait();
    float sight = smoothstep(.46,.795,p);
    float height = .552-.067*small;
    float tip = .436-.195*small-.043*uReading*small;
    float magnification = 1.-.123*smoothstep(.52,1.,p);
    float span = min(.895,uResolution.x/uResolution.y/(2.803*.904*height))*magnification;
    float origin = clamp(.381-tip*span+.068*(1.-sight),.015,.985-span);
    float room = small*(.036*(1.-smoothstep(548.,833.,uHeight))+.023*uReading);
    float base = .035+.027*small+room;
    vec2 st = vec2(origin+uv.x*span,(uv.y+base)*magnification/(.904*height)+1.-sight);
    st += uEye*vec2(.128,.119);
    if (st.y>1.135) return sky;

    vec4 rock = terrain(uSummit,st,.47);
    vec3 snow = rock.rgb;
    float ridge = smoothstep(.17,.855,snow.g);
    float cold = .55+.45*smoothstep(-.14,.095,-clouds.x);
    snow = snow*mix(vec3(.71,.795,.84),vec3(1.01,1.,.985),uDay)*(.81+.21*cold);
    snow += ridge*mix(vec3(.1,.129,.158),vec3(.16,.131,.094),uDay);
    float alpenglow = nightfall();
    snow *= mix(vec3(1.),vec3(1.195,.937,.759),alpenglow);
    float mist = gaussian((st.y-.245+.19*clouds.x+.13*clouds.y)*4.65);
    vec3 fog = mix(vec3(.29,.379,.43),vec3(.862,.888,.89),uDay);
    fog = mix(fog,vec3(.777,.512,.337),alpenglow*.77);
    float drift = texture2D(uWeather,vec2(st.x+uTime*.011,st.y*.82)+clouds.xy*.12).r;
    float distanceFog = (1.-sight)*(.39+.39*mist);
    snow = mix(snow,fog,(.095+.42*drift)*mist+.02+.025*uDay+distanceFog);
    snow *= .82+.18*smoothstep(.0,.35,st.y);
    float coverage = rock.a*(1.-smoothstep(.976,1.,st.y));
    float spray = spindrift(st)*sight*uSummitMix;
    sky = mix(sky,mix(vec3(.73,.806,.87),vec3(1.,.97,.87),uDay),.29*spray);
    return mix(sky,snow,coverage*uSummitMix*smoothstep(.07,.74,sight));
  }

  vec3 braidedDelta(vec3 sky, vec2 uv, vec3 clouds, vec3 mistLight) {
    float aspect = uResolution.x/uResolution.y;
    float small = portrait();
    float sight = smoothstep(.09,.393,uProgress);
    float pass = smoothstep(.54,.845,uProgress);
    float span = min(.916,aspect*.992);
    float floorY = .41-.055*small;
    vec2 st = vec2(clamp(.28-.285*span+.19*(uProgress-.43),.012,.988-span)+uv.x*span,
                   (uv.y+.012+.43*(1.-sight)+.44*pass)/floorY) + uEye*vec2(.08,.11);
    if(st.y>1.04) return sky;
    vec3 ash = terrain(uDelta,st,.50).rgb;
    float line = (1.-smoothstep(.76,.924,ash.g))*(1.-smoothstep(.825,.984,st.y));
    // Lift the haze from the far end of the valley first. Let the glacier
    // emerge behind it without cutting a straight line through the snow.
    float veil = smoothstep(.43,.78,st.y+.13*clouds.x+.08*clouds.y);
    line *= 1.-veil*smoothstep(.015,.31,pass);
    float haze = smoothstep(.245,.83,st.y+.07*clouds.x);
    float mist = gaussian(4.4*(st.y-.59-.15*clouds.x))*(.22+.30*clouds.y);
    float glimmer = smoothstep(.22,.57,ash.r)*smoothstep(.07,.47,.697-st.y);
    float flicker = texture2D(uWeather,st*vec2(3.29,6.24)-vec2(.013,.06)*uTime).b;
    vec3 plateau = ash*mix(vec3(.78,.65,.59),vec3(.993,1.012,.912),uDay);
    plateau += vec3(.011,.021,.028)+glimmer*vec3(.89,.732,.537)*flicker;
    plateau = mix(plateau,mistLight,.47*haze+mist);
    return mix(sky,plateau,uDeltaMix*smoothstep(.0,.83,sight)*line*(1.-smoothstep(.705,.85,uProgress)));
  }
`;
