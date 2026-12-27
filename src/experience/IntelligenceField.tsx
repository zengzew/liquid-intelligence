import { useEffect, useMemo, useRef } from "react";
import type { MutableRefObject } from "react";
import { useFrame } from "@react-three/fiber";
import {
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  DoubleSide,
  MathUtils,
  NormalBlending,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
  Vector3,
} from "three";
import type { ExperienceTheme } from "../App";
import { getRevealFrontier, getRiverHalfWidth } from "../water/riverGeometry";
import type { JourneyProgress } from "./LiquidExperience";

interface IntelligenceFieldProps {
  curve: CatmullRomCurve3;
  progressRef: MutableRefObject<JourneyProgress>;
  theme: ExperienceTheme;
}

const UP = new Vector3(0, 1, 0);

const fieldVertexShader = /* glsl */ `
  uniform float uFlowEnergy;
  uniform float uFlowPhase;
  uniform float uMotionScale;
  uniform float uTime;

  varying vec2 vFieldUv;
  varying vec3 vFieldWorldPosition;

  #include <fog_pars_vertex>

  void main() {
    vFieldUv = uv;

    vec3 transformed = position;
    float bankBreath =
      sin(
        uv.y * 31.0 -
        uTime * 0.12 -
        uFlowPhase * 0.48 +
        uv.x * (5.0 + uFlowEnergy * 1.4)
      ) *
      sin(uv.y * 13.0 - uTime * 0.045) *
      (0.006 + uFlowEnergy * 0.013) *
      (1.0 - uv.x) *
      uMotionScale;
    transformed.y += bankBreath;

    vec4 worldPosition = modelMatrix * vec4(transformed, 1.0);
    vFieldWorldPosition = worldPosition.xyz;

    vec4 mvPosition = viewMatrix * worldPosition;
    gl_Position = projectionMatrix * mvPosition;

    #include <fog_vertex>
  }
`;

