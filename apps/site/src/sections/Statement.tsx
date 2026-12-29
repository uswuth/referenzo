const PRINCIPLES = [
  { index: "01", label: "Think in structure" },
  { index: "02", label: "Build with context" },
  { index: "03", label: "Execute with clarity" },
];

export function Statement() {
  return (
    <section
      id="statement"
      className="section section--ink statement"
      aria-labelledby="statement-title"
    >
      <div className="container">
        <div className="meta-row">
          <span className="meta-row__left">
            <span className="meta-row__index">08</span>
            <span aria-hidden="true">/</span>
            <span>Principle</span>
          </span>
          <span>Structure · Context · Execution</span>
        </div>

        <div className="statement__body">
          <h2
            id="statement-title"
            className="statement__title"
            data-motion-lines
          >
            <span className="line-mask">
              <span className="line">Build with intention.</span>
            </span>
            <span className="line-mask">
              <span className="line">
                Keep knowledge <em>connected.</em>
              </span>
            </span>
            <span className="line-mask">
              <span className="line">Let tools work with context.</span>
            </span>
          </h2>

          <p className="statement__aside" aria-hidden="true">
            R / 001 — A principle, not a feature
          </p>
        </div>

        <ul className="statement__foot" data-reveal-group>
          {PRINCIPLES.map((item) => (
            <li key={item.index} className="statement__foot-item" data-reveal="up">
              <span className="statement__foot-num">{item.index}</span>
              <span>{item.label}</span>
            </li>
          ))}
          <li className="statement__foot-code" data-reveal="fade">
            R / 001
          </li>
        </ul>
      </div>
    </section>
  );
}
