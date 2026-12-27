import { useEffect, useLayoutEffect, useRef, useState } from "react";
import LiquidExperience from "./experience/LiquidExperience";
import type { JourneyProgress } from "./experience/LiquidExperience";
import JourneyNarrative from "./journey/JourneyNarrative";
import { projects } from "./journey/projects";
import {
  JOURNEY_CHAPTERS,
  getActiveJourneyChapter,
  getJourneyChapterTextPresence,
} from "./journey/chapters";
import MaterialDebugPanel from "./MaterialDebugPanel";
import {
  DEFAULT_WATER_MATERIAL,
  isWaterMaterialVariant,
  type WaterMaterialVariant,
} from "./water/materialVariants";

export type ExperienceTheme = "night" | "morning";

// Match the travel of a bend to the mouse while preserving native touch scroll.
const DRAG_SCROLL_RATIO = 1.6;

function getInitialTheme(): ExperienceTheme {
  if (typeof window === "undefined") {
    return "night";
  }

  const queryTheme = new URLSearchParams(window.location.search).get("theme");

  if (queryTheme === "night" || queryTheme === "morning") {
    return queryTheme;
  }

  const storedTheme = window.localStorage.getItem("liquid-intelligence-theme");

  if (storedTheme === "night" || storedTheme === "morning") {
    return storedTheme;
  }

  return window.matchMedia("(prefers-color-scheme: light)").matches
    ? "morning"
    : "night";
}

function getInitialMaterial(): WaterMaterialVariant {
  if (typeof window === "undefined") {
    return DEFAULT_WATER_MATERIAL;
  }

  const material = new URLSearchParams(window.location.search).get("material");
  return isWaterMaterialVariant(material) ? material : DEFAULT_WATER_MATERIAL;
}

function getInitialProgress() {
  if (typeof window === "undefined") {
    return null;
  }

  const value = Number.parseFloat(
    new URLSearchParams(window.location.search).get("progress") ?? "",
  );

  return Number.isFinite(value) && value >= 0 && value <= 1 ? value : null;
}

function getInitialTypographyState() {
  if (typeof window === "undefined") {
    return false;
  }

  const params = new URLSearchParams(window.location.search);
  return params.get("typography") === "hidden" || params.get("capture") === "1";
}

function getInitialDebugState() {
  if (typeof window === "undefined") {
    return false;
  }

  return new URLSearchParams(window.location.search).get("debug") === "water";
}

