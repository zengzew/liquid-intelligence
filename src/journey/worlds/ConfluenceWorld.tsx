import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import {
  CatmullRomCurve3,
  Color,
  MathUtils,
  type Group,
  type PointLight,
} from "three";
import { tributaryAt, tributaryMouth } from "../../water/riverGeometry";
import { JOURNEY_CHAPTERS, getJourneyChapterPresence } from "../chapters";
import {
  createLiquidRibbonMaterial,
  createRibbonGeometry,
  dampThemeMix,
  updateLiquidMaterial,
  type LiquidWorldProps,
} from "./shared";

const NIGHT_LIGHT = new Color("#a9b9b7");
const MORNING_LIGHT = new Color("#c7aa7e");

function createTributaryLight(curve: CatmullRomCurve3, side: number) {
  const mouth = tributaryMouth(side);
  const points = Array.from({ length: 44 }, (_, i) => {
    const t = mouth - 0.18 + i * 0.005;
    const point = curve.getPointAt(t);
    point.x -= tributaryAt(t, side).offset;
    return point;
  });
  return createRibbonGeometry(new CatmullRomCurve3(points), {
    segments: 96,
    crossSegments: 12,
    width: (t) => 0.38 + 0.8 * Math.sin(Math.PI * t),
  });
}

export default function ConfluenceWorld({
  curve,
  progressRef,
  reducedMotion,
  theme,
}: LiquidWorldProps) {
  const groupRef = useRef<Group>(null);
  const lightRef = useRef<PointLight>(null);
  const themeMix = useRef(theme === "morning" ? 1 : 0);
  const merge = useMemo(() => curve.getPointAt(0.62), [curve]);
  const leftGeometry = useMemo(() => createTributaryLight(curve, 1), [curve]);
  const rightGeometry = useMemo(() => createTributaryLight(curve, -1), [curve]);
  const leftMaterial = useMemo(
    () =>
      createLiquidRibbonMaterial({
        nightColor: "#8cbfc2",
        morningColor: "#eed7ab",
        baseAlpha: 0.13,
        sparkle: 0.93,
        phase: 0.7,
      }),
    [],
  );
  const rightMaterial = useMemo(
    () =>
      createLiquidRibbonMaterial({
        nightColor: "#94b6bb",
        morningColor: "#f2dfbc",
        baseAlpha: 0.12,
        sparkle: 0.88,
        phase: 3.4,
      }),
    [],
  );
  useEffect(
    () => () => {
      leftGeometry.dispose();
      rightGeometry.dispose();
      leftMaterial.dispose();
      rightMaterial.dispose();
    },
    [leftGeometry, leftMaterial, rightGeometry, rightMaterial],
  );

  useFrame(({ clock }, delta) => {
    const presence = getJourneyChapterPresence(
      progressRef.current.current,
      JOURNEY_CHAPTERS[3],
    );
    const mix = dampThemeMix(themeMix, theme, reducedMotion, delta);
    const time = reducedMotion ? 0 : clock.elapsedTime;

    updateLiquidMaterial(leftMaterial, {
      presence,
      themeMix: mix,
      time,
      motionScale: reducedMotion ? 0.16 : 1,
    });
    updateLiquidMaterial(rightMaterial, {
      presence,
      themeMix: mix,
      time,
      motionScale: reducedMotion ? 0.16 : 1,
    });
    if (groupRef.current) {
      groupRef.current.visible = presence > 0.006;
    }

    if (lightRef.current) {
      lightRef.current.color.copy(NIGHT_LIGHT).lerp(MORNING_LIGHT, mix);
      lightRef.current.intensity = presence * MathUtils.lerp(2.25, 1.45, mix);
    }
  });

  return (
    <>
      <group ref={groupRef}>
        <mesh
          geometry={leftGeometry}
          material={leftMaterial}
          frustumCulled={false}
          renderOrder={5}
        />
        <mesh
          geometry={rightGeometry}
          material={rightMaterial}
          frustumCulled={false}
          renderOrder={5}
        />
      </group>
      <pointLight
        ref={lightRef}
        position={[merge.x, merge.y + 4.8, merge.z + 0.5]}
        distance={19}
        decay={2}
      />
    </>
  );
}
