import { lazy, Suspense, useSyncExternalStore, type MutableRefObject } from "react";
import { Canvas } from "@react-three/fiber";
import {
  ACESFilmicToneMapping,
  SRGBColorSpace,
  type WebGLRenderer,
} from "three";
import type { ExperienceTheme } from "../App";
import type { WaterMaterialVariant } from "../water/materialVariants";
import LunarLandscape from "./LunarLandscape";
import FrameMonitor from "./FrameMonitor";

// Load terrain, water textures and reflection passes only for material comparisons.
const ExperienceScene = lazy(() => import("./ExperienceScene"));

function watchViewport(resize: () => void) {
  window.addEventListener("resize", resize);
  return () => window.removeEventListener("resize", resize);
}

// Allow native 3x rendering on phones. Above four megapixels, taper the
// extra resolution back to the existing 2x ceiling for larger displays.
function landscapeDprLimit() {
  const pixels = window.innerWidth * window.innerHeight;
  return Math.min(3, Math.max(2, Math.sqrt(4_000_000 / pixels)));
}

export interface JourneyProgress {
  target: number;
  current: number;
  velocity: number;
}

interface LiquidExperienceProps {
  material: WaterMaterialVariant;
  showJourneyWorlds: boolean;
  reading: boolean;
  theme: ExperienceTheme;
  progressRef: MutableRefObject<JourneyProgress>;
}

function configureRenderer(renderer: WebGLRenderer) {
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.transmissionResolutionScale = 0.5;
  renderer.info.autoReset = false;
}

export default function LiquidExperience({
  material,
  showJourneyWorlds,
  reading,
  theme,
  progressRef,
}: LiquidExperienceProps) {
  const dprLimit = useSyncExternalStore(watchViewport, landscapeDprLimit, () => 2);
  return (
    <Canvas
      camera={{ fov: 42, near: 0.08, far: 140, position: [0, 11, -2] }}
      dpr={[1, material === "fluid" ? dprLimit : 1.25]}
      flat={false}
      gl={{
        alpha: false,
        antialias: true,
        depth: true,
        powerPreference: "high-performance",
        stencil: false,
      }}
      performance={{ min: 0.65 }}
      onCreated={({ gl }) => {
        configureRenderer(gl);
        Reflect.set(window, "__LIQUID_RENDERER__", gl);
      }}
    >
      {material === "fluid" ? (
        <LunarLandscape
          theme={theme}
          progressRef={progressRef}
          reading={reading}
        />
      ) : (
        <Suspense fallback={null}>
          <ExperienceScene
            material={material}
            showJourneyWorlds={showJourneyWorlds}
            theme={theme}
            progressRef={progressRef}
          />
        </Suspense>
      )}
      <FrameMonitor />
    </Canvas>
  );
}