export default function App() {
  const [initialProgress] = useState(getInitialProgress);
  const runwayRef = useRef<HTMLDivElement>(null);
  const grabOffset = useRef(0);
  const progressRef = useRef<JourneyProgress>({
    target: initialProgress ?? 0,
    current: initialProgress ?? 0,
    velocity: 0,
  });
  const progressOverrideRef = useRef<number | null>(initialProgress);
  const explicitMaterialRef = useRef(
    typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).has("material"),
  );
  const [theme, setTheme] = useState<ExperienceTheme>(getInitialTheme);
  const [material, setMaterial] =
    useState<WaterMaterialVariant>(getInitialMaterial);
  const [progressOverride, setProgressOverride] = useState<number | null>(
    initialProgress,
  );
  const [typographyHidden, setTypographyHidden] = useState(
    getInitialTypographyState,
  );
  const [debugWater] = useState(getInitialDebugState);
  const [activeChapterId, setActiveChapterId] = useState(
    () => getActiveJourneyChapter(initialProgress ?? 0).id,
  );
  const activeChapterRef = useRef(activeChapterId);
  const [branch, setBranch] = useState(1);
  const [expanded, setExpanded] = useState(false);
  const selection = {
    branch,
    expanded,
    toggle: () => setExpanded((open) => !open),
  };
  const nextProject = () => {
    setExpanded(false);
    setBranch((index) => (index + 1 < projects.length ? index + 1 : 1));
  };
  useEffect(() => {
    if (!expanded) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setExpanded(false);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [expanded]);
  const captureMode =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("capture") === "1";

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.material = material;
    document.documentElement.dataset.waterDebug = String(debugWater);
    window.localStorage.setItem("liquid-intelligence-theme", theme);

    const url = new URL(window.location.href);

    if (explicitMaterialRef.current || material !== DEFAULT_WATER_MATERIAL) {
      url.searchParams.set("material", material);
    } else {
      url.searchParams.delete("material");
    }

    url.searchParams.set("theme", theme);

    if (progressOverride === null) {
      url.searchParams.delete("progress");
    } else {
      url.searchParams.set("progress", progressOverride.toFixed(2));
    }

    if (typographyHidden) {
      url.searchParams.set("typography", "hidden");
    } else {
      url.searchParams.delete("typography");
    }

    window.history.replaceState({}, "", url);
  }, [debugWater, material, progressOverride, theme, typographyHidden]);

  useEffect(() => {
    document.documentElement.dataset.chapter = activeChapterId;
  }, [activeChapterId]);

  useEffect(() => {
    let runtimeErrorCount = 0;

    const recordRuntimeError = (event: ErrorEvent | PromiseRejectionEvent) => {
      runtimeErrorCount += 1;
      document.documentElement.dataset.runtimeErrors =
        String(runtimeErrorCount);
      document.documentElement.dataset.lastRuntimeError =
        event instanceof ErrorEvent
          ? event.message
          : String(event.reason ?? "Unhandled promise rejection");
    };

    document.documentElement.dataset.runtimeErrors = "0";
    delete document.documentElement.dataset.lastRuntimeError;
    window.addEventListener("error", recordRuntimeError);
    window.addEventListener("unhandledrejection", recordRuntimeError);

    return () => {
      window.removeEventListener("error", recordRuntimeError);
      window.removeEventListener("unhandledrejection", recordRuntimeError);
    };
  }, []);

  useLayoutEffect(() => {
    const runway = runwayRef.current;

    if (!runway) {
      return;
    }

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const coarsePointer = window.matchMedia("(pointer: coarse)");
    let frameId = 0;
    let previousTime = performance.now();
    let paintedProgress = -1;

    const scrollRange = () =>
      Math.max(1, document.documentElement.scrollHeight - window.innerHeight);

    // A deep link starts the journey at its native scroll position. Only
    // capture and material review need to hold a fixed frame.
    if (initialProgress !== null && !debugWater && !captureMode) {
      window.scrollTo({
        top: initialProgress * scrollRange(),
        behavior: "instant",
      });
      progressOverrideRef.current = null;
      setProgressOverride(null);
    }

    const updateTarget = () => {
      progressRef.current.target =
        progressOverrideRef.current ??
        Math.min(1, Math.max(0, window.scrollY / scrollRange()));
    };

    const renderProgress = (time: number) => {
      const delta = Math.min(
        0.05,
        Math.max(0.001, (time - previousTime) / 1000),
      );
      const previousProgress = progressRef.current.current;
      const targetProgress = progressRef.current.target;
      const response =
        reducedMotion.matches || progressOverrideRef.current !== null
          ? 1
          : 1 - Math.exp(-delta * (coarsePointer.matches ? 18 : 12));

      progressRef.current.current +=
        (targetProgress - progressRef.current.current) * response;

      if (Math.abs(targetProgress - progressRef.current.current) < 0.00001) {
        progressRef.current.current = targetProgress;
      }

      progressRef.current.velocity =
        (progressRef.current.current - previousProgress) / delta;
      previousTime = time;

      const progress = progressRef.current.current;
      frameId = window.requestAnimationFrame(renderProgress);
      if (progress === paintedProgress) return;
      paintedProgress = progress;

      runway.dataset.progress = progress.toFixed(3);

      for (const chapter of JOURNEY_CHAPTERS) {
        const presence = getJourneyChapterTextPresence(progress, chapter);
        runway.style.setProperty(
          `--chapter-${chapter.id}-presence`,
          presence.toFixed(5),
        );
      }

      const activeChapter = getActiveJourneyChapter(progress);
      runway.toggleAttribute(
        "data-between",
        getJourneyChapterTextPresence(progress, activeChapter) === 0,
      );

      if (activeChapter.id !== activeChapterRef.current) {
        activeChapterRef.current = activeChapter.id;
        setExpanded(false);
        setActiveChapterId(activeChapter.id);
      }
    };

    updateTarget();
    frameId = window.requestAnimationFrame(renderProgress);
    window.addEventListener("scroll", updateTarget, { passive: true });
    window.addEventListener("resize", updateTarget);

    return () => {
      window.cancelAnimationFrame(frameId);
      window.removeEventListener("scroll", updateTarget);
      window.removeEventListener("resize", updateTarget);
    };
  }, [captureMode, debugWater, initialProgress]);

  const nextTheme: ExperienceTheme = theme === "night" ? "morning" : "night";

  const selectProgress = (progress: number) => {
    progressOverrideRef.current = progress;
    progressRef.current.target = progress;
    progressRef.current.current = progress;
    progressRef.current.velocity = 0;
    setProgressOverride(progress);
  };

  const selectMaterial = (nextMaterial: WaterMaterialVariant) => {
    explicitMaterialRef.current = true;
    setMaterial(nextMaterial);
  };

  const restoreTypography = () => setTypographyHidden(false);

  return (
    <main
      className="experience"
      data-theme={theme}
      data-material={material}
      data-typography-hidden={typographyHidden}
      data-capture={captureMode}
      data-water-debug={debugWater}
    >
      <div
        className="canvas-shell"
        aria-hidden="true"
        onPointerDown={(event) => {
          if (
            material !== "fluid" ||
            event.pointerType !== "mouse" ||
            event.button !== 0 ||
            progressOverrideRef.current !== null
          )
            return;
          event.currentTarget.setPointerCapture(event.pointerId);
          grabOffset.current =
            window.scrollY - DRAG_SCROLL_RATIO * event.clientY;
        }}
        onPointerMove={(event) => {
          if (
            event.pointerType === "mouse" &&
            event.currentTarget.hasPointerCapture(event.pointerId)
          ) {
            window.scrollTo(
              0,
              grabOffset.current + DRAG_SCROLL_RATIO * event.clientY,
            );
          }
        }}
      >
        <LiquidExperience
          material={material}
          showJourneyWorlds={!debugWater}
          reading={expanded}
          theme={theme}
          progressRef={progressRef}
        />
      </div>

      <div
        ref={runwayRef}
        className="scroll-runway"
        data-chapter={activeChapterId}
      >
        <header className="interface-header">
          <div className="wordmark" aria-label="Zane">
            ZANE
          </div>

          <button
            className="theme-toggle"
            type="button"
            aria-label={`Switch to ${nextTheme} mode`}
            onClick={() => setTheme(nextTheme)}
          >
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.45"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <g className="theme-toggle__sun">
                <circle cx="12" cy="12" r="4.25" />
                <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5" />
              </g>
              <path
                className="theme-toggle__moon"
                d="M20.8 14A9 9 0 0 1 10 3.2 9 9 0 1 0 20.8 14Z"
              />
            </svg>
          </button>
        </header>

        <JourneyNarrative
          selection={selection}
          onNext={nextProject}
          activeChapterId={activeChapterId}
        />

        <p className="sr-only" aria-live="polite" aria-atomic="true">
          Now entering{" "}
          {
            JOURNEY_CHAPTERS.find((chapter) => chapter.id === activeChapterId)
              ?.label
          }
          .
        </p>
      </div>

      {debugWater ? (
        <MaterialDebugPanel
          material={material}
          theme={theme}
          progress={progressOverride}
          onMaterialChange={selectMaterial}
          onThemeChange={setTheme}
          onProgressChange={selectProgress}
          onHideTypography={() => setTypographyHidden(true)}
        />
      ) : null}

      {debugWater && typographyHidden && !captureMode ? (
        <button
          className="material-debug-restore"
          type="button"
          aria-label="Show DOM typography and comparison controls"
          onClick={restoreTypography}
        >
          <span aria-hidden="true" />
        </button>
      ) : null}
    </main>
  );
}
