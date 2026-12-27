import type { CSSProperties } from "react";
import { projects, type ProjectSelection } from "./projects";
import {
  JOURNEY_CHAPTERS,
  type JourneyChapter,
  type JourneyChapterId,
} from "./chapters";

interface JourneyNarrativeProps {
  selection: ProjectSelection;
  onNext: () => void;
  activeChapterId: JourneyChapterId;
  onNavigate: (chapter: JourneyChapter) => void;
}

function ChapterIndex({
  activeChapterId,
  onNavigate,
}: Pick<JourneyNarrativeProps, "activeChapterId" | "onNavigate">) {
  return (
    <nav className="journey-index" aria-label="Journey chapters">
      <span className="journey-index__start" aria-hidden="true">
        01
      </span>
      <span className="journey-index__track" aria-hidden="true">
        <span className="journey-index__progress" />
      </span>

      <ol>
        {JOURNEY_CHAPTERS.map((chapter) => {
          const isActive = chapter.id === activeChapterId;
          const style = {
            "--chapter-position": chapter.focus,
          } as CSSProperties;

          return (
            <li key={chapter.id} style={style}>
              <button
                type="button"
                aria-current={isActive ? "step" : undefined}
                aria-label={`Go to ${chapter.label}, chapter ${chapter.index + 1} of ${JOURNEY_CHAPTERS.length}`}
                onClick={() => onNavigate(chapter)}
              >
                <span className="journey-index__dot" aria-hidden="true" />
                <span className="journey-index__number" aria-hidden="true">
                  {String(chapter.index + 1).padStart(2, "0")}
                </span>
                <span className="journey-index__label" aria-hidden="true">
                  {chapter.label}
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      <span className="journey-index__end" aria-hidden="true">
        05
      </span>
    </nav>
  );
}

function ProjectStory({
  chapter,
  selection,
  activeChapterId,
  onNext,
}: Pick<JourneyNarrativeProps, "activeChapterId" | "selection" | "onNext"> & {
  chapter: (typeof JOURNEY_CHAPTERS)[2] | (typeof JOURNEY_CHAPTERS)[3];
}) {
  const branch = chapter.id === "confluence";
  const project = projects[branch ? selection.branch : 0];
  const active = activeChapterId === chapter.id;
  const expanded = active && selection.expanded;
  const canCycle = branch && projects.length > 2;
  const titleId = chapter.id + "-title";
  const bodyId = chapter.id + "-body";
  return (
    <section
      className={`chapter work chapter--${chapter.id}`}
      aria-labelledby={titleId}
      aria-hidden={!active}
      inert={!active}
    >
      <p className="chapter__label">
        0{chapter.index + 1}
        {project && (
          <>
            <span>{chapter.label}</span>
            <span>{project.discipline}</span>
          </>
        )}
      </p>
      {project ? (
        <>
          <h2 id={titleId} className="work__title" key={project.id}>
            {project.title}
          </h2>
          <div className="work__info">
            <div
              className="work__copy"
              id={bodyId}
              aria-live="polite"
              aria-atomic="true"
            >
              <p key={project.id + expanded}>
                {expanded ? project.story : project.summary}
              </p>
              {expanded && (
                <p className="work__tools">{project.tools.join("   ·   ")}</p>
              )}
            </div>
            <div className="work__actions">
              <button
                type="button"
                aria-controls={bodyId}
                aria-expanded={expanded}
                onClick={selection.toggle}
              >
                {expanded ? "Show less" : "Project story"}
                <span className="work__plus" aria-hidden="true" />
              </button>
              {expanded && project.link && (
                <a href={project.link.url} rel="noreferrer" target="_blank">
                  {project.link.label} <span aria-hidden="true">↗</span>
                </a>
              )}
              {canCycle && (
                <button type="button" onClick={onNext}>
                  Next work
                  <svg
                    width="22"
                    height="12"
                    viewBox="0 0 22 12"
                    aria-hidden="true"
                  >
                    <path
                      d="M0 6h20M15 1l5 5-5 5"
                      fill="none"
                      stroke="currentColor"
                    />
                  </svg>
                </button>
              )}
            </div>
          </div>
        </>
      ) : (
        <h2 id={titleId}>{chapter.label}</h2>
      )}
    </section>
  );
}

export default function JourneyNarrative({
  selection,
  onNext,
  activeChapterId,
  onNavigate,
}: JourneyNarrativeProps) {
  const oceanIsActive = activeChapterId === "ocean";

  return (
    <>
      <ChapterIndex activeChapterId={activeChapterId} onNavigate={onNavigate} />

      <section
        className="chapter chapter--origin"
        aria-labelledby="origin-title"
        aria-hidden={activeChapterId !== "origin"}
      >
        <p className="chapter__label">Liquid Intelligence</p>
        <h1 id="origin-title">
          <span>Intelligence</span>
          <span>is alive.</span>
        </h1>
        <p className="chapter__role">Zane · Software Engineer</p>
        <p className="chapter__body">
          I build AI tools, multiplayer games
          <br />
          and interactive worlds in Shanghai.
        </p>
      </section>

      <section
        className="chapter chapter--stream"
        aria-labelledby="stream-title"
        aria-hidden={activeChapterId !== "stream"}
      >
        <p className="chapter__label">
          02 <span>Source</span>
        </p>
        <h2 id="stream-title">
          One small <em>question.</em>
        </h2>
        <p className="chapter__body">
          Could scrolling feel like following a river? I drew a curve and put a
          camera at its source.
        </p>
      </section>

      <ProjectStory
        chapter={JOURNEY_CHAPTERS[2]}
        selection={selection}
        activeChapterId={activeChapterId}
        onNext={onNext}
      />
      <ProjectStory
        chapter={JOURNEY_CHAPTERS[3]}
        selection={selection}
        activeChapterId={activeChapterId}
        onNext={onNext}
      />

      <section
        className="chapter chapter--ocean"
        aria-labelledby="ocean-title"
        aria-hidden={!oceanIsActive}
      >
        <div className="chapter__intro">
          <p className="chapter__label">
            05 <span>Ocean</span>
          </p>
          <h2 id="ocean-title">Let’s talk.</h2>
          <p className="chapter__body">Have a project in mind?</p>
          <a
            className="ocean-email"
            href="mailto:wzengze@163.com"
            tabIndex={oceanIsActive ? 0 : -1}
          >
            wzengze@163.com <span aria-hidden="true">↗</span>
          </a>
        </div>
        <div className="ocean-manifesto" aria-label="The current continues.">
          <span>The current</span>
          <em>continues.</em>
        </div>
        <div className="chapter__links contact-rail" aria-label="Contact links">
          <a
            href="https://github.com/zengzew"
            target="_blank"
            rel="noreferrer"
            tabIndex={oceanIsActive ? 0 : -1}
          >
            GitHub
            <span aria-hidden="true">↗</span>
          </a>

          <span className="contact-rail__location">Shanghai, China</span>
        </div>
      </section>
    </>
  );
}
