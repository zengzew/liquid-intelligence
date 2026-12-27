import { useEffect, useMemo } from "react";
import type { MutableRefObject } from "react";
import { CatmullRomCurve3, Vector3 } from "three";
import type { ExperienceTheme } from "../App";
import JourneyWorlds from "../journey/JourneyWorlds";
import type { ProjectSelection } from "../journey/projects";
import { useWaterSurface } from "../water/useWaterSurface";
import River from "../water/River";
import { createWaterNormalTexture } from "../water/waterNormals";
import type { WaterMaterialVariant } from "../water/materialVariants";
import CameraRig from "./CameraRig";
import Environment from "./Environment";
import type { JourneyProgress } from "./LiquidExperience";

interface ExperienceSceneProps {
  selection: ProjectSelection;
  material: WaterMaterialVariant;
  showJourneyWorlds: boolean;
  theme: ExperienceTheme;
  progressRef: MutableRefObject<JourneyProgress>;
}

function createRiverCurve() {
  return new CatmullRomCurve3(
    [
      new Vector3(3.2, 0.28, 9.2),
      new Vector3(1.35, 0.25, 5.7),
      new Vector3(4.14, 0.2, 0.2),
      new Vector3(0.55, 0.14, -6.7),
      new Vector3(4.78, 0.08, -14.5),
      new Vector3(0.35, 0, -23.8),
      new Vector3(-1.65, -0.1, -35),
      new Vector3(3.15, -0.22, -48),
      new Vector3(-2.3, -0.36, -62.5),
      new Vector3(0.72, -0.52, -80),
      new Vector3(0.08, -0.72, -112),
    ],
    false,
    "catmullrom",
    0.5,
  );
}

export default function ExperienceScene({
  selection,
  material,
  showJourneyWorlds,
  theme,
  progressRef,
}: ExperienceSceneProps) {
  const curve = useMemo(createRiverCurve, []);
  const surface = useWaterSurface();
  const normals = useMemo(() => createWaterNormalTexture(), []);
  useEffect(() => () => normals.dispose(), [normals]);

  return (
    <>
      <Environment theme={theme} progressRef={progressRef} />
      <River
        surface={surface}
        curve={curve}
        material={material}
        normalTexture={normals}
        withBanks={showJourneyWorlds}
        theme={theme}
        progressRef={progressRef}
      />
      {showJourneyWorlds ? (
        <JourneyWorlds
          surface={surface}
          selection={selection}
          normals={normals}
          curve={curve}
          theme={theme}
          progressRef={progressRef}
        />
      ) : null}
      <CameraRig curve={curve} progressRef={progressRef} />
    </>
  );
}
