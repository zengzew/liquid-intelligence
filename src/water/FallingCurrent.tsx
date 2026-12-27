import { useLayoutEffect, useMemo, useRef, type MutableRefObject } from "react";
import { useFrame } from "@react-three/fiber";
import {
  DoubleSide,
  MathUtils,
  PerspectiveCamera,
  Vector2,
  type Mesh,
} from "three";
import type { ExperienceTheme } from "../App";
import type { JourneyProgress } from "../experience/LiquidExperience";
import { skyFragment, skyVertex } from "./fluid/atmosphere";
import fluidVertex from "./fluid/current.vert";
import fluidFragment from "./fluid/current.frag";

interface CurrentProps {
  theme: ExperienceTheme;
  reading: boolean;
  progressRef: MutableRefObject<JourneyProgress>;
}

const fieldOfView = 16;
// One world unit spans the frame at the centre of the stream.
const distance = 0.5 / Math.tan(MathUtils.degToRad(fieldOfView / 2));

export default function FallingCurrent({
  theme,
  progressRef,
  reading,
}: CurrentProps) {
  const tributary = useRef<Mesh>(null);
  const motion = useMemo(
    () => window.matchMedia("(prefers-reduced-motion: reduce)"),
    [],
  );
  const uniforms = useMemo(
    () => ({
      uResolution: { value: new Vector2() },
      uTime: { value: 0 },
      uDay: { value: 0 },
      uReading: { value: 0 },
      uProgress: { value: 0 },
      uTrail: { value: new Float32Array(8) },
      uBranch: { value: 0 },
      uDistance: { value: distance },
    }),
    [],
  );
  // Supply shared uniforms at construction. R3F merges a uniforms prop
  // into separate material-local entries, which would freeze scalar values.
  const materials = useMemo(
    () => ({
      sky: { uniforms, vertexShader: skyVertex, fragmentShader: skyFragment },
      stream: {
        uniforms,
        vertexShader: fluidVertex,
        fragmentShader: fluidFragment,
      },
      tributary: {
        uniforms: { ...uniforms, uBranch: { value: 1 } },
        vertexShader: fluidVertex,
        fragmentShader: fluidFragment,
      },
    }),
    [uniforms],
  );

  const first = useRef(true);
  const lastPitch = useRef("");
  const parallax = useMemo(() => new Vector2(), []);
  const hover = useMemo(
    () => window.matchMedia("(hover: hover) and (pointer: fine)"),
    [],
  );

  useLayoutEffect(() => {
    const data = document.documentElement.dataset;
    delete data.cameraPosition;
    delete data.cameraTarget;
    data.cameraDirection = "downstream";
    data.flowDirection = "down";
    return () => {
      delete data.flowDirection;
      delete data.cameraDirection;
      delete data.cameraPitch;
    };
  }, []);

  useFrame(({ camera, gl, pointer }, delta) => {
    if (!(camera instanceof PerspectiveCamera)) return;
    const progress = progressRef.current.current;
    const dt = Math.min(delta, 0.05);
    const direct = first.current || motion.matches;
    const day = theme === "morning" ? 1 : 0;

    gl.getDrawingBufferSize(uniforms.uResolution.value);
    uniforms.uProgress.value = progress;
    uniforms.uDay.value = direct
      ? day
      : MathUtils.damp(uniforms.uDay.value, day, 3.1, dt);
    const open = uniforms.uReading;
    open.value = direct
      ? Number(reading)
      : MathUtils.damp(open.value, Number(reading), 5, dt);
    if (!motion.matches) uniforms.uTime.value += dt * (1 - 0.53 * open.value);

    // The head follows the native scroll position. Each downstream section
    // trails the previous one, with no momentum applied to the page itself.
    const trail = uniforms.uTrail.value;
    trail[0] = progress;
    for (let i = 1; i < trail.length; i++) {
      trail[i] = direct
        ? progress
        : MathUtils.damp(trail[i], trail[i - 1], 24, dt);
    }
    if (tributary.current) tributary.current.visible = progress < 0.8;

    const lift = MathUtils.smoothstep(progress, 0, 0.93);
    const pitch =
      68 - 36 * lift - 31.8 * MathUtils.smoothstep(progress, 0.69, 0.93);
    const angle = MathUtils.degToRad(pitch);
    if (hover.matches && !motion.matches) {
      const amount = 0.09 * (1 - lift);
      parallax.x = MathUtils.damp(parallax.x, pointer.x * amount, 4, dt);
      parallax.y = MathUtils.damp(parallax.y, pointer.y * amount, 4, dt);
    } else {
      parallax.set(0, 0);
    }

    if (first.current) {
      camera.fov = fieldOfView;
      camera.clearViewOffset();
      first.current = false;
    }
    camera.position.set(
      parallax.x,
      distance * Math.sin(angle) + parallax.y * Math.cos(angle),
      distance * Math.cos(angle) - parallax.y * Math.sin(angle),
    );
    camera.lookAt(0, 0, 0);
    const label = MathUtils.radToDeg(
      Math.atan2(
        camera.position.y,
        Math.hypot(camera.position.x, camera.position.z),
      ),
    ).toFixed(1);
    if (lastPitch.current !== label) {
      document.documentElement.dataset.cameraPitch = label;
      lastPitch.current = label;
    }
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
      <mesh frustumCulled={false}>
        <planeGeometry args={[1, 1, 144, 360]} />
        <shaderMaterial
          args={[materials.stream]}
          side={DoubleSide}
          toneMapped={false}
        />
      </mesh>
      <mesh ref={tributary} frustumCulled={false}>
        <planeGeometry args={[1, 1, 76, 256]} />
        <shaderMaterial
          args={[materials.tributary]}
          side={DoubleSide}
          toneMapped={false}
        />
      </mesh>
    </>
  );
}
