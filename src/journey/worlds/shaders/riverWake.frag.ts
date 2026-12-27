const riverWakeFragmentShader = /* glsl */ `
  uniform vec3 uMorningColor;
  uniform float uMotionScale;
  uniform vec3 uNightColor;
  uniform float uPresence;
  uniform float uTheme;
  uniform float uTime;

  varying vec2 vResonanceUv;

  #include <common>
  #include <fog_pars_fragment>

  // Two voices trace intersecting wakes through the same bend.
  float wake(float x, float y, float phase) {
    float bend = 0.37 * sin(y * 7.4 + 0.6 + phase + uTime * 0.24);
    float d = x - bend + sin(y * 37.0 - uTime + phase) * 0.024;
    float ripples = sin(y * 158.0 - uTime * 2.6 + x * 13.8);
    float filament = 1.0 - smoothstep(0.003, 0.028 + fwidth(d), abs(d + ripples * 0.012));
    float wash = exp(-d * d * 39.0);
    float broken = sin(x * 11.0 + y * 41.0 - uTime * 0.8 + phase + ripples);
    return (0.31 * filament + 0.17 * wash) * (0.33 + 0.67 * smoothstep(-0.3, 0.8, broken));
  }

  void main() {
    float across = vResonanceUv.x * 2.0 - 1.0;
    float slowDrift =
      sin(across * 2.7 + uTime * 0.16) *
      0.008 *
      uMotionScale;
    float bandCoordinate = vResonanceUv.y + slowDrift;
    float bands = wake(across, bandCoordinate, 0.0)
                + wake(across, bandCoordinate, 2.7);
    float edgeFade =
      1.0 - smoothstep(0.64, 0.98, abs(across));
    float lengthFade =
      smoothstep(0.02, 0.13, vResonanceUv.y) *
      (1.0 - smoothstep(0.87, 0.98, vResonanceUv.y));

    vec3 color = mix(uNightColor, uMorningColor, uTheme);
    float alpha =
      uPresence *
      bands *
      edgeFade *
      lengthFade *
      mix(1.0, 0.75, uTheme);

    if (alpha < 0.003) {
      discard;
    }

    gl_FragColor = vec4(color, alpha);

    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

export default riverWakeFragmentShader;
