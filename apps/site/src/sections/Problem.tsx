export function Problem() {
  return (
    <section
      id="problem"
      className="section section--ink problem"
      aria-labelledby="problem-title"
    >
      <div className="container">
        <div className="meta-row">
          <span className="meta-row__left">
            <span className="meta-row__index">02</span>
            <span aria-hidden="true">/</span>
            <span>The problem</span>
          </span>
          <span>Fragmented context</span>
        </div>

        <div className="problem__head">
          <h2
            id="problem-title"
            className="display-lg problem__title"
            data-motion-lines
          >
            <span className="line-mask">
              <span className="line">Your project lives</span>
            </span>
            <span className="line-mask">
              <span className="line">in too many places.</span>
            </span>
          </h2>
          <p className="problem__intro lead" data-reveal="up">
            Requirements live in documents. Architecture lives in diagrams.
            Decisions live in chat. Every tool builds its own partial picture of
            the work.
          </p>
        </div>

        <div className="problem__stage" data-reveal-group>
          <div className="problem__grid">
            {/* Documents */}
            <article
              className="fragment fragment--docs"
              data-reveal="up"
            >
              <div className="fragment__card">
                <div className="fragment__top">
                  <span className="mono-label">Documents</span>
                  <span className="fragment__chip">requirements.md</span>
                </div>
                <div className="fragment__doc" aria-hidden="true">
                  <span className="fragment__doc-line" style={{ width: "82%" }} />
                  <span className="fragment__doc-line" style={{ width: "64%" }} />
                  <span className="fragment__doc-line fragment__doc-line--accent" style={{ width: "74%" }} />
                  <span className="fragment__doc-line" style={{ width: "48%" }} />
                  <span className="fragment__doc-line" style={{ width: "58%" }} />
                </div>
                <h3 className="fragment__title">Requirements and decisions.</h3>
                <p className="fragment__text">
                  Written down once. Updated somewhere else.
                </p>
              </div>
              <span className="fragment__tail" aria-hidden="true" />
            </article>

            {/* Diagrams */}
            <article
              className="fragment fragment--diagrams"
              data-reveal="up"
            >
              <div className="fragment__card">
                <div className="fragment__top">
                  <span className="mono-label">Diagrams</span>
                  <span className="fragment__chip">architecture.excalidraw</span>
                </div>
                <div className="fragment__diagram" aria-hidden="true">
                  <svg viewBox="0 0 300 104" role="presentation">
                    <rect x="8" y="30" width="76" height="44" rx="10" className="frag-node frag-node--lilac" />
                    <rect x="116" y="8" width="76" height="44" rx="10" className="frag-node" />
                    <rect x="222" y="48" width="70" height="44" rx="10" className="frag-node frag-node--sage" />
                    <path d="M84 52 C 100 52, 100 30, 116 30" className="frag-line" />
                    <path d="M192 30 C 214 30, 210 68, 222 70" className="frag-line" />
                    <path
                      d="M46 74 C 50 96, 86 100, 108 96"
                      className="frag-line frag-line--broken"
                    />
                    <circle cx="112" cy="96" r="3.5" className="frag-dot" />
                    <text x="26" y="56" className="frag-label">API</text>
                    <text x="126" y="34" className="frag-label">Auth</text>
                    <text x="236" y="74" className="frag-label">Data</text>
                  </svg>
                </div>
                <h3 className="fragment__title">Architecture and relationships.</h3>
                <p className="fragment__text">
                  A diagram that lives apart from the code and the reasons behind it.
                </p>
              </div>
              <span className="fragment__tail fragment__tail--right" aria-hidden="true" />
            </article>

            {/* Conversations */}
            <article
              className="fragment fragment--chats"
              data-reveal="up"
            >
              <div className="fragment__card">
                <div className="fragment__top">
                  <span className="mono-label">Conversations</span>
                  <span className="fragment__chip">3 threads</span>
                </div>
                <div className="fragment__chat" aria-hidden="true">
                  <p className="chat-bubble chat-bubble--ask">
                    Where does authentication live?
                  </p>
                  <p className="chat-bubble chat-bubble--reply">
                    In the auth service — I think.
                  </p>
                </div>
                <h3 className="fragment__title">Scattered AI context.</h3>
                <p className="fragment__text">
                  Every conversation starts from zero, with a different partial story.
                </p>
              </div>
              <span className="fragment__tail fragment__tail--down" aria-hidden="true" />
            </article>

            {/* Files */}
            <article
              className="fragment fragment--files"
              data-reveal="up"
            >
              <div className="fragment__card">
                <div className="fragment__top">
                  <span className="mono-label">Files</span>
                  <span className="fragment__chip">/project-assets</span>
                </div>
                <ul className="fragment__files" aria-hidden="true">
                  <li>
                    <span className="file-glyph" />
                    schema.sql
                  </li>
                  <li>
                    <span className="file-glyph file-glyph--lilac" />
                    brand-system.fig
                  </li>
                  <li>
                    <span className="file-glyph file-glyph--sage" />
                    decisions.pdf
                  </li>
                </ul>
                <h3 className="fragment__title">Assets and project material.</h3>
                <p className="fragment__text">
                  Folder names remember what the project forgot.
                </p>
              </div>
              <span className="fragment__tail" aria-hidden="true" />
            </article>

            {/* Annotation */}
            <aside className="problem__zero" data-reveal="fade">
              <p className="problem__zero-value" aria-hidden="true">
                0
              </p>
              <p className="mono-label problem__zero-label">
                shared understanding
                <br />
                between tools
              </p>
            </aside>
          </div>
        </div>

        <div className="problem__statement-wrap">
          <p className="problem__statement" data-reveal="up">
            The problem isn&rsquo;t that you have too many tools. It&rsquo;s
            that they don&rsquo;t <em>share an understanding</em> of your work.
          </p>
          <p className="mono-label problem__aside" data-reveal="fade">
            Every tool has its own understanding of the project. None of them
            has the whole one.
          </p>
        </div>
      </div>
    </section>
  );
}
