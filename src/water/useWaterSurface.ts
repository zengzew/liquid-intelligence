import { useEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import {
  Plane,
  Raycaster,
  Vector2,
  Vector3,
  Vector4,
  type Texture,
} from "three";

export const SPRING_AT = 0.075;
export function springPhase(time: number) {
  return (time / 4 + 0.16) % 1;
}

// The river and sea read the same impact, even when the camera crosses the
// shoreline. The riverbed slopes from y=0.28 to y=-0.72 over 121 metres.
export function useWaterSurface() {
  const { gl, camera, clock } = useThree();
  const surface = useMemo(
    () => ({
      uImpact: { value: new Vector4(0, 0, 1, -10) },
      uReflection: { value: null as Texture | null },
      uPool: { value: new Vector4(0, 0, 1, 0) },
    }),
    [],
  );

  useEffect(() => {
    const canvas = gl.domElement;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const pointer = new Vector2();
    const ray = new Raycaster();
    const hit = new Vector3();
    const water = new Plane(new Vector3(0, 1, -1 / 121), -0.204);
    const sea = new Plane(new Vector3(0, 1, 0), 0.64);
    function disturb(event: PointerEvent) {
      if (!event.isPrimary || event.button !== 0 || reduced.matches) return;
      const bounds = canvas.getBoundingClientRect();
      pointer.set(
        ((event.clientX - bounds.x) / bounds.width) * 2 - 1,
        1 - ((event.clientY - bounds.y) / bounds.height) * 2,
      );
      ray.setFromCamera(pointer, camera);
      if (!ray.ray.intersectPlane(water, hit)) return;
      if (hit.z < -90) ray.ray.intersectPlane(sea, hit);
      const scale = Math.max(0.45, camera.position.distanceTo(hit) * 0.045);
      surface.uImpact.value.set(hit.x, hit.z, scale, clock.elapsedTime);
    }
    canvas.addEventListener("pointerdown", disturb);
    return () => canvas.removeEventListener("pointerdown", disturb);
  }, [gl, camera, clock, surface]);

  return surface;
}

export type WaterSurface = ReturnType<typeof useWaterSurface>;
