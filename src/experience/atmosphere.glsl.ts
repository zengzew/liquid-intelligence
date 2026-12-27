// The mist at the end of the valley and the sky use the same viewing ray.
// Palette values here are display colours. Convert once at the output.
const atmosphereGlsl = /* glsl */ `
  float grain(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }

  float terrainNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(grain(i), grain(i + vec2(1, 0)), f.x),
      mix(grain(i + vec2(0, 1)), grain(i + 1.0), f.x),
      f.y
    );
  }

  vec3 lightColor(float day) {
    return mix(vec3(0.76, 0.91, 1.0), vec3(1.0, 0.782, 0.455), day);
  }

  // A gap in the high bank sends a fan of light across the second bend.
  // Share its bearing on the rock, in the mist, and on the surface.
  float gorgeLight(vec3 ray, float progress) {
    float gorge = smoothstep(0.09, 0.22, progress) * (1.0 - smoothstep(0.22, 0.395, progress));
    float u = (ray.x - ray.y * 0.68 - 0.42) / max(0.55, 0.78 - ray.y);
    float streaks = terrainNoise(vec2(u * 47.0, 5.0)) * 0.37 +
                    terrainNoise(vec2(u * 151.0, 1.0)) * 0.13;
    return gorge * (0.35 * exp(-30.0 * u * u) +
      (0.22 + streaks) * exp(-260.0 * u * u) +
      0.37 * exp(-680.0 * (u + 0.135) * (u + 0.135)));
  }

  vec3 skyRadiance(vec3 ray, float day) {
    float altitude = max(0.0, ray.y);
    float band = exp(-altitude * 5.8);
    vec3 night = mix(vec3(0.009, 0.018, 0.071), vec3(0.183, 0.307, 0.397), band);
    vec3 dawn = mix(vec3(0.269, 0.562, 0.705), vec3(0.985, 0.746, 0.55), band);
    vec3 sky = mix(night, dawn, day);
    sky += mix(vec3(0.029, 0.016, 0.038), vec3(0.093, 0.015, 0.039), day) *
           exp(-abs(altitude - 0.115) * 12.0);
    float radius = length(ray - normalize(vec3(-0.036, 0.071, -1.0)));
    vec3 light = mix(vec3(0.55, 0.75, 0.88), vec3(1.0, 0.66, 0.35), day);
    sky += light * (0.44 - 0.23 * day) * exp(-radius * 5.2);
    sky += light * 0.32 * exp(-radius * 24.0);
    sky += vec3(0.09, 0.054, 0.045) * exp(-abs(ray.y) * 34.0);
    return sky;
  }

  vec3 skyLight(vec3 ray, float day) {
    vec3 sky = skyRadiance(ray, day);
    vec2 disc = (ray - normalize(vec3(-0.036, 0.071, -1.0))).xy / 0.021;
    float radius = length(disc);
    if (radius > 1.04) return sky;
    float maria = 0.7 * terrainNoise(disc * 3.6) + 0.3 * terrainNoise(disc * 11.0);
    vec3 moon = mix(vec3(0.74, 0.815, 0.91), vec3(1.0, 1.0, 0.95), maria + 0.36 * disc.x);
    vec3 sun = mix(vec3(1.0, 0.93, 0.74), vec3(1.0), 0.59 + disc.y * 0.4);
    return mix(sky, mix(moon, sun, day), 1.0 - smoothstep(0.965, 1.035, radius));
  }

  float valleyMist(float range, float progress) {
    float reach = mix(53.0, 117.0, smoothstep(0.16, 0.56, progress));
    return smoothstep(12.0, reach, range);
  }
`;

export default atmosphereGlsl;
