import { projects, type ProjectSelection } from "./projects";
import { JOURNEY_CHAPTERS, type JourneyChapterId } from "./chapters";

interface JourneyNarrativeProps {
  selection: ProjectSelection;
  onNext: () => void;
  activeChapterId: JourneyChapterId;
}

function ProjectStory({
  chapter,
  selection,
  activeChapterId,
  onNext,
}: JourneyNarrativeProps & {
  chapter: (typeof JOURNEY_CHAPTERS)[2] | (typeof JOURNEY_CHAPTERS)[3];
}) {
  const branch = chapter.id === "confluence";
  const project = projects[branch ? selection.branch : 0];
  if (!project) return null;

  const active = activeChapterId === chapter.id;
  const expanded = active && selection.expanded;
  const titleId = chapter.id + "-title";
  const bodyId = chapter.id + "-body";
  return (
    <section
      className={`chapter work chapter--${chapter.id}`}
      aria-labelledby={titleId}
      aria-hidden={!active}
      inert={!active}
    >
      <p className="chapter__label">{project.discipline}</p>
      <div className="work__heading">
        <h2 id={titleId} key={project.id}>
          <button
            className="work__toggle"
            type="button"
            aria-controls={bodyId}
            aria-label={`${expanded ? "Collapse" : "Read"} ${project.title} story`}
            aria-expanded={expanded}
            onClick={selection.toggle}
          >
            {project.title}
            <span className="work__plus" aria-hidden="true" />
          </button>
        </h2>
        {branch && projects.length > 2 && (
          <button
            type="button"
            className="icon-action"
            aria-label="Next work"
            onClick={onNext}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M3 12h18m-7-7 7 7-7 7" />
            </svg>
          </button>
        )}
      </div>
      {expanded && project.artwork && (
        <img
          className="work__image"
          src={project.artwork.image}
          alt={project.title}
        />
      )}
      <div
        className="work__info"
        id={bodyId}
        aria-live="polite"
        aria-atomic="true"
      >
        <p aria-hidden={expanded}>{project.summary}</p>
        <div aria-hidden={!expanded} inert={!expanded}>
          <p>{project.story}</p>
          <p className="work__tools">{project.tools.join("   ·   ")}</p>
          {project.link && (
            <a
              className="icon-action"
              href={project.link.url}
              aria-label={project.link.label}
              rel="noreferrer"
              target="_blank"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M5 19 19 5M6 5h13v13" />
              </svg>
            </a>
          )}
        </div>
      </div>
    </section>
  );
}

export default function JourneyNarrative(props: JourneyNarrativeProps) {
  const oceanIsActive = props.activeChapterId === "ocean";
  return (
    <>
      <section
        className="chapter chapter--origin"
        aria-labelledby="origin-title"
        aria-hidden={props.activeChapterId !== "origin"}
      >
        <h1 id="origin-title">
          <span>Intelligence</span>
          <span>is alive.</span>
        </h1>
        <p className="chapter__role">Software Engineer · Shanghai</p>
      </section>

      <ProjectStory chapter={JOURNEY_CHAPTERS[2]} {...props} />
      <ProjectStory chapter={JOURNEY_CHAPTERS[3]} {...props} />

      <section
        className="chapter chapter--ocean"
        aria-labelledby="ocean-title"
        aria-hidden={!oceanIsActive}
        inert={!oceanIsActive}
      >
        <h2 id="ocean-title">Let’s talk.</h2>
        <div className="chapter__links">
          <a
            className="icon-action"
            href="mailto:wzengze@163.com"
            aria-label="Email wzengze@163.com"
            title="wzengze@163.com"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="2.25" y="4.5" width="19.5" height="15" rx="2" />
              <path d="m3 6 8 6.2a1.6 1.6 0 0 0 2 0L21 6" />
            </svg>
          </a>
          <a
            className="icon-action"
            href="https://github.com/zengzew"
            target="_blank"
            rel="noreferrer"
            aria-label="GitHub profile"
            title="GitHub"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M9 21v-2.5c-3 .9-4.3-.2-5-1.7-.4-.9-1-1.5-1.8-1.8M9 18.5c0-1.1.1-1.9.9-2.6-4.4-.5-7-2.5-7-6.4 0-1.6.6-3 1.7-4.1-.4-1.3-.2-2.6.1-3.4 1.5 0 3.1.8 4.1 1.5a13 13 0 0 1 6.4 0c1-.7 2.6-1.5 4.1-1.5.3.8.5 2.1.1 3.4a5.8 5.8 0 0 1 1.7 4.1c0 3.9-2.6 5.9-7 6.4.8.7.9 1.6.9 2.8V21" />
            </svg>
          </a>
        </div>
      </section>
    </>
  );
}
