import { useMemo, useRef } from "react";
import type { MutableRefObject } from "react";
import { useFrame } from "@react-three/fiber";
import { CatmullRomCurve3, MathUtils, PerspectiveCamera, Vector3 } from "three";
import type { JourneyProgress } from "./LiquidExperience";

interface CameraRigProps {
  curve: CatmullRomCurve3;
  progressRef: MutableRefObject<JourneyProgress>;
}

interface CameraShotSpec {
  at: number;
  positionAt: number;
  targetAt: number;
  height: number;
  targetHeight: number;
  targetLead?: number;
  lateral?: number;
  fov: number;
  roll: number;
  offset?: number;
}

/**
 * Spatial narrative contract:
 *
 * - positionAt is always upstream of targetAt, so the camera looks downstream.
 * - river width grows with curve progress, therefore downstream maps toward
 *   the upper/forward part of the image instead of widening into the bottom.
 * - height and targetHeight converge through the journey, continuously
 *   raising the view from a source overview to a level ocean horizon.
 */
const DESKTOP_SHOT_SPECS: CameraShotSpec[] = [
  {
    at: 0,
    positionAt: 0.005,
    targetAt: 0.071,
    height: 16,
    targetHeight: 0.1,
    lateral: -1.25,
    fov: 37,
    roll: -0.027,
    offset: 0.184,
  },
  {
    at: 0.03,
    positionAt: 0.012,
    targetAt: 0.075,
    height: 14.5,
    targetHeight: 0.12,
    lateral: -1.1,
    fov: 38,
    roll: -0.004,
    offset: 0.19,
  },
  {
    at: 0.22,
    positionAt: 0.032,
    targetAt: 0.233,
    height: 13.6,
    targetHeight: 0.24,
    lateral: -0.65,
    fov: 39,
    roll: -0.018,
    offset: 0.075,
  },
  {
    at: 0.46,
    positionAt: 0.05,
    targetAt: 0.535,
    height: 14.6,
    targetHeight: 0.16,
    lateral: -1.15,
    fov: 32,
    offset: 0.1,
    roll: -0.016,
  },
  {
    at: 0.54,
    positionAt: 0.12,
    targetAt: 0.605,
    height: 13,
    targetHeight: 0.68,
    lateral: -0.95,
    fov: 34,
    offset: 0.085,
    roll: -0.012,
  },
  {
    at: 0.62,
    positionAt: 0.22,
    targetAt: 0.68,
    height: 11,
    targetHeight: 0.98,
    lateral: -0.55,
    fov: 39,
    offset: 0.065,
    roll: -0.006,
  },
  {
    at: 0.7,
    positionAt: 0.245,
    targetAt: 0.75,
    height: 10.6,
    targetHeight: 1.34,
    lateral: -0.15,
    fov: 43,
    offset: 0.075,
    roll: 0.001,
  },
  {
    at: 0.92,
    positionAt: 0.77,
    targetAt: 1,
    targetLead: 94,
    height: 3.2,
    targetHeight: 2,
    lateral: 0,
    fov: 51,
    roll: 0,
  },
  {
    at: 1,
    positionAt: 0.83,
    targetAt: 1,
    targetLead: 122,
    height: 3,
    targetHeight: 2.04,
    lateral: 0,
    fov: 52,
    roll: 0,
  },
];

