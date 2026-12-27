import atmosphereGlsl from "../../experience/atmosphere.glsl";

// Metres in the running current meet world-space wavelets out at sea.
// Keeping the fine waves in world space avoids stretching them at the mouth.
const waterLightGlsl = /* glsl */ `
  ${atmosphereGlsl}

  uniform vec4 uImpact;
  vec2 impactSlope(vec2 position, float time) {
    float age = time - uImpact.w;
    if (age < 0.0 || age > 2.25) return vec2(0.0);
    vec2 offset = (position - uImpact.xy) / uImpact.z;
    float radius = length(offset);
    float phase = radius - age * 2.4;
    float wave = sin(phase * 15.0) * exp(-phase * phase * 2.4);
    return 0.26 * offset / max(radius, 0.001) * wave *
           smoothstep(0.0, 0.095, age) * (1.0 - smoothstep(0.0, 2.25, age));
  }

  vec2 waterSlope(sampler2D normals, vec2 p, float time) {
    vec2 drift = vec2(0.0, time);
    // Cross winds break up the normal texture's repeat on the open sea.
    p += vec2(0.37, 0.19) * sin(p.yx * vec2(0.92, 0.68) + p.xy * 0.48)
       + vec2(0.15, 0.08) * sin(p.yx * vec2(1.3, 1.6) - time * 0.17);
    vec2 swell = texture2D(normals, p * vec2(0.18, 0.27) - drift * 0.062).rg - 0.5;
    vec2 chop = texture2D(normals,
      p * vec2(0.47, 1.17) + swell * 0.19 - drift * 0.23).rg - 0.5;
    vec2 ripple = texture2D(normals,
      p * vec2(1.27, 3.14) + chop * 0.28 - drift * 0.43).rg - 0.5;
    vec2 capillary = texture2D(normals,
      p * vec2(3.74, 8.2) - ripple * 0.17 - drift * 0.91).rg - 0.5;
    return swell * 0.62 + chop * 0.72 + ripple * 0.56 + capillary * 0.46;
  }

  vec3 waterLight(vec3 ray, vec2 slope, vec2 p, float across, float sea,
                  float time, float day) {
    float edge = abs(across);
    float overhead = smoothstep(0.26, 0.82, -ray.y);
    float eddy = terrainNoise(p * vec2(1.52, 0.58) - vec2(0.0, time * 0.24));
    vec2 current = p * mix(vec2(2.6, 4.0), vec2(6.5, 1.1), overhead);
    current.y -= time * 0.28;
    float depth = terrainNoise(current + slope * 2.0 + eddy * 3.0);
    float froth = terrainNoise(3.6 * current + slope * 4.0 + depth * 1.5);
    float shallows = smoothstep(0.34, 1.06, edge + 0.46 * (depth - 0.5));
    vec3 ink = mix(vec3(0.01, 0.071, 0.141), vec3(0.019, 0.186, 0.261), day);
    vec3 jade = mix(vec3(0.039, 0.463, 0.498), vec3(0.203, 0.664, 0.627), day);
    float scatter = (0.06 + shallows * 0.51 + eddy * 0.52 + depth * 0.24) * (1.0 - sea);
    vec3 water = mix(ink, jade, scatter);
    vec3 normal = normalize(vec3(slope.x * 0.67, 1.0, slope.y));
    vec3 reflected = reflect(ray, normal);
    float fresnel = pow(1.0 - clamp(dot(-ray, normal), 0.0, 1.0), 3.0);
    float lit = smoothstep(-0.12, 0.04, reflected.y);
    // The disc is resolved by the narrow flash term below. The rest of
    // the reflection samples the diffuse sky, even at subpixel wavelengths.
    vec3 sky = skyRadiance(reflected, day);
    water = mix(water, sky, lit * (0.16 + fresnel * 0.74) * (1.0 - overhead));

    // Look into the mineral streambed from above. At grazing angles the
    // broken reflection of the low sun or moon takes over.
    float shaft = exp(-abs(across - 0.16 - 0.47 * (eddy - 0.5)) * 1.65);
    float caustic = smoothstep(0.46, 0.82, 0.65 * depth + 0.35 * froth + slope.x * 1.7);
    float ripple = smoothstep(0.02, 0.18, slope.y + slope.x * 0.32);
    vec3 ice = mix(vec3(0.63, 0.89, 1.0), vec3(1.0, 0.99, 0.83), day);
    water += ice * (caustic * 0.09 + ripple * 0.56 + 0.04) *
             (0.39 + shaft * 0.7) * (1.0 - sea);
    water *= 1.0 - 0.52 * smoothstep(0.84, 1.02, edge + slope.x * 0.24);
    float crest = smoothstep(0.117, 0.208, slope.y + 0.53 * slope.x);
    float shoal = smoothstep(0.62, 0.99, edge + 0.23 * (depth - 0.5));
    float lace = smoothstep(0.58, 0.84, froth + slope.y * 1.8);
    water += ice * shoal * lace * (0.18 + 0.3 * overhead) * (1.0 - sea);
    water += ice * crest * (0.17 + 0.8 * shaft) * (1.0 - sea);

    // A shallow patch in the first bend catches a pool of shifting light.
    float source = exp(-0.17 * (p.y - 1.4) * (p.y - 1.4));
    float sunlit = smoothstep(0.03, 0.16, slope.x - slope.y * 0.62 + froth * 0.061);
    water += ice * (sunlit * 0.52 + 0.11) * source * shaft * overhead;

    float azimuth = ray.x + 0.036;
    float path = exp(-azimuth * azimuth * 92.0);
    float horizon = reflected.y - 0.071;
    float valleyLight = smoothstep(0.22, 0.42, -ray.y) * (1.0 - overhead) * (1.0 - sea);
    float glimmer = exp(-abs(horizon - 0.31) * 19.0);
    water += lightColor(day) * shaft * valleyLight * (0.12 + 0.77 * glimmer);
    float flash = exp(-horizon * horizon * 840.0);
    float reflection = exp(-abs(horizon) * 10.0);
    water += lightColor(day) * path * (0.014 + flash * 0.65 + crest * 0.29 + reflection * 0.138) * (1.0 - overhead);
    float swell = smoothstep(0.05, 0.17, slope.y + slope.x * 0.13);
    water += mix(vec3(0.14, 0.34, 0.42), vec3(0.74, 0.92, 0.95), day) *
             swell * sea * (0.08 + 0.17 * depth);
    return water;
  }
`;

export default waterLightGlsl;