const fieldFragmentShader = /* glsl */ `
  uniform float uFlowEnergy;
  uniform float uFlowPhase;
  uniform float uMotionScale;
  uniform float uPresence;
  uniform float uReveal;
  uniform float uTheme;
  uniform float uTime;

  varying vec2 vFieldUv;
  varying vec3 vFieldWorldPosition;

  #include <common>
  #include <fog_pars_fragment>

  float fieldHash21(vec2 value) {
    value = fract(value * vec2(123.34, 456.21));
    value += dot(value, value + 45.32);
    return fract(value.x * value.y);
  }

  float fieldNoise21(vec2 value) {
    vec2 index = floor(value);
    vec2 fraction = fract(value);
    fraction = fraction * fraction * (3.0 - 2.0 * fraction);

    float a = fieldHash21(index);
    float b = fieldHash21(index + vec2(1.0, 0.0));
    float c = fieldHash21(index + vec2(0.0, 1.0));
    float d = fieldHash21(index + vec2(1.0, 1.0));

    return mix(mix(a, b, fraction.x), mix(c, d, fraction.x), fraction.y);
  }

  void main() {
    float bankDistance = vFieldUv.x;
    float longitudinal = vFieldUv.y;
    float outerFade = 1.0 - smoothstep(0.62, 1.0, bankDistance);
    float innerFade = smoothstep(0.0, 0.055, bankDistance);
    float endFade = 1.0 - smoothstep(0.78, 0.985, longitudinal);
    float revealMask =
      1.0 -
      smoothstep(
        clamp(uReveal - 0.055, 0.0, 1.0),
        clamp(uReveal + 0.025, 0.001, 1.05),
        longitudinal
      );
    float fieldMask =
      innerFade *
      outerFade *
      endFade *
      revealMask *
      uPresence;

    float slowWarp =
      sin(longitudinal * 19.0 + bankDistance * 4.3) * 0.055 +
      sin(longitudinal * 43.0 - bankDistance * 7.0) * 0.022 +
      (fieldNoise21(vec2(longitudinal * 17.0, bankDistance * 5.0)) - 0.5) *
        0.085;
    float currentCoordinate = bankDistance + slowWarp;

    float contourA = pow(
      0.5 + 0.5 * sin(currentCoordinate * 42.0 + longitudinal * 6.0),
      22.0
    );
    float contourB = pow(
      0.5 +
        0.5 *
          sin(
            currentCoordinate * 71.0 -
            longitudinal * 9.0 +
            sin(longitudinal * 27.0) * 1.4
          ),
      30.0
    );
    float contourBreak = smoothstep(
      0.42,
      0.76,
      fieldNoise21(vec2(longitudinal * 58.0, currentCoordinate * 11.0))
    );
    float contours =
      contourA * (0.34 + contourBreak * 0.66) +
      contourB * contourBreak * 0.42;

    float bridge = pow(
      0.5 +
        0.5 *
          sin(
            longitudinal * 63.0 +
            sin(currentCoordinate * 8.0 + longitudinal * 12.0) * 1.7
          ),
      34.0
    );
    bridge *=
      smoothstep(
        0.54,
        0.82,
        fieldNoise21(vec2(longitudinal * 31.0, currentCoordinate * 13.0))
      ) *
      smoothstep(0.08, 0.35, bankDistance) *
      (1.0 - smoothstep(0.58, 0.9, bankDistance));

    float signalPhase =
      longitudinal * 138.0 -
      uTime * 0.12 -
      uFlowPhase * 5.8 +
      currentCoordinate * 14.0;
    float signal = smoothstep(0.82, 0.985, sin(signalPhase) * 0.5 + 0.5);
    signal *= contourA * contourBreak;

    float bankAura =
      exp(-bankDistance * 8.4) *
      (
        0.58 +
        0.42 *
          sin(longitudinal * 73.0 - uTime * 0.15) *
          sin(longitudinal * 29.0 + 0.8)
      );
    float basinGrain =
      fieldNoise21(vFieldWorldPosition.xz * 0.9 + longitudinal * 3.0);

    vec3 nightBasin = vec3(0.028, 0.075, 0.073);
    vec3 morningBasin = vec3(0.64, 0.61, 0.54);
    vec3 nightCurrent = vec3(0.48, 0.72, 0.68);
    vec3 morningCurrent = vec3(0.25, 0.31, 0.29);
    vec3 basinColor = mix(nightBasin, morningBasin, uTheme);
    vec3 currentColor = mix(nightCurrent, morningCurrent, uTheme);
    float currentWeight = clamp(
      contours * mix(0.66, 0.46, uTheme) +
      bridge * mix(0.52, 0.34, uTheme) +
      signal *
        mix(0.92, 0.54, uTheme) *
        (0.42 + uFlowEnergy * 0.92) +
      bankAura * mix(0.28, 0.16, uTheme),
      0.0,
      1.0
    );
    vec3 color = mix(
      basinColor,
      currentColor,
      currentWeight
    );
    vec3 fieldNormal = normalize(
      cross(
        dFdx(vFieldWorldPosition),
        dFdy(vFieldWorldPosition)
      )
    );
    if (!gl_FrontFacing) {
      fieldNormal *= -1.0;
    }
    vec3 reliefLightDirection = normalize(vec3(-0.42, 0.82, 0.36));
    float reliefLight = clamp(
      dot(fieldNormal, reliefLightDirection) * 0.5 + 0.5,
      0.0,
      1.0
    );
    float grazingRelief = pow(
      1.0 - clamp(abs(fieldNormal.y), 0.0, 1.0),
      1.4
    );
    color *= mix(
      mix(0.62, 0.78, uTheme),
      mix(1.22, 1.08, uTheme),
      reliefLight
    );
    color = mix(
      color,
      currentColor,
      grazingRelief * mix(0.14, 0.07, uTheme)
    );
    color +=
      (basinGrain - 0.5) *
      mix(0.018, 0.012, uTheme);

    float alpha =
      fieldMask *
      (
        mix(0.12, 0.07, uTheme) +
        contours * mix(0.22, 0.12, uTheme) +
        bridge * mix(0.13, 0.075, uTheme) +
        signal *
          mix(0.34, 0.16, uTheme) *
          (0.38 + uFlowEnergy) +
        bankAura * mix(0.18, 0.1, uTheme) +
        grazingRelief * mix(0.065, 0.032, uTheme)
      );

    if (alpha < 0.004) {
      discard;
    }

    gl_FragColor = vec4(color, alpha);

    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

function smootherStep(value: number) {
  const clamped = Math.min(1, Math.max(0, value));
  return clamped * clamped * clamped * (clamped * (clamped * 6 - 15) + 10);
}

function createFieldBankGeometry(
  curve: CatmullRomCurve3,
  side: -1 | 1,
  longitudinalSegments = 300,
  crossSegments = 18,
) {
  const geometry = new BufferGeometry();
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const center = new Vector3();
  const tangent = new Vector3();
  const lateral = new Vector3();
  const vertex = new Vector3();

  for (let row = 0; row <= longitudinalSegments; row += 1) {
    const progress = row / longitudinalSegments;
    curve.getPointAt(progress, center);
    curve.getTangentAt(progress, tangent).normalize();
    lateral.crossVectors(UP, tangent).normalize();

    const riverHalfWidth = getRiverHalfWidth(progress);
    const downstream = smootherStep(progress);
    const bankMargin =
      MathUtils.lerp(2.7, 8.8, downstream) *
      (1 + Math.sin(progress * 17.0 + side * 1.7) * 0.08);
    const innerEdge =
      riverHalfWidth *
        (1.035 + Math.sin(progress * 41.0 + side * 0.8) * 0.018) +
      0.018;

    for (let column = 0; column <= crossSegments; column += 1) {
      const across = column / crossSegments;
      const easedAcross = smootherStep(across);
      const offset = side * (innerEdge + bankMargin * easedAcross);
      const basinDepth =
        0.055 +
        easedAcross * MathUtils.lerp(0.12, 0.52, downstream) +
        Math.sin(progress * 22.0 + across * 4.0 + side) *
          0.024 *
          Math.sin(across * Math.PI);
      const bankLift =
        Math.sin(progress * 9.0 + side * 1.4) *
        Math.sin(across * Math.PI) *
        MathUtils.lerp(0.045, 0.13, downstream);

      vertex
        .copy(center)
        .addScaledVector(lateral, offset)
        .addScaledVector(UP, bankLift - basinDepth);

      positions.push(vertex.x, vertex.y, vertex.z);
      uvs.push(across, progress);
    }
  }

  const rowSize = crossSegments + 1;

  for (let row = 0; row < longitudinalSegments; row += 1) {
    for (let column = 0; column < crossSegments; column += 1) {
      const current = row * rowSize + column;
      const next = current + rowSize;

      if (side < 0) {
        indices.push(current, next, current + 1);
        indices.push(next, next + 1, current + 1);
      } else {
        indices.push(current, current + 1, next);
        indices.push(next, current + 1, next + 1);
      }
    }
  }

  geometry.setAttribute(
    "position",
    new BufferAttribute(new Float32Array(positions), 3),
  );
  geometry.setAttribute("uv", new BufferAttribute(new Float32Array(uvs), 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();

  return geometry;
}

function createFieldMaterial() {
  return new ShaderMaterial({
    uniforms: {
      ...UniformsUtils.clone(UniformsLib.fog),
      uFlowEnergy: { value: 0 },
      uFlowPhase: { value: 0 },
      uMotionScale: { value: 1 },
      uPresence: { value: 1 },
      uReveal: { value: 0 },
      uTheme: { value: 0 },
      uTime: { value: 0 },
    },
    vertexShader: fieldVertexShader,
    fragmentShader: fieldFragmentShader,
    blending: NormalBlending,
    depthTest: true,
    depthWrite: false,
    fog: true,
    side: DoubleSide,
    toneMapped: true,
    transparent: true,
  });
}

export default function IntelligenceField({
  curve,
  progressRef,
  theme,
}: IntelligenceFieldProps) {
  const themeMix = useRef(theme === "morning" ? 1 : 0);
  const fieldMotion = useRef({
    energy: 0,
    phase: 0,
    velocity: 0,
  });
  const reducedMotion = useRef(
    window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const leftGeometry = useMemo(() => createFieldBankGeometry(curve, -1), [curve]);
  const rightGeometry = useMemo(() => createFieldBankGeometry(curve, 1), [curve]);
  const material = useMemo(createFieldMaterial, []);

  useEffect(() => {
    const motionPreference = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    );
    const updateMotionPreference = () => {
      reducedMotion.current = motionPreference.matches;
    };

    document.documentElement.dataset.intelligenceField = "flow-basin-v1";
    motionPreference.addEventListener("change", updateMotionPreference);

    return () => {
      motionPreference.removeEventListener("change", updateMotionPreference);
      delete document.documentElement.dataset.intelligenceField;
      leftGeometry.dispose();
      rightGeometry.dispose();
      material.dispose();
    };
  }, [leftGeometry, material, rightGeometry]);

  useFrame(({ clock }, delta) => {
    const progress = progressRef.current.current;
    const motion = fieldMotion.current;
    const rawVelocity = reducedMotion.current
      ? 0
      : MathUtils.clamp(progressRef.current.velocity, -2.6, 2.6);
    const isAccelerating =
      Math.abs(rawVelocity) > Math.abs(motion.velocity) ||
      Math.sign(rawVelocity) !== Math.sign(motion.velocity);
    motion.velocity = MathUtils.damp(
      motion.velocity,
      rawVelocity,
      isAccelerating ? 11 : 2.2,
      delta,
    );
    const energyTarget = MathUtils.clamp(Math.abs(motion.velocity) * 0.92, 0, 1);
    motion.energy = MathUtils.damp(
      motion.energy,
      energyTarget,
      energyTarget > motion.energy ? 8.2 : 1.6,
      delta,
    );
    motion.phase += motion.velocity * delta * 1.35;
    const targetTheme = theme === "morning" ? 1 : 0;
    themeMix.current = reducedMotion.current
      ? targetTheme
      : MathUtils.damp(themeMix.current, targetTheme, 2.8, delta);

    material.uniforms.uFlowEnergy.value = motion.energy;
    material.uniforms.uFlowPhase.value = motion.phase;
    material.uniforms.uMotionScale.value = reducedMotion.current ? 0 : 1;
    material.uniforms.uPresence.value =
      1 - MathUtils.smoothstep(progress, 0.76, 0.96);
    material.uniforms.uReveal.value = getRevealFrontier(progress);
    material.uniforms.uTheme.value = themeMix.current;
    material.uniforms.uTime.value = reducedMotion.current
      ? 0
      : clock.elapsedTime;
  });

  return (
    <group>
      <mesh
        geometry={leftGeometry}
        material={material}
        frustumCulled={false}
        renderOrder={0}
      />
      <mesh
        geometry={rightGeometry}
        material={material}
        frustumCulled={false}
        renderOrder={0}
      />
    </group>
  );
}
