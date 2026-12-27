import { useEffect, useMemo, useRef } from "react";
import type { MutableRefObject } from "react";
import {
  Environment as ReflectionEnvironment,
  Lightformer,
} from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import {
  BackSide,
  Color,
  DirectionalLight,
  FogExp2,
  HemisphereLight,
  MathUtils,
  Mesh,
  ShaderMaterial,
} from "three";
import type { ExperienceTheme } from "../App";
import atmosphereGlsl from "./atmosphere.glsl";
import type { JourneyProgress } from "./LiquidExperience";

interface EnvironmentProps {
  theme: ExperienceTheme;
  progressRef: MutableRefObject<JourneyProgress>;
}

const NIGHT_BACKGROUND = new Color("#05090b");
const MORNING_BACKGROUND = new Color("#eae4d7");
const NIGHT_SKY = new Color("#65696b");
const MORNING_SKY = new Color("#fff8ea");
const NIGHT_GROUND_LIGHT = new Color("#040708");
const MORNING_GROUND_LIGHT = new Color("#a8afb0");
const NIGHT_KEY_LIGHT = new Color("#d5d6d2");
const MORNING_KEY_LIGHT = new Color("#ead7ba");

const skyBackdropVertexShader = /* glsl */ `
  varying vec3 vSkyDirection;

  void main() {
    vSkyDirection = position;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const skyBackdropFragmentShader = /* glsl */ `
  uniform float uTheme;
  uniform float uTime;
  varying vec3 vSkyDirection;
  ${atmosphereGlsl}

  void main() {
    vec3 ray = normalize(vSkyDirection);
    vec3 color = skyLight(ray, uTheme);
    if (ray.y > 0.0) {
      // Look up into a receding cloud layer. Its upper ridges catch the sun.
      vec2 p = ray.xz / (ray.y + 0.067) * vec2(0.78, 0.53);
      p.x -= uTime * 0.008;
      float drift = terrainNoise(p * 0.84);
      float billow = terrainNoise(p * 1.83 + drift * 1.32);
      float cloud = terrainNoise(p * 4.61 + billow * 1.13);
      float detail = terrainNoise(p * 12.6 + cloud * 1.65);
      float density = drift * 0.39 + billow * 0.32 + cloud * 0.19 + detail * 0.10;
      float vapour = smoothstep(0.44, 0.745, density);
      float light = length(ray.xy - vec2(-0.036, 0.071));
      float depth = smoothstep(0.0, 0.06, ray.y) * exp(-abs(ray.y - 0.105) * 5.6);
      float veil = depth * smoothstep(0.024, 0.165, light);
      vec3 cloudTint = mix(vec3(0.042, 0.093, 0.178), vec3(0.91, 0.802, 0.78), uTheme);
      float edge = exp(-abs(density - 0.555) * 12.0);
      color = mix(color, cloudTint, vapour * veil * 0.64);
      color += mix(vec3(0.105, 0.18, 0.22), vec3(0.43, 0.319, 0.216), uTheme) *
               veil * edge * (0.32 + 0.65 * exp(-light * 3.0));

      vec2 field = ray.xy * 123.0;
      vec2 cell = floor(field);
      float magnitude = grain(cell);
      vec2 centre = vec2(grain(cell + 1.7), grain(cell - 3.5)) * 0.7 + 0.15;
      vec2 star = fract(field) - centre;
      color += vec3(0.77, 0.87, 1.0) * smoothstep(0.985, 1.0, magnitude) *
               exp(-125.0 * dot(star, star)) * smoothstep(0.10, 0.4, ray.y) *
               (1.0 - uTheme) * (1.0 - vapour) * 0.76;
    }
    color += (grain(gl_FragCoord.xy) - 0.5) * 0.013;
    gl_FragColor = sRGBTransferEOTF(vec4(color, 1.0));
    #include <colorspace_fragment>
  }
