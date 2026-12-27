// Display-referred colours shared by the sky and the refracting surface.
export const atmosphere = /* glsl */ `
  uniform vec2 uResolution;
  uniform float uProgress, uDay;

  float gaussian(float a) { return exp(-a * a); }

  vec3 air(vec2 uv) {
    vec3 night = mix(vec3(.008, .037, .066), vec3(.061, .143, .18), .67 * uv.x + .33 * uv.y);
    vec3 morning = mix(vec3(.983, .948, .882), vec3(.71, .827, .836), uv.x * (.55 + .42 * uv.y));
    vec2 lamp = vec2(.72 + .12 * sin(5.4 * uProgress), .68 + .13 * cos(4.9 * uProgress));
    vec2 offset = (uv - lamp) * vec2(5.1, 2.7);
    float glow = exp(-dot(offset, offset));
    float fill = gaussian((uv.y - .11 - .15 * uv.x) * 2.6) * gaussian((uv.x - .55) * 1.75);
    night += vec3(.08, .21, .24) * glow + vec3(.038, .06, .097) * fill;
    morning += vec3(.117, .083, .049) * glow + vec3(.037, .019, -.004) * fill;
    float open = smoothstep(.7, .935, uProgress);
    float shine = gaussian((uv.y - .512) * 5.) * (.34 + .66 * gaussian((uv.x - .64) * 2.65));
    float focus = gaussian((uv.x - .645) * 5.) * gaussian((uv.y - .505) * 12.);
    night += open * (vec3(.24, .31, .36) * shine + vec3(.14, .137, .095) * focus);
    morning += open * (vec3(.138, .066, -.057) * shine + vec3(.032, .012, -.03) * focus);
    return mix(night, morning, uDay);
  }

  float grain() {
    vec3 d = fract(gl_FragCoord.xyx * vec3(.1031, .103, .0973));
    d += dot(d, d.yxz + 33.33);
    return fract((d.x + d.y) * d.z) - .5;
  }
`;

export const skyVertex = /* glsl */ `
  void main() { gl_Position = vec4(position.xy, .99, 1.); }
`;

export const skyFragment = /* glsl */ `
  ${atmosphere}
  void main() {
    gl_FragColor = vec4(air(gl_FragCoord.xy / uResolution) + grain() * .021, 1.);
  }
`;
