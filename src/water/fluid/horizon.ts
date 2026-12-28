// Distant terrain is lit in the same pass as the cloud layers. The resulting
// radiance is also what the glass refracts and the surface of the sea reflects.
export const horizonLight = /* glsl */ `
  uniform sampler2D uHighlands, uSummit, uMoon, uDelta, uHeadland;
  uniform float uHighlandsMix, uSummitMix, uMoonMix, uDeltaMix, uHeadlandMix;

  vec3 volcanicPlain(vec3 sky, vec2 uv, vec3 clouds) {
    float aspect = uResolution.x/uResolution.y;
    float small = portrait();
    // Let the nearer shelf slip past the eye first. The last low ridge
    // stays in front of the approaching snow line through the bend.
    float pass = smoothstep(.016,.366,uProgress);
    float size = .528+.11*small+.105*pass;
    float span = min(.939,aspect/(2.6*size));
    float origin = .49-.5*span-.045*small-.072*pass;
    vec2 st = vec2(max(.011,origin)+uv.x*span,
                   (uv.y+.044+(.524+.095*small)*pass)/size) + uEye*vec2(.093,.113);
    if(st.y>1.03) return sky;
    vec3 land = texture2D(uHighlands,st).rgb;
    // The pale overcast at the top of the plate gives way to the moving sky.
    float luma = dot(land,vec3(.24,.68,.08));
    float edge = 1.-smoothstep(.685,.932,luma)*smoothstep(.53,.623,st.y);
    edge *= 1.-smoothstep(.865,.984,st.y);
    float mist = smoothstep(.16,.76,st.y+.155*clouds.x);
    float shafts = smoothstep(-.2,.12,-clouds.x+.14*clouds.y);
    vec3 light = mix(vec3(.57,.637,.59),vec3(.97,.964,.932),uDay);
    vec3 rock = vec3(.009,.022,.032)+land*light*(.74+.36*shafts);
    rock += vec3(.077,.057,.014)*max(0.,land.g-land.b);
    float veil = mist*(.34+.22*clouds.y+.32*pass)+.09*shafts;
    rock = mix(rock,sky,clamp(veil,0.,1.));
    return mix(sky,rock,edge*uHighlandsMix*(1.-smoothstep(.251,.331,uProgress)));
  }

  // Sample a spherical lunar surface with a fixed terminator. Wind occludes
  // the limb in front, while light scatters through the lower cloud bank.
  vec3 moonlight(vec3 sky, vec2 uv, vec3 clouds) {
    float p = uProgress, aspect = uResolution.x/uResolution.y;
    float stacked = 1.-smoothstep(1.094,1.106,aspect);
    float approach = smoothstep(.147,.439,p);
    float descent = smoothstep(.47,.642,p);
    float compact = 1.-smoothstep(555.,849.,uHeight);
    // Frame the upper limb below the text on both phones and square tablets.
    float radius = min(mix(.269,.226,stacked),aspect*mix(.166,.335,stacked))*(.91+.09*approach);
    float ceiling = .675-.081*uReading-compact*(.065+.034*uReading);
    vec2 centre = vec2(mix(.591,.395,stacked),mix(.618,min(.516,ceiling-radius),stacked));
    centre += vec2(-.262+.096*stacked,-.32)*(1.-approach)-.039*uEye;
    centre = mix(centre,vec2(sunAxis(aspect),.402-.106*portrait()),descent);
    vec2 d = (uv-centre)*vec2(aspect,1.)/radius;
    float r = length(d);
    float edge = 1.-smoothstep(.996,1.004,r);
    float light = .46+.54*smoothstep(-.4,.87,d.y+.48*d.x);
    float cover = smoothstep(-.117,.263,clouds.x+.28*clouds.y-.136*d.y);
    float density = smoothstep(.157,.397,p)*(1.-smoothstep(.501,.62,p));
    vec3 n = vec3(d,sqrt(max(.0,1.-dot(d,d))));
    vec2 st = vec2(.5)+vec2(atan(n.x,max(n.z,.0001))*.159155,asin(clamp(n.y,-1.,1.))*.31831);
    float albedo = texture2D(uMoon,st).g;
    float terrain = mix(.77,clamp((albedo-.44)*1.97+.194,.13,1.1),uMoonMix);
    float phase = max(0.,dot(n,vec3(.31,.34,.888)));
    float lambert = pow(phase,.34);
    vec3 ivory = vec3(1.05,1.027,.946);
    vec3 ice = vec3(.78,.844,.91);
    vec3 lunar = mix(ice*.24,ivory,lambert)*(.41+.68*terrain);
    lunar += .09*light*ice;
    vec3 day = mix(vec3(.382,.5,.573),vec3(.99,.982,.89),.79*lambert*terrain+.06);
    lunar = mix(lunar,day,uDay);
    lunar *= mix(vec3(1.),vec3(1.24,.89,.64),descent);
    float haze = pow(max(0.,.098+1.62*abs(r-1.)),-.46);
    sky += vec3(.181,.217,.244)*haze*light*density*(1.-.72*cover)*(1.-.91*uDay);
    float show = density*(1.-.68*cover)*(.975-.24*uDay);
    show *= .4+.6*smoothstep(-.97,.045,d.y);
    return mix(sky,lunar,edge*show);
  }

  vec3 iceField(vec3 sky, vec2 uv, vec3 clouds) {
    float p = uProgress, small = portrait();
    float rise = smoothstep(.108,.437,p), fall = smoothstep(.466,.724,p);
    float sight = rise*(1.-fall);
    float height = .552-.067*small;
    float tip = .436-.195*small-.043*uReading*small;
    float magnification = 1.-.149*smoothstep(.24,.62,p);
    float span = min(.775,uResolution.x/uResolution.y*.756)*magnification;
    float origin = clamp(.381-tip*span+.068*(1.-rise)-.088*fall,.015,.985-span);
    float room = small*(.036*(1.-smoothstep(548.,833.,uHeight))+.023*uReading);
    float base = .035+.027*small+room;
    vec2 st = vec2(origin+uv.x*span,(uv.y+base)*magnification/(.904*height)+1.-sight);
    st += uEye*vec2(.128,.119);
    if (st.y>1.03) return sky;
    vec4 rock = texture2D(uSummit,st);
    vec3 snow = rock.rgb;
    float ridge = smoothstep(.17,.855,snow.g);
    float cold = .55+.45*smoothstep(-.14,.095,-clouds.x);
    snow = snow*mix(vec3(.71,.795,.84),vec3(1.01,1.,.985),uDay)*(.81+.21*cold);
    snow += ridge*mix(vec3(.1,.129,.158),vec3(.16,.131,.094),uDay);
    float alpenglow = smoothstep(.465,.606,p);
    snow *= mix(vec3(1.),vec3(1.31,.87,.627),alpenglow);
    float mist = gaussian((st.y-.28+.25*clouds.x+.1*clouds.y)*3.66);
    float dusk = nightfall();
    vec3 fog = mix(vec3(.29,.379,.43),vec3(.862,.888,.89),uDay);
    fog = mix(fog,vec3(.777,.512,.337),dusk*.77);
    float drift = texture2D(uWeather,vec2(st.x+uTime*.011,st.y*.82)+clouds.xy*.12).r;
    snow = mix(snow,fog,(.153+.48*drift)*mist+.056+.04*uDay+.09*fall);
    snow *= .82+.18*smoothstep(.0,.35,st.y);
    float coverage = rock.a*(1.-smoothstep(.976,1.,st.y));
    return mix(sky,snow,coverage*uSummitMix*smoothstep(.07,.74,sight));
  }

  vec3 settingSun(vec3 sky, vec2 uv, vec3 clouds) {
    float small = portrait();
    vec2 centre = vec2(sunAxis(uResolution.x/uResolution.y),mix(.402-.106*small,.51,ocean()))-.077*uEye;
    vec2 d = (uv-centre)*vec2(uResolution.x/uResolution.y,1.);
    float radius = .032-.011*small-(.014-.008*small)*ocean();
    float r = length(d)-radius;
    float shadow = smoothstep(.018,.334,.78*clouds.x+.22*clouds.y-.37*d.y);
    float visible = smoothstep(.52,.655,uProgress)*(1.-.87*shadow);
    vec3 sun = vec3(1.29,1.23,.988);
    float core = 1.-smoothstep(-.001,.001,r);
    return mix(sky,sun,visible*core)+visible*sun*(.26*exp(-abs(r)*24.)+.045*exp(-abs(r)*8.));
  }

  vec3 braidedDelta(vec3 sky, vec2 uv, vec3 clouds) {
    float aspect = uResolution.x/uResolution.y;
    float small = portrait();
    float sight = smoothstep(.47,.674,uProgress);
    float span = min(.916,aspect*.992);
    float floorY = .396-.061*small;
    vec2 st = vec2(max(.012,.28-.285*span+.19*(uProgress-.7))+uv.x*span,
                   (uv.y+.012+(.43-.43*sight))/floorY) + uEye*vec2(.08,.11);
    if(st.y>1.04) return sky;
    vec3 ash = texture2D(uDelta,st).rgb;
    float line = (1.-smoothstep(.76,.924,ash.g))*(1.-smoothstep(.825,.984,st.y));
    float haze = smoothstep(.245,.83,st.y+.07*clouds.x);
    float mist = gaussian(4.*(st.y-.59-.15*clouds.x))*(.25+.32*clouds.y);
    float glimmer = smoothstep(.22,.57,ash.r)*smoothstep(.07,.47,.697-st.y);
    float flicker = texture2D(uWeather,st*vec2(3.29,6.24)-vec2(.013,.06)*uTime).b;
    vec3 plateau = ash*mix(vec3(.78,.65,.59),vec3(.993,1.012,.912),uDay);
    plateau += vec3(.011,.021,.028)+glimmer*vec3(.72,.426,.209)*flicker;
    plateau = mix(plateau,sky,.42*haze+mist);
    return mix(sky,plateau,uDeltaMix*smoothstep(.0,.83,sight)*line*(1.-smoothstep(.774,.891,uProgress)));
  }

  vec3 cape(vec3 sky, vec2 uv, vec3 clouds) {
    float small = portrait();
    float near = smoothstep(.742,.935,uProgress);
    float reach = seaLevel()-.046;
    float height = mix(.16,.297,near)-.061*small;
    float width = mix(.61,.565,near)+.5*small;
    float limit = .496+.109*small+.021*near;
    vec2 st = vec2(1.+(uv.x-limit)/width,(uv.y-reach)/height)+.104*uEye;
    if(st.x>1.04 || st.y>1.04) return sky;
    vec4 stone = texture2D(uHeadland,st);
    float surf = (1.-smoothstep(.0,.16,st.y+.092*clouds.y))*near;
    float haze = .08+.37*smoothstep(.13,.99,st.x)+.29*surf;
    vec3 cliff = stone.rgb*mix(vec3(.45,.51,.55),vec3(.94,.955,.88),uDay);
    cliff = mix(cliff,sky,haze+.09*clouds.x);
    float edge = smoothstep(-.056,.02,st.y)*(1.-smoothstep(.986,1.,st.x));
    return mix(sky,cliff,uHeadlandMix*stone.a*near*edge);
  }
`;
