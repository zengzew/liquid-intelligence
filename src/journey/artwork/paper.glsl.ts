// Each leaf unfolds about the binding. The profiles share one mesh and one
// draw call, including the cover. The printed side is lit at grazing angles.
export const paperVertex = /* glsl */ `
  uniform float uTime;
  uniform float uOpen;
  attribute float leaf;
  varying vec3 vPoint;
  varying vec2 vUv;
  varying float vLeaf;

  void main() {
    vUv = uv;
    vLeaf = leaf;
    float side = sign(leaf);
    float layer = abs(leaf) / 14.0;
    float page = max(0.0, (abs(leaf) - 1.0) / 13.0);
    float u = uv.x;
    float v = uv.y - 0.5;
    float edge = page * page;
    float wing = sin(uTime * 0.77 + side * 1.4 + layer * 2.8 + v * 1.6);
    float lift = 0.08 + 0.20 * page + 0.64 * edge * edge +
                 edge * (0.088 * wing + 0.29 * uOpen);
    float bend = lift + (0.48 + 0.45 * page) * cos(u * 3.56) + 0.11 * v;
    float x = u * (1.0 - 0.32 * lift * lift) + 0.045 * sin(3.14159 * u);
    float y = u * lift + sin(u * 3.78) * (0.12 + 0.083 * page);
    y += (1.0 - cos(u * 5.4)) * 0.023 * page + 0.089 * layer;
    y += v * (0.063 * sin(u * 4.0 + side) + 0.042 * wing * u) + 0.035 * u * bend;
    float z = v * (1.25 - 0.083 * page) + 0.08 * sin(u * 2.4 + side) * page;
    if (abs(leaf) < 1.5) { x *= 1.037; z *= 1.04; }
    vPoint = vec3(side * (x + 0.008), y + 0.014, z);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(vPoint, 1.0);
  }
`;

export const paperFragment = /* glsl */ `
  uniform float uDay;
  uniform float uTime;
  varying vec3 vPoint;
  varying vec2 vUv;
  varying float vLeaf;
  #include <common>
  void main() {
    vec3 normal = normalize(cross(dFdx(vPoint), dFdy(vPoint)));
    float idx = abs(vLeaf);
    float page = idx / 14.0;
    float cover = 1.0 - step(1.5, idx);
    float sheen = abs(dot(normal, normalize(vec3(-0.7, 0.46, 0.42))));
    float shading = 0.38 + 0.32 * sheen + 0.3 * vUv.x;
    float seam = smoothstep(0.0, 0.22, vUv.x);
    vec3 shadow = mix(vec3(0.015, 0.082, 0.128), vec3(0.13, 0.21, 0.235), uDay);
    vec3 paper = mix(vec3(0.75, 0.935, 0.99), vec3(1.00, 0.949, 0.798), uDay);
    vec3 gilt = mix(vec3(1.0, 0.839, 0.53), vec3(0.71, 0.42, 0.142), uDay);
    float occlusion = 0.68 + 0.32 * sin(page * 19.73 + 1.23);
    float glow = (0.16 + 0.84 * page) * (0.34 + 0.66 * seam) * shading;
    vec3 color = mix(shadow, paper, glow * mix(occlusion, 1.0, step(13.5, idx)));
    float shine = sin(15.0 * vUv.x + uTime * 0.53 + 4.0 * page + vUv.y);
    color += paper * vec3(0.118, 0.09, 0.057) * (shine + 0.62) * sheen;
    color = mix(color, shadow, cover * 0.85);
    vec2 fringe = min(vUv, 1.0 - vUv) / max(fwidth(vUv), 0.00005);
    float rim = 1.0 - smoothstep(0.16, 1.15, min(fringe.x, fringe.y));
    color = mix(color, mix(paper, gilt, 0.22 + cover * 0.78), rim * 0.91);
    float lower = smoothstep(0.1, 0.42, page);
    color += gilt * (1.0 - lower) * 0.12;
    // A fine audio trace embossed in the two top leaves.
    float amp = 0.05 + 0.20 * pow(abs(sin(vUv.x * 10.0 + uTime + sign(vLeaf))), 3.0);
    float bars = 1.0 - smoothstep(0.12, 0.26, abs(fract(vUv.x * 34.0) - 0.5));
    float engraving = step(13.5, idx) * smoothstep(0.12, 0.22, vUv.x) *
                       (1.0 - smoothstep(0.84, 0.92, vUv.x)) *
                       (1.0 - smoothstep(amp - 0.02, amp, abs(vUv.y - 0.5))) * bars;
    color = mix(color, mix(paper, shadow, uDay), 0.67 * engraving);
    gl_FragColor = sRGBTransferEOTF(vec4(color, 1.0));
    #include <colorspace_fragment>
  }
`;
