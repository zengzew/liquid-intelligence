import oceanTransitionGlsl from "./oceanTransition.glsl";

const flowDetailsFragmentShader = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform float uReveal;
  uniform float uProgress;
  uniform float uTheme;
  uniform float uFlowDirection;
  uniform float uFlowEnergy;
  uniform float uFlowPhase;

  varying float vAcross;
  varying float vLongitudinal;

  #include <fog_pars_fragment>
  ${oceanTransitionGlsl}

  float hash21(vec2 value) {
    value = fract(value * vec2(123.34, 456.21));
    value += dot(value, value + 45.32);
    return fract(value.x * value.y);
  }

  float noise21(vec2 value) {
    vec2 index = floor(value);
    vec2 fraction = fract(value);
    fraction = fraction * fraction * (3.0 - 2.0 * fraction);

    float a = hash21(index);
    float b = hash21(index + vec2(1.0, 0.0));
    float c = hash21(index + vec2(0.0, 1.0));
    float d = hash21(index + vec2(1.0, 1.0));

    return mix(mix(a, b, fraction.x), mix(c, d, fraction.x), fraction.y);
  }

  float fbm(vec2 value) {
    float result = 0.0;
    float amplitude = 0.5;

    for (int octave = 0; octave < 3; octave++) {
      result += amplitude * noise21(value);
      value = value * 2.04 + vec2(11.7, 7.9);
      amplitude *= 0.5;
    }

    return result;
  }

  float travellingCurrent(
    float lane,
    float laneWidth,
    float cycles,
    float speed,
    float phaseOffset
  ) {
    float laneCenter =
      lane +
      sin(
        vLongitudinal * (17.0 + cycles) -
        uTime * 0.19 +
        phaseOffset * 2.7
      ) *
      (0.035 + laneWidth * 0.16);
    float laneMask = exp(
      -pow((vAcross - laneCenter) / laneWidth, 2.0)
    );
    float travel = fract(
      vLongitudinal * cycles -
      uTime * speed -
      uFlowPhase * 0.38 +
      phaseOffset
    );
    float head = smoothstep(0.02, 0.16, travel);
    float tail = 1.0 - smoothstep(0.42, 0.88, travel);
    float breakup = smoothstep(
      0.36,
      0.72,
      noise21(vec2(
        vLongitudinal * 31.0 - uTime * 0.32 + phaseOffset * 11.0,
        vAcross * 6.0 + phaseOffset
      ))
    );

    return laneMask * head * tail * mix(0.36, 1.0, breakup);
  }

  void main() {
    float movingNoise = fbm(vec2(
      vLongitudinal * 12.0 -
        uTime * 0.22 -
        uFlowPhase * 0.3,
      vAcross * 2.1 +
        uTime * 0.018 +
        uFlowDirection * uFlowEnergy * 0.16
    ));
    float drift =
      sin(
        vLongitudinal * 16.0 -
        uTime * 0.27 -
        uFlowPhase * 0.45
      ) * 0.055 +
      (movingNoise - 0.5) * 0.25;
    float streamCoordinate = vAcross + drift;
    float mainFilaments = pow(
      0.5 +
        0.5 *
          sin(
            streamCoordinate * 22.0 +
            movingNoise * 5.8 +
            vLongitudinal * 1.3
          ),
      26.0
    );
    float fineFilaments = pow(
      0.5 +
        0.5 *
          sin(
            streamCoordinate * 35.0 -
            movingNoise * 4.6 -
            vLongitudinal * 2.2
          ),
      32.0
    );
    float segmentNoise = fbm(vec2(
      vLongitudinal * 29.0 -
        uTime * 0.2 -
        uFlowPhase * 0.72,
      streamCoordinate * 3.1
    ));
    float broken = smoothstep(0.47, 0.68, segmentNoise);
    float secondaryBreak = smoothstep(
      0.55,
      0.74,
      noise21(vec2(
        vLongitudinal * 21.0 -
          uTime * 0.13 -
          uFlowPhase * 0.52,
        streamCoordinate * 4.7
      ))
    );
    float longitudinalBreak = smoothstep(
      0.58,
      0.8,
      noise21(vec2(
        vLongitudinal * 47.0 -
          uTime * 0.18 -
          uFlowPhase * 0.84,
        streamCoordinate * 7.1
      ))
    );
    float fineBreak = smoothstep(
      0.56,
      0.78,
      noise21(vec2(
        vLongitudinal * 61.0 +
          uTime * 0.11 +
          uFlowPhase * 0.35,
        streamCoordinate * 9.3 + 0.37
      ))
    );
    float softCurrent =
      exp(-pow((streamCoordinate - 0.16) / 0.24, 2.0)) *
      smoothstep(
        0.36,
        0.64,
        fbm(vec2(
          vLongitudinal * 6.4 -
            uTime * 0.13 -
            uFlowPhase * 0.18,
          streamCoordinate * 1.35
        ))
      );
    float downstream = smoothstep(0.04, 0.48, vLongitudinal);
    float movingCurrent =
      travellingCurrent(-0.42, 0.16, 5.2, 0.34, 0.17) +
      travellingCurrent(0.08, 0.2, 4.3, 0.28, 0.59) +
      travellingCurrent(0.5, 0.14, 5.8, 0.39, 0.83);
    float currents =
      (
        mainFilaments * broken * longitudinalBreak * 0.5 +
        fineFilaments * secondaryBreak * fineBreak * 0.26 +
        softCurrent * longitudinalBreak * 0.34 +
        movingCurrent * mix(0.34, 0.62, downstream)
      ) *
      mix(0.32, 1.0, downstream) *
      (1.0 + uFlowEnergy * 0.3);

    float edgeDistance = 1.0 - abs(vAcross);
    float edgeBreakup =
      (1.0 - smoothstep(0.015, 0.11, edgeDistance)) *
      smoothstep(
        0.68,
        0.86,
        noise21(vec2(vLongitudinal * 45.0 - uTime * 0.12, vAcross * 5.0))
      );
    float reveal = riverRevealCoverage(
      uReveal,
      uProgress,
      vLongitudinal,
      vAcross
    );
    float alpha =
      (currents * mix(0.34, 0.22, uTheme) +
        edgeBreakup * mix(0.14, 0.095, uTheme)) *
      reveal;
    float oceanBlend = riverToOceanBlend(uProgress, vLongitudinal, uTheme);
    alpha *= mix(1.0, 0.035, oceanBlend);

    if (alpha < 0.008) {
      discard;
    }

    vec3 nightColor = vec3(0.92, 0.92, 0.89);
    vec3 morningColor = vec3(0.16, 0.19, 0.2);
    gl_FragColor = vec4(mix(nightColor, morningColor, uTheme), alpha);

    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

export default flowDetailsFragmentShader;
