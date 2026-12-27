export const cardVertex = /* glsl */ `
  uniform float uTime;
  uniform float uOpen;
  attribute float leaf;
  varying vec2 vUv;
  varying float vLeaf;

  void main() {
    vUv = uv;
    vLeaf = leaf;
    vec2 p = vec2(uv.x - 0.5, uv.y * 1.475);
    float a = leaf * (0.41 + 0.22 * uOpen) + 0.029 * sin(uTime + leaf * 1.89);
    p = mat2(cos(a), sin(a), -sin(a), cos(a)) * p;
    p.x -= leaf * (0.15 + 0.12 * uOpen);
    p.y += 0.21 + (1.0 - abs(leaf)) * 0.105 + 0.036 * sin(uTime * 1.24 + leaf);
    float z = (0.5 - abs(leaf)) * 0.19 + 0.039 * sin(3.14159 * uv.x) + p.x * leaf * 0.06;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, z, 1.0);
  }
`;

export const cardFragment = /* glsl */ `
  uniform float uDay;
  uniform float uTime;
  varying vec2 vUv;
  varying float vLeaf;

  float line(float d, float width) {
    return 1.0 - smoothstep(width, width + max(fwidth(d), 0.001), abs(d));
  }
  void main() {
    vec2 p = (vUv - 0.5) * vec2(1.0, 1.475);
    vec2 delta = abs(p) - vec2(0.447, 0.685);
    float edge = length(max(delta, vec2(0))) + min(max(delta.x, delta.y), 0.0) - 0.052;
    if (edge > 0.0) discard;
    float front = 1.0 - abs(vLeaf);
    float glint = 0.5 + 0.5 * sin(5.8 * p.x + 4.2 * p.y + uTime * 0.62 + vLeaf * 2.0);
    vec3 gold = mix(vec3(0.71, 0.47, 0.19), vec3(1.0, 0.972, 0.768), glint);
    vec3 ink = mix(vec3(0.017, 0.067, 0.13), vec3(0.045, 0.264, 0.302), glint);
    vec3 silk = mix(vec3(0.29, 0.47, 0.59), vec3(0.84, 0.92, 0.93), glint);
    silk = mix(silk, mix(vec3(0.65, 0.56, 0.43), vec3(1.0, 0.966, 0.814), glint), uDay);
    silk *= 0.85 + 0.15 * smoothstep(0.0, 0.19, p.x * -vLeaf);
    vec3 color = mix(silk, ink, front);
    vec3 metal = mix(mix(ink, gold, 0.76), gold, front);
    float frame = line(edge + 0.045, 0.0025) + line(edge + 0.065, 0.001);
    float border = line(edge + 0.008, 0.009);
    float angle = atan(p.y, p.x);
    float r = length(p);
    float rosette = 0.285 + 0.037 * sin(angle * 8.0);
    float filigree = line(sin(73.0 * (r - rosette)), 0.025) * smoothstep(0.11, 0.42, r);
    float pattern = filigree * (0.75 - 0.36 * front) * step(0.082, -edge);
    color = mix(color, metal, min(1.0, pattern + frame + border));
    // A watchful eye with a moving iris, engraved on the face of the deck.
    float lid = length(vec2(p.x, abs(p.y) + 0.192)) - 0.352;
    float eye = line(lid, 0.008);
    vec2 iris = p - vec2(0.027 * sin(uTime * 0.9), 0.0);
    eye += line(length(iris) - 0.106, 0.005) + 1.0 - smoothstep(0.052, 0.058, length(iris));
    float ray = line(sin(angle * 16.0), 0.038) * step(0.041, lid) *
                (1.0 - smoothstep(0.33, 0.36, r));
    vec2 star = abs(vec2(p.x, abs(p.y) - 0.5));
    float diamond = 1.0 - smoothstep(0.068, 0.079, star.x * 1.64 + star.y);
    color = mix(color, metal, clamp(eye + diamond + ray, 0.0, 1.0));
    color += gold * 0.31 * pow(glint, 11.0) * (0.15 + border + frame);
    gl_FragColor = sRGBTransferEOTF(vec4(color, 1.0));
    #include <colorspace_fragment>
  }
`;
