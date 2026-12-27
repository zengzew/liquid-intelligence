import { useLayoutEffect, useMemo, useRef, type MutableRefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import {
  DoubleSide,
  MathUtils,
  PerspectiveCamera,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  type InstancedMesh,
  type Mesh,
} from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import type { ExperienceTheme } from "../App";
import type { JourneyProgress } from "../experience/LiquidExperience";
import { skyFragment, skyVertex, skyDisplay } from "./fluid/atmosphere";
import { createWeatherMap } from "./fluid/weather";
import { makeTraveller } from "./fluid/traveller";
import { filamentVertex, filamentFragment } from "./fluid/filaments";
import {
  rockVertex,
  rockFragment,
  travellerVertex,
  travellerFragment,
} from "./fluid/headland";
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
  const filaments = useRef<InstancedMesh>(null);
  const narrowFrame = useThree(({ size }) => size.width <= 700);
  const headland = useRef<Mesh>(null);
  const actor = useRef<Mesh>(null);
  const traveller = useMemo(makeTraveller, []);
  const sky = useMemo(
    () => new WebGLRenderTarget(1, 1, { depthBuffer: false }),
    [],
  );
  const reflection = useMemo(() => new WebGLRenderTarget(144, 180), []);
  const motion = useMemo(
    () => window.matchMedia("(prefers-reduced-motion: reduce)"),
    [],
  );
  const uniforms = useMemo(
    () => ({
      uResolution: { value: new Vector2() },
      uHeight: { value: 0 },
      uWeather: { value: createWeatherMap() },
      uSky: { value: sky.texture },
      uReflection: { value: reflection.texture },
      uMirror: { value: false },
      uLanding: { value: new Vector3() },
      uEye: { value: new Vector2() },
      uTime: { value: 0 },
      uDay: { value: 0 },
      uReading: { value: 0 },
      uProgress: { value: 0 },
      uTrail: { value: new Float32Array(8) },
      uBranch: { value: 0 },
      uDistance: { value: distance },
    }),
    [sky, reflection],
  );
  // Supply shared uniforms at construction. R3F merges a uniforms prop
  // into separate material-local entries, which would freeze scalar values.
  const materials = useMemo(
    () => ({
      clouds: new FullScreenQuad(
        new ShaderMaterial({
          uniforms,
          vertexShader: skyVertex,
          fragmentShader: skyFragment,
        }),
      ),
      sky: { uniforms, vertexShader: skyVertex, fragmentShader: skyDisplay },
      rock: {
        uniforms,
        vertexShader: rockVertex,
        fragmentShader: rockFragment,
      },
      figure: {
        uniforms,
        vertexShader: travellerVertex,
        fragmentShader: travellerFragment,
      },
      threads: {
        uniforms,
        vertexShader: filamentVertex,
        fragmentShader: filamentFragment,
      },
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
      uniforms.uWeather.value.dispose();
      sky.dispose();
      reflection.dispose();
      traveller.dispose();
      materials.clouds.material.dispose();
      materials.clouds.dispose();
      delete data.flowDirection;
      delete data.cameraDirection;
      delete data.cameraPitch;
    };
  }, [uniforms, sky, reflection, traveller, materials]);

  useFrame(({ camera, gl, pointer, size }, delta) => {
    if (!(camera instanceof PerspectiveCamera)) return;
    const progress = progressRef.current.current;
    const dt = Math.min(delta, 0.05);
    const direct = first.current || motion.matches;
    const day = theme === "morning" ? 1 : 0;

    gl.getDrawingBufferSize(uniforms.uResolution.value);
    uniforms.uHeight.value = size.height;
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
    if (filaments.current) filaments.current.visible = progress < 0.77;
    if (headland.current) headland.current.visible = progress < 0.179;
    if (actor.current)
      actor.current.visible = progress < 0.179 || progress > 0.874;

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
    uniforms.uEye.value.copy(parallax);

    // Refract the actual storm through the current. The low-frequency sky
    // needn't be drawn at the full device pixel ratio. Add the grain later.
    const { x, y } = uniforms.uResolution.value;
    const scale = Math.min(1, 1360 / Math.max(x, y));
    sky.setSize(
      Math.max(1, Math.round(x * scale)),
      Math.max(1, Math.round(y * scale)),
    );
    const previous = gl.getRenderTarget();
    gl.setRenderTarget(sky);
    materials.clouds.render(gl);
    // Render the moving coat from below once. The sea samples the silhouette
    // in the same wind field that disturbs its reflection of the sky.
    if (actor.current && progress > 0.874) {
      const arrival = MathUtils.smoothstep(progress, 0.874, 0.956);
      const narrow = 1 - MathUtils.smoothstep(x / y, 0.5, 1.24);
      uniforms.uLanding.value.set(
        0.548 - 0.078 * narrow,
        0.514 - 0.094 * arrival,
        (0.045 + 0.052 * arrival) * (1 - 0.15 * narrow),
      );
      const alpha = gl.getClearAlpha();
      gl.setRenderTarget(reflection);
      gl.setClearAlpha(0);
      uniforms.uMirror.value = true;
      gl.render(actor.current, camera);
      uniforms.uMirror.value = false;
      gl.setClearAlpha(alpha);
    }
    gl.setRenderTarget(previous);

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
      <mesh frustumCulled={false} renderOrder={1}>
        <planeGeometry
          args={[1, 1, narrowFrame ? 92 : 144, narrowFrame ? 272 : 360]}
        />
        <shaderMaterial
          args={[materials.stream]}
          transparent
          toneMapped={false}
        />
      </mesh>
      <mesh ref={tributary} frustumCulled={false}>
        <planeGeometry
          args={[1, 1, narrowFrame ? 52 : 76, narrowFrame ? 192 : 256]}
        />
        <shaderMaterial
          args={[materials.tributary]}
          transparent
          toneMapped={false}
        />
      </mesh>
      <instancedMesh
        ref={filaments}
        args={[undefined, undefined, 33]}
        frustumCulled={false}
        renderOrder={2}
      >
        <planeGeometry args={[1, 1, 1, 224]} />
        <shaderMaterial
          args={[materials.threads]}
          transparent
          forceSinglePass
          side={DoubleSide}
          depthWrite={false}
          toneMapped={false}
        />
      </instancedMesh>
      <mesh ref={headland} frustumCulled={false}>
        <planeGeometry
          args={[1, 1, narrowFrame ? 148 : 222, narrowFrame ? 92 : 132]}
        />
        <shaderMaterial
          args={[materials.rock]}
          side={DoubleSide}
          toneMapped={false}
        />
      </mesh>
      <mesh
        ref={actor}
        geometry={traveller}
        frustumCulled={false}
        renderOrder={2}
      >
        <shaderMaterial
          args={[materials.figure]}
          transparent
          forceSinglePass
          side={DoubleSide}
          toneMapped={false}
        />
      </mesh>
    </>
  );
}