`;

function SkyBackdrop({ theme }: { theme: ExperienceTheme }) {
  const meshRef = useRef<Mesh>(null);
  const themeValue = useRef(theme === "morning" ? 1 : 0);
  const material = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: {
          uTheme: { value: themeValue.current },
          uTime: { value: 0 },
        },
        vertexShader: skyBackdropVertexShader,
        fragmentShader: skyBackdropFragmentShader,
        depthTest: false,
        depthWrite: false,
        fog: false,
        side: BackSide,
        toneMapped: true,
      }),
    [],
  );

  useEffect(() => () => material.dispose(), [material]);

  const reducedMotion = useMemo(
    () => window.matchMedia("(prefers-reduced-motion: reduce)"),
    [],
  );
  useFrame(({ camera, clock }, delta) => {
    themeValue.current = MathUtils.damp(
      themeValue.current,
      theme === "morning" ? 1 : 0,
      2.5,
      delta,
    );

    const mix = themeValue.current;

    if (meshRef.current) {
      meshRef.current.position.copy(camera.position);
    }

    material.uniforms.uTheme.value = mix;
    if (!reducedMotion.matches) material.uniforms.uTime.value = clock.elapsedTime;
  });

  return (
    <mesh
      ref={meshRef}
      material={material}
      frustumCulled={false}
      renderOrder={-10}
    >
      <sphereGeometry args={[120, 32, 24]} />
    </mesh>
  );
}

function SoftboxEnvironment({ theme }: { theme: ExperienceTheme }) {
  const morning = theme === "morning";

  return (
    <ReflectionEnvironment
      resolution={256}
      frames={2}
      environmentIntensity={morning ? 0.96 : 1.08}
    >
      <color attach="background" args={[morning ? "#8fa0a0" : "#050606"]} />
      <Lightformer
        form="rect"
        color={morning ? "#ffd6a0" : "#e3e7e5"}
        intensity={morning ? 2.6 : 2.75}
        position={[0.8, 9, 27]}
        scale={[1.05, 38]}
        target={[0.2, 0, -28]}
      />
      <Lightformer
        form="rect"
        color={morning ? "#96a5a3" : "#aeb7b8"}
        intensity={morning ? 0.6 : 0.52}
        position={[-12, 6.5, 12]}
        scale={[2.4, 18]}
        target={[-2.5, 0, -35]}
      />
    </ReflectionEnvironment>
  );
}

export default function Environment({
  theme,
  progressRef,
}: EnvironmentProps) {
  const { scene } = useThree();
  const hemisphereRef = useRef<HemisphereLight>(null);
  const keyLightRef = useRef<DirectionalLight>(null);
  const themeValue = useRef(theme === "morning" ? 1 : 0);
  const targetColor = useMemo(() => new Color(), []);

  useEffect(() => {
    const background = (
      theme === "morning" ? MORNING_BACKGROUND : NIGHT_BACKGROUND
    ).clone();
    const fog = new FogExp2(background, theme === "morning" ? 0.0055 : 0.0115);

    scene.background = background;
    scene.fog = fog;

    return () => {
      scene.fog = null;
    };
  }, [scene]);

  useFrame((_, delta) => {
    themeValue.current = MathUtils.damp(
      themeValue.current,
      theme === "morning" ? 1 : 0,
      2.5,
      delta,
    );

    const mix = themeValue.current;
    const progress = progressRef.current.current;
    targetColor.copy(NIGHT_BACKGROUND).lerp(MORNING_BACKGROUND, mix);

    if (scene.background instanceof Color) {
      scene.background.copy(targetColor);
    }

    if (scene.fog instanceof FogExp2) {
      scene.fog.color.copy(targetColor);
      scene.fog.density =
        MathUtils.lerp(0.0115, 0.0055, mix) *
        MathUtils.lerp(1, 0.82, progress);
    }

    scene.environmentIntensity =
      MathUtils.lerp(1.16, 1.02, mix) *
      MathUtils.lerp(0.94, 1.08, progress);

    if (hemisphereRef.current) {
      hemisphereRef.current.color.copy(NIGHT_SKY).lerp(MORNING_SKY, mix);
      hemisphereRef.current.groundColor
        .copy(NIGHT_GROUND_LIGHT)
        .lerp(MORNING_GROUND_LIGHT, mix);
      hemisphereRef.current.intensity = MathUtils.lerp(0.3, 0.62, mix);
    }

    if (keyLightRef.current) {
      keyLightRef.current.color
        .copy(NIGHT_KEY_LIGHT)
        .lerp(MORNING_KEY_LIGHT, mix);
      keyLightRef.current.intensity =
        MathUtils.lerp(1.18, 1.58, mix) *
        MathUtils.lerp(0.96, 1.08, progress);
    }
  });

  return (
    <>
      <SoftboxEnvironment key={theme} theme={theme} />
      <SkyBackdrop theme={theme} />

      <hemisphereLight ref={hemisphereRef} args={["#65696b", "#010202", 0.18]} />
      <directionalLight
        ref={keyLightRef}
        color="#d5d6d2"
        intensity={1.15}
        position={[-8, 14, 5]}
      />
    </>
  );
}
