export type Project = {
  id: string;
  title: string;
  discipline: string;
  summary: string;
  story: string;
  tools: string[];
  artwork: "pages" | "cards" | "drop" | { image: string };
  link?: { label: string; url: string };
};

// The first work occupies the river. All further works share the delta.
export const projects: Project[] = [
  {
    id: "bookcast",
    title: "BookCast AI",
    discipline: "Audio & AI",
    summary:
      "I built a local-first tool that turns a book into a conversation you can listen to.",
    story:
      "I wanted to hear two people talk through the ideas in a book. BookCast turns the text into a dialogue and produces an MP3 I can take with me.",
    tools: ["LangGraph", "FastAPI", "React"],
    artwork: "pages",
  },
  {
    id: "xiaobaiking",
    title: "XiaoBaiKing",
    discipline: "瞎掰王 · Multiplayer",
    summary:
      "A party game for a room full of friends, each playing on their own phone in WeChat.",
    story:
      "Every phone has its own view of the game. I worked on keeping them in sync so everyone moves to the next round together.",
    tools: ["WeChat Mini Program", "Real-time sync"],
    artwork: "cards",
  },
];

export type ProjectSelection = {
  branch: number;
  expanded: boolean;
  toggle: () => void;
};