const MOBILE_SHOT_SPECS: CameraShotSpec[] = [
  {
    at: 0,
    positionAt: 0.006,
    targetAt: 0.054,
    height: 14.8,
    targetHeight: 0.1,
    lateral: -0.47,
    fov: 39,
    roll: -0.02,
    offset: 0.138,
  },
  {
    at: 0.03,
    positionAt: 0.01,
    targetAt: 0.059,
    height: 14,
    targetHeight: 0.12,
    lateral: -0.53,
    fov: 40,
    roll: -0.003,
    offset: 0.17,
  },
  {
    at: 0.22,
    positionAt: 0.03,
    targetAt: 0.235,
    height: 14,
    targetHeight: 0.36,
    lateral: -0.35,
    fov: 56,
    offset: 0.08,
    roll: -0.012,
  },
  {
    at: 0.46,
    positionAt: 0.04,
    targetAt: 0.535,
    height: 16,
    targetHeight: 0.72,
    lateral: -0.45,
    fov: 44,
    offset: -0.066,
    roll: -0.012,
  },
  {
    at: 0.54,
    positionAt: 0.1,
    targetAt: 0.605,
    height: 14.5,
    targetHeight: 0.94,
    lateral: -0.35,
    fov: 46,
    roll: -0.009,
  },
  {
    at: 0.62,
    positionAt: 0.2,
    targetAt: 0.68,
    height: 12.5,
    targetHeight: 1.24,
    lateral: -0.22,
    fov: 49,
    roll: -0.004,
  },
  {
    at: 0.7,
    positionAt: 0.215,
    targetAt: 0.75,
    height: 13.5,
    targetHeight: 1.56,
    lateral: -0.08,
    fov: 58,
    offset: 0.025,
    roll: 0.001,
  },
  {
    at: 0.92,
    positionAt: 0.75,
    targetAt: 1,
    targetLead: 88,
    height: 4.1,
    targetHeight: 2.78,
    lateral: 0,
    fov: 56,
    roll: 0,
  },
  {
    at: 1,
    positionAt: 0.81,
    targetAt: 1,
    targetLead: 116,
    height: 3.8,
    targetHeight: 2.7,
    lateral: 0,
    fov: 56,
    roll: 0,
  },
];

const WORLD_UP = new Vector3(0, 1, 0);

function createCameraShots(curve: CatmullRomCurve3, specs: CameraShotSpec[]) {
  const shots = specs.map((spec) => {
    const position = curve.getPointAt(spec.positionAt);
    const positionTangent = curve.getTangentAt(spec.positionAt).normalize();
    const lateral = new Vector3()
      .crossVectors(WORLD_UP, positionTangent)
      .normalize();
    position
      .addScaledVector(lateral, spec.lateral ?? 0)
      .addScaledVector(WORLD_UP, spec.height);

    const target = curve.getPointAt(spec.targetAt);
    const targetTangent = curve.getTangentAt(spec.targetAt).normalize();
    target.addScaledVector(targetTangent, spec.targetLead ?? 0);
    target.y = spec.targetHeight;

    const direction = target.sub(position);
    return {
      position,
      pitch: Math.atan2(-direction.y, Math.hypot(direction.x, direction.z)),
      yaw: Math.atan2(direction.x, -direction.z),
      distance: direction.length(),
    };
  });

  // Interpolate each channel with a common tangent on either side of a
  // keyframe. Only an actual change of direction should slow to a stop.
  function track(values: number[]) {
    const slopes = values
      .slice(1)
      .map((v, i) => (v - values[i]) / (specs[i + 1].at - specs[i].at));
    const tangent = values.map((_, i) => {
      const left = slopes[i - 1] ?? slopes[0];
      const right = slopes[i] ?? slopes[slopes.length - 1];
      return left * right > 0 ? (2 * left * right) / (left + right) : 0;
    });
    return (i: number, t: number, span: number) =>
      MathUtils.lerp(values[i], values[i + 1], t * t * (3 - 2 * t)) +
      span * t * (1 - t) * ((1 - t) * tangent[i] - t * tangent[i + 1]);
  }

  const x = track(shots.map((s) => s.position.x));
  const y = track(shots.map((s) => s.position.y));
  const z = track(shots.map((s) => s.position.z));
  const pitch = track(shots.map((s) => s.pitch));
  const yaw = track(shots.map((s) => s.yaw));
  const distance = track(shots.map((s) => s.distance));
  const roll = track(specs.map((s) => s.roll));
  const fov = track(specs.map((s) => s.fov));
  const offset = track(specs.map((s) => s.offset ?? 0));

  return (progress: number, position: Vector3, target: Vector3) => {
    let i = 0;
    while (i < specs.length - 2 && progress > specs[i + 1].at) i++;
    const span = specs[i + 1].at - specs[i].at;
    const t = MathUtils.clamp((progress - specs[i].at) / span, 0, 1);
    const p = pitch(i, t, span);
    const a = yaw(i, t, span);
    position.set(x(i, t, span), y(i, t, span), z(i, t, span));
    target
      .set(Math.sin(a) * Math.cos(p), -Math.sin(p), -Math.cos(a) * Math.cos(p))
      .multiplyScalar(distance(i, t, span))
      .add(position);
    return {
      roll: roll(i, t, span),
      fov: fov(i, t, span),
      offset: offset(i, t, span),
    };
  };
}

