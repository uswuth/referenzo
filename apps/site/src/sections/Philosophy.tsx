import { PhilosophyVisual } from "@/components/PhilosophyVisual";

export function Philosophy() {
  return (
    <section
      id="philosophy"
      className="section section--paper philosophy"
      aria-labelledby="philosophy-title"
    >
      <div className="container">
        <div className="meta-row">
          <span className="meta-row__left">
            <span className="meta-row__index">03</span>
            <span aria-hidden="true">/</span>
            <span>The idea</span>
          </span>
          <span>Structure before features</span>
        </div>

        <div className="philosophy__head">
          <h2
            id="philosophy-title"
            className="display-lg philosophy__title"
            data-motion-lines
          >
            <span className="line-mask">
              <span className="line">A project is</span>
            </span>
            <span className="line-mask">
              <span className="line">
                <em>more than</em> a
              </span>
            </span>
            <span className="line-mask">
              <span className="line">collection of files.</span>
            </span>
          </h2>

          <div className="philosophy__aside">
            <p className="philosophy__intro" data-reveal="up">
              Projects have structure. Relationships. Rules. Context. When
              those connections are visible, information becomes something you
              can actually work with.
            </p>
            <p className="mono-label philosophy__note" data-reveal="fade">
              Not more files. More meaning.
            </p>
          </div>
        </div>

        <PhilosophyVisual />

        <div className="philosophy__foot">
          <p className="philosophy__statement" data-reveal="up">
            Structure is what turns information into{" "}
            <em>understanding.</em>
          </p>
          <p className="philosophy__foot-note mono-label" data-reveal="fade">
            <span aria-hidden="true">→</span> A connected project, not a folder
            of fragments.
          </p>
        </div>
      </div>
    </section>
  );
}
