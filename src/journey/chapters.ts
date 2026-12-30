import { MathUtils } from "three";

// The invitation shares the summit. Only the caption changes at the end.
export const JOURNEY_CHAPTERS = [
  { id: "origin", label: "Highlands", start: 0 },
  { id: "desert", label: "Desert", start: 0.25 },
  { id: "summit", label: "Summit", start: 0.61 },
] as const;

export type JourneyChapterId = (typeof JOURNEY_CHAPTERS)[number]["id"];
export type CaptionId = JourneyChapterId | "contact";

export function getActiveCaption(progress: number): CaptionId {
  if (progress >= 0.91) return "contact";
  if (progress >= JOURNEY_CHAPTERS[2].start) return "summit";
  if (progress >= JOURNEY_CHAPTERS[1].start) return "desert";
  return "origin";
}

// Give each crossing an interval with only the landscape in view.
export function getCaptionPresence(progress: number, caption: CaptionId) {
  const fade = (start: number, end: number) =>
    MathUtils.smoothstep(progress, start, end);

  switch (caption) {
    case "origin":
      return 1 - fade(0.11, 0.225);
    case "desert":
      return fade(0.27, 0.36) * (1 - fade(0.50, 0.595));
    case "summit":
      return fade(0.63, 0.72) * (1 - fade(0.815, 0.898));
    case "contact":
      return fade(0.935, 0.985);
  }
}