export default function CameraRig({ curve, progressRef }: CameraRigProps) {
  const cameraPosition = useRef(new Vector3());
  const cameraTarget = useRef(new Vector3());
  const cameraDirection = useRef(new Vector3());
  const pointerOffset = useRef(new Vector3());
  const scrollMomentum = useRef(0);
  const lastTelemetryAt = useRef(-1);
  const reducedMotion = useMemo(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    [],
  );
  const shotsByViewport = useMemo(
    () => ({
      desktop: createCameraShots(curve, DESKTOP_SHOT_SPECS),
      mobile: createCameraShots(curve, MOBILE_SHOT_SPECS),
    }),
    [curve],
  );

  useFrame(({ camera, clock, pointer, size }, delta) => {
    const progress = progressRef.current.current;
    const mobile = size.width <= 700 && size.width <= size.height;
    const shots = mobile ? shotsByViewport.mobile : shotsByViewport.desktop;
    const shot = shots(progress, cameraPosition.current, cameraTarget.current);

    const pointerScale = mobile ? 0.08 : 0.26;
    pointerOffset.current.x = MathUtils.damp(
      pointerOffset.current.x,
      reducedMotion ? 0 : pointer.x * pointerScale,
      3.8,
      delta,
    );
    pointerOffset.current.y = MathUtils.damp(
      pointerOffset.current.y,
      reducedMotion ? 0 : pointer.y * pointerScale * 0.32,
      3.8,
      delta,
    );
    const momentumTarget = reducedMotion
      ? 0
      : MathUtils.clamp(progressRef.current.velocity * 0.58, -1, 1);
    scrollMomentum.current = MathUtils.damp(
      scrollMomentum.current,
      momentumTarget,
      Math.abs(momentumTarget) > Math.abs(scrollMomentum.current) ? 7.5 : 2.4,
      delta,
    );

    camera.position.copy(cameraPosition.current).add(pointerOffset.current);
    camera.position.x -= scrollMomentum.current * 0.14;
    camera.position.y += Math.abs(scrollMomentum.current) * 0.07;
    camera.position.z += scrollMomentum.current * 0.34;
    cameraTarget.current.x += pointerOffset.current.x * 0.45;
    cameraTarget.current.y += pointerOffset.current.y * 0.56;
    cameraTarget.current.y += scrollMomentum.current * 0.08;

    if (clock.elapsedTime - lastTelemetryAt.current > 0.25) {
      cameraDirection.current.copy(cameraTarget.current).sub(camera.position);
      const horizontalDistance = Math.hypot(
        cameraDirection.current.x,
        cameraDirection.current.z,
      );
      const downwardPitch = MathUtils.radToDeg(
        Math.atan2(-cameraDirection.current.y, horizontalDistance),
      );

      document.documentElement.dataset.cameraPitch = downwardPitch.toFixed(1);
      document.documentElement.dataset.cameraDirection =
        cameraTarget.current.z < camera.position.z ? "downstream" : "upstream";
      document.documentElement.dataset.cameraPosition = camera.position
        .toArray()
        .map((value) => value.toFixed(2))
        .join(",");
      document.documentElement.dataset.cameraTarget = cameraTarget.current
        .toArray()
        .map((value) => value.toFixed(2))
        .join(",");
      lastTelemetryAt.current = clock.elapsedTime;
    }

    camera.lookAt(cameraTarget.current);
    camera.rotateZ(
      shot.roll +
        (reducedMotion ? 0 : pointer.x) * (mobile ? 0.0008 : 0.0018) +
        scrollMomentum.current * 0.005,
    );

    if (camera instanceof PerspectiveCamera) {
      const nextFov = shot.fov + Math.abs(scrollMomentum.current) * 0.42;

      // Shift the lens, keeping the authored downstream pitch and heading.
      const shift = -size.width * shot.offset;
      if (
        Math.abs(camera.fov - nextFov) > 0.001 ||
        camera.view?.offsetX !== shift ||
        camera.view.width !== size.width ||
        camera.view.height !== size.height
      ) {
        camera.fov = nextFov;
        camera.setViewOffset(
          size.width,
          size.height,
          shift,
          0,
          size.width,
          size.height,
        );
      }
    }
  }, -1);

  return null;
}
