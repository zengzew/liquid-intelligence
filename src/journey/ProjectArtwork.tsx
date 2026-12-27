import { useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { useCursor, useFBO } from "@react-three/drei";
import {
  Color,
  MathUtils,
  UnsignedByteType,
  type Group,
  type Mesh,
} from "three";
import type { WaterSurface } from "../water/useWaterSurface";
import { projects, type ProjectSelection } from "./projects";
import { Form } from "./artwork/Forms";
import { dampThemeMix, type LiquidWorldProps } from "./worlds/shared";

type ArtworkProps = LiquidWorldProps & {
  surface: WaterSurface;
  selection: ProjectSelection;
};

export default function ProjectArtwork({
  selection,
  surface,
  curve,
  progressRef,
  theme,
  reducedMotion,
}: ArtworkProps) {
  const root = useRef<Group>(null);
  const hitArea = useRef<Mesh>(null);
  const [hovered, setHovered] = useState(false);
  useCursor(hovered);
  const [shown, setShown] = useState(selection.branch);
  const transition = useRef(1);
  const clear = useMemo(() => new Color(), []);
  const anchors = useMemo(
    () => [curve.getPointAt(0.475), curve.getPointAt(0.52)],
    [curve],
  );
  const day = useRef(theme === "morning" ? 1 : 0);
  const uniforms = useMemo(
    () => ({
      uDay: { value: day.current },
      uOpen: { value: 0 },
      uTime: { value: 0 },
    }),
    [],
  );
  // Only the sculpture needs a mirror pass. All distortion, lighting and
  // shoreline occlusion are supplied by the actual water under the work.
  const reflection = useFBO(600, 440, {
    type: UnsignedByteType,
    depthBuffer: true,
  });
  useFrame(({ gl, camera, clock, size }, delta) => {
    const group = root.current;
    const hit = hitArea.current;
    if (!group || !hit) return;
    const progress = progressRef.current.current;
    const first = progress < 0.575;
    const anchor = anchors[first ? 0 : 1];
    const index = first ? 0 : shown;
    const stage = first
      ? MathUtils.smoothstep(progress, 0.345, 0.432) *
        (1 - MathUtils.smoothstep(progress, 0.49, 0.565))
      : MathUtils.smoothstep(progress, 0.586, 0.674) *
        (1 - MathUtils.smoothstep(progress, 0.718, 0.776));
    const switching = shown !== selection.branch;
    const change = reducedMotion || first ? 1 : delta * 4.5;
    transition.current = MathUtils.clamp(
      transition.current + (switching ? -change : change),
      0,
      1,
    );
    if (!transition.current && switching) setShown(selection.branch);
    const lift =
      stage * (first ? 1 : MathUtils.smoothstep(transition.current, 0, 1));
    const motion = reducedMotion ? 0 : clock.elapsedTime;
    uniforms.uTime.value = motion;
    uniforms.uDay.value = dampThemeMix(day, theme, reducedMotion, delta);
    const open = selection.expanded ? 1 : 0;
    const details = uniforms.uOpen;
    details.value = reducedMotion
      ? open
      : MathUtils.damp(details.value, open, 5.4, delta);
    const project = projects[index];
    group.visible = lift > 0.005 && Boolean(project);
    hit.visible = group.visible && lift > 0.54 && !switching;
    if (hovered && !hit.visible) setHovered(false);
    surface.uPool.value.w = 0;
    if (!group.visible) return;

    group.children[0].visible = first;
    group.children[1].visible = !first;
    const mobile = size.width <= 700 && size.width <= size.height;
    const aspect = size.width / size.height;
    const fit = MathUtils.clamp(aspect / (mobile ? 0.45 : 1.38), 0.54, 1);
    const scale = (first ? 5.56 : mobile ? 3.76 : 4.05) * fit;
    const print = typeof project.artwork === "object";
    const zoom = mobile ? (print ? 0.14 : -0.12) : 0.085;
    const radius = scale * (0.52 + 0.48 * lift) * (1 + details.value * zoom);
    const rise =
      (first ? 0.21 : 0.13) +
      Math.sin(motion * 1.36) * 0.03 +
      (mobile ? details.value * (first ? 0.48 : 1.06) * (print ? 0.62 : 1) : 0);
    // Pass through the surface at full thickness, with the river occluding
    // the submerged portion. Reversing the scroll retraces the same path.
    const pages = project.artwork === "pages";
    const height =
      radius * (rise * lift - (pages ? 1.58 : 2.25) * (1 - lift) ** 1.45);
    group.position.copy(anchor);
    group.position.y += height;
    group.scale.setScalar(radius);
    group.rotation.y =
      Math.sin(motion * 0.42) * 0.102 +
      (1 - lift) * 0.67 +
      details.value * 0.22;
    // The pages and cards are deformed in the vertex shader, so their
    // original flat plane is a poor hit target for a finger.
    hit.position.y = pages ? 0.51 : 0.95;
    hit.scale.set(2, pages ? 1.08 : 1.65, pages ? 1.15 : 0.32);
    surface.uPool.value.set(anchor.x, anchor.z, scale, lift);
    surface.uReflection.value = reflection.texture;
    const previousTarget = gl.getRenderTarget();
    const alpha = gl.getClearAlpha();
    gl.getClearColor(clear);
    group.scale.y *= -1;
    group.position.y = anchor.y - height;
    gl.setRenderTarget(reflection);
    gl.setClearColor(0, 0);
    gl.render(group, camera);
    gl.setRenderTarget(previousTarget);
    gl.setClearColor(clear, alpha);
    group.scale.y *= -1;
    group.position.y = anchor.y + height;
  });

  return (
    <group ref={root}>
      {[projects[0], projects[shown]].map((project, slot) => (
        <group key={slot}>
          {project && (
            <Form
              key={project.id}
              artwork={project.artwork}
              uniforms={uniforms}
            />
          )}
        </group>
      ))}
      <mesh
        ref={hitArea}
        onPointerOver={() => setHovered(Boolean(hitArea.current?.visible))}
        onPointerOut={() => setHovered(false)}
        onClick={(event) => {
          if (hitArea.current?.visible && event.delta <= 5) selection.toggle();
        }}
      >
        <boxGeometry />
        <meshBasicMaterial visible={false} />
      </mesh>
    </group>
  );
}
