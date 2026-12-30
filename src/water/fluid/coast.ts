// The camera levels over a sloping shelf. Depth is inverse distance from
// the eye on the sea plane, before the long swell displaces the surface.
export const coastline = /* glsl */ `
  // A single long wave moves up the beach, then recedes. Both phases
  // follow scroll so the wet edge retraces the same arc on the way back.
  float ebb() {
    return smoothstep(.929,.995,uProgress);
  }

  float sandbar(float x, float depth) {
    float bank = .094 + .47*pow(max(.0,x),.82);
    bank += .017*cos(x*11. + .39)+.013*sin(18.*x+.048);
    // Enter the tidal flats from the left, following the same line for
    // wave attenuation in the mesh and wet sand in the fragment shader.
    bank += .115*(1.-smoothstep(.735,.89,uProgress));
    bank += .074*smoothstep(.876,.929,uProgress)-.103*ebb();
    return bank-depth;
  }
`;

export const surfLight = /* glsl */ `
  ${coastline}
  uniform sampler2D uSand;
  uniform float uSandMix;

  // Incoming swash carries lacy foam up the black sand. The retreating
  // sheet leaves a separate band of still water reflecting the actual sky.
  vec3 strandline(vec3 sea, vec2 uv, float depth, float path) {
    float facing = uResolution.x / uResolution.y;
    float bank = sandbar(uv.x,depth);
    if(bank>.214) return sea;
    float aspect = mix(.8,1.37,smoothstep(.45,1.88,facing));
    vec2 plane = vec2((uv.x-.27)*aspect,.39)/(.092+depth);
    float t = .98*uTime+26.*uProgress;
    float phase = t+1.66*plane.x-.72*plane.y;
    float swell = .68*sin(phase)+.25*sin(1.38*phase+.96*plane.x)+.19*cos(.72*phase-4.2*plane.x);
    vec3 ripple = texture2D(uWeather,plane*.69+vec2(.0,.017*t)).rgb-.5;
    vec2 bar = vec2(plane.x-.049*t,plane.y+.03*t)+.2*ripple.rg;
    vec3 lace = texture2D(uWeather,bar*2.3+.4).rgb-.5;
    // Keep small bubbles round in portrait. The foam moves with the wash,
    // independent of the sand and the long ripples behind the wave.
    vec2 film = vec2((uv.x-.42)*facing/(.092+depth),-log(.092+depth));
    film += vec2(-.032,.018)*t + .043*ripple.gr + .019*lace.rg;
    vec3 salt = texture2D(uWeather,film*5.2).rgb-.5;
    float width = .008+.072*depth;
    float drift = .86*swell+.84*ripple.r+.55*ripple.g+.296*lace.r+.119*salt.r;
    float d = bank/width + drift;
    float wet = 1.-smoothstep(.0,1.74*width+.058*ebb(),-bank-.016*ripple.r);
    vec3 grit = texture2D(uWeather,plane*5.31).rgb;
    vec2 slope = vec2(.574,-.416)+plane*vec2(.49,.945);
    vec3 gritColor = texture2D(uSand,slope).rgb;
    vec3 basalt = mix(vec3(.12),gritColor,uSandMix);
    vec3 sand = mix(vec3(.064,.092,.117),vec3(.133,.155,.165),uDay);
    sand += (basalt-.125)*(.96+.36*uDay);
    sand *= (.78+.33*grit.r+.13*grit.g);
    vec2 mirror = vec2(uv.x+.026*(grit.g-.5),.49+depth*.83+.018*grit.b);
    vec3 image = texture2D(uSky,mirror).rgb;
    // Thin water left on the sand catches the same path in short,
    // nearly horizontal glints. The exposed basalt stays matte.
    float shine = gaussian((path+.042*ripple.r+.032*(grit.g-.5))*8.3);
    vec2 skim = texture2D(uWeather,plane*vec2(2.2,19.)+.13*ripple.rg).rb-.5;
    float glint = smoothstep(.04,.37,skim.x+.41*skim.y+.19*salt.r);
    float sheen = (.23+.62*glint+.18*grit.g)*(.43+.57*ebb());
    sand += (.045+.42*wet)*image*(.65+.24*grit.b);
    sand += vec3(.493,.481,.442)*shine*wet*sheen;
    sand *= 1.-.55*smoothstep(.0,.16,-bank);
    sand = max(sand,vec3(.011,.018,.022));
    float edge = smoothstep(-.069,.0,d);
    vec3 bed = mix(sand,sea,edge*(.42+.58*smoothstep(.04,1.7,d)));
    float ridge = gaussian((d-.058)*23.);
    float curl = smoothstep(-.018,.04,d)*exp(-max(0.,d)*1.26);
    vec3 bubbles = texture2D(uWeather,film*16.+.22*salt.rg).rgb-.5;
    float froth = lace.b+.81*salt.r+.76*lace.r+.44*ripple.g+.54*bubbles.b;
    float pores = smoothstep(-.043,.227,froth);
    float spray = smoothstep(-.06,.061,d)*gaussian((d-.23)*2.03)*(.21+.91*pores);
    float receding = gaussian((d+.31+.14*lace.r+.14*sin(phase))*23.)*smoothstep(.01,.36,froth);
    float wash = curl*(.21+.8*pores)+.81*ridge+spray+.56*receding;
    float line = d-1.92-.49*sin(phase-.8)+.44*lace.g;
    wash += gaussian(line*4.9)*(.09+.86*pores)*(.64+.46*sin(phase-.5));
    float foam = texture2D(uWeather,film*35.+.22*bubbles.rg).r;
    wash *= .55+.42*salt.b+.21*lace.g+.67*bubbles.r;
    wash *= .39+.83*smoothstep(.26,.64,foam+.26*bubbles.g);
    vec3 milk = mix(vec3(.649,.718,.757),vec3(.99,.981,.918),uDay);
    milk += vec3(.39,.342,.267)*shine;
    return mix(bed,milk,min(.96,wash)*smoothstep(.048,.148,depth));
  }
`;
