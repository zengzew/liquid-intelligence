import { useLayoutEffect, useMemo, useRef, type MutableRefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import {
  DoubleSide,
  MathUtils,
  PerspectiveCamera,
  Vector2,
  Vector3,
  type Mesh,
} from "three";
import type { ExperienceTheme } from "../App";
import type { JourneyProgress } from "./LiquidExperience";
import { skyFragment, skyVertex } from "../water/fluid/atmosphere";
import { createWeatherMap } from "../water/fluid/weather";
import { useLandscape } from "../water/fluid/landscape";
import { rockVertex, rockFragment } from "../water/fluid/headland";

interface LandscapeProps {
  theme: ExperienceTheme;
  reading: boolean;
  progressRef: MutableRefObject<JourneyProgress>;
}

const fieldOfView = 16;
const distance = 0.5 / Math.tan(MathUtils.degToRad(fieldOfView / 2));
const summitSpin = 0.007; // radians per second
const { damp, lerp, smoothstep } = MathUtils;

// One disc throughout the shot. Radius is in frame heights and only grows
// with travel. Making room for expanded copy changes its position, never its size.
function frameMoon(
  disc: Vector3,
  progress: number,
  aspect: number,
  height: number,
  reading: number,
) {
  const stacked = 1 - smoothstep(aspect, 1.09, 1.11);
  const compact = 1 - smoothstep(height, 555, 849);
  const valley = smoothstep(progress, 0, 0.51);
  const climb = smoothstep(progress, 0.42, 1);
  const desert = Math.min(0.293, 0.36 * aspect);
  const summit = lerp(
    Math.min(0.593, 0.335 * aspect),
    Math.min(0.338, 0.584 * aspect),
    stacked,
  );
  const radius = lerp(Math.min(0.108, 0.16 * aspect), desert, valley)
    + (summit - desert) * climb;
  const ceiling = 0.675 - 0.09 * reading - compact * (0.054 + 0.05 * reading);
  const approach = lerp(0.088, -0.053, valley);
  const x = lerp(0.676 + stacked * approach, 0.748 - 0.178 * stacked, climb);
  const y = lerp(0.35 + 0.045 * stacked, 0.30 - 0.052 * stacked, valley);
  disc.set(x, lerp(y, lerp(0.525, ceiling - summit, stacked), climb), radius);

  // Match the apparent motion of the maria at the summit, even when
  // the moon is small and only the upper hemisphere clears the hills.
  return summitSpin * (summit / radius);
}

export default function LunarLandscape({ theme, progressRef, reading }: LandscapeProps) {
  const shelf = useRef<Mesh>(null);
  const narrowFrame = useThree(({ size }) => size.width <= 700);
  const motion = useMemo(
    () => window.matchMedia("(prefers-reduced-motion: reduce)"),
    [],
  );
  const hover = useMemo(
    () => window.matchMedia("(hover: hover) and (pointer: fine)"),
    [],
  );
  const landscape = useLandscape(motion);
  const uniforms = useMemo(
    () => ({
      ...landscape,
      uResolution: { value: new Vector2() },
      uHeight: { value: 0 },
      uWeather: { value: createWeatherMap() },
      uEye: { value: new Vector2() },
      uDisc: { value: new Vector3() },
      uMoonAngle: { value: 0 },
      uTime: { value: 0 },
      uDay: { value: 0 },
      uReading: { value: 0 },
      uProgress: { value: 0 },
      uDistance: { value: distance },
    }),
    [landscape],
  );
  const materials = useMemo(
    () => ({
      sky: { uniforms, vertexShader: skyVertex, fragmentShader: skyFragment },
      rock: { uniforms, vertexShader: rockVertex, fragmentShader: rockFragment },
    }),
    [uniforms],
  );
  const first = useRef(true);
  useLayoutEffect(() => () => uniforms.uWeather.value.dispose(), [uniforms]);

  useFrame(({ camera, gl, pointer, size }, delta) => {
    if (!(camera instanceof PerspectiveCamera) || !size.width || !size.height) return;
    const p = progressRef.current.current;
    const dt = Math.min(delta, 0.05);
    const direct = first.current || motion.matches;
    const day = theme === "morning" ? 1 : 0;

    if (first.current) {
      camera.fov = fieldOfView;
      camera.clearViewOffset();
      first.current = false;
    }
    gl.getDrawingBufferSize(uniforms.uResolution.value);
    uniforms.uHeight.value = size.height;
    uniforms.uProgress.value = p;
    uniforms.uDay.value = direct ? day : damp(uniforms.uDay.value, day, 3.1, dt);
    const open = uniforms.uReading;
    open.value = direct ? Number(reading) : damp(open.value, Number(reading), 5, dt);
    const spin = frameMoon(
      uniforms.uDisc.value,
      p,
      size.width / size.height,
      size.height,
      open.value,
    );
    if (!motion.matches) {
      uniforms.uTime.value += dt * (1 - 0.53 * open.value);
      // Integrate the changing speed so scrolling never resets the longitude.
      const angle = uniforms.uMoonAngle;
      angle.value = (angle.value + dt * spin) % (2 * Math.PI);
    }

    const eye = uniforms.uEye.value;
    if (hover.matches && !motion.matches) {
      const amount = lerp(0.084, 0.042, p);
      eye.x = damp(eye.x, pointer.x * amount, 4, dt);
      eye.y = damp(eye.y, pointer.y * amount, 4, dt);
    } else {
      eye.set(0, 0);
    }
    if (shelf.current) shelf.current.visible = p < 0.22;
  }, -1);

  return (
    <>
      <mesh frustumCulled={false} renderOrder={-1}>
        <planeGeometry args={[2, 2]} />
        <shaderMaterial
          args={[materials.sky]}
          depthTest={false}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <mesh ref={shelf} frustumCulled={false}>
        <planeGeometry
          args={[1, 1, narrowFrame ? 148 : 222, narrowFrame ? 92 : 132]}
        />
        <shaderMaterial
          args={[materials.rock]}
          side={DoubleSide}
          toneMapped={false}
        />
      </mesh>
    </>
  );
}
