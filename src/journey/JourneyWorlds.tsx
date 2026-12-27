import { useEffect, useState } from "react";
import type { MutableRefObject } from "react";
import { useThree } from "@react-three/fiber";
import type { CatmullRomCurve3, Texture } from "three";
import type { ExperienceTheme } from "../App";
import type { JourneyProgress } from "../experience/LiquidExperience";
import RiverBanks from "../experience/RiverBanks";
import RiverWorld from "./worlds/RiverWorld";
import ConfluenceWorld from "./worlds/ConfluenceWorld";
import OceanWorld from "./worlds/OceanWorld";
import OriginWorld from "./worlds/OriginWorld";
import StreamWorld from "./worlds/StreamWorld";
import ProjectArtwork from "./ProjectArtwork";
import type { ProjectSelection } from "./projects";
import type { WaterSurface } from "../water/useWaterSurface";

interface JourneyWorldsProps {
  selection: ProjectSelection;
  surface: WaterSurface;
  curve: CatmullRomCurve3;
  progressRef: MutableRefObject<JourneyProgress>;
  theme: ExperienceTheme;
  normals: Texture;
}

export default function JourneyWorlds({
  selection,
  surface,
  curve,
  normals,
  progressRef,
  theme,
}: JourneyWorldsProps) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const [reducedMotion, setReducedMotion] = useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );

  // Prepare the hidden river folds and sea before the scroll reaches them.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      void gl.compileAsync(scene, camera);
    });
    return () => cancelAnimationFrame(frame);
  }, [gl, scene, camera]);

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updatePreference = () => setReducedMotion(preference.matches);

    preference.addEventListener("change", updatePreference);
    return () => preference.removeEventListener("change", updatePreference);
  }, []);

  const worldProps = {
    curve,
    progressRef,
    reducedMotion,
    theme,
  };

  return (
    <>
      <RiverBanks {...worldProps} />
      <OriginWorld {...worldProps} />
      <StreamWorld {...worldProps} />
      <RiverWorld {...worldProps} />
      <ConfluenceWorld {...worldProps} />
      <OceanWorld {...worldProps} normals={normals} surface={surface} />
      <ProjectArtwork {...worldProps} selection={selection} surface={surface} />
    </>
  );
}
