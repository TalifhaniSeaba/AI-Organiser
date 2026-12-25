export default function Home() {
  return (
    <main className="shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="AI Organiser home">
          <span className="brand-mark">a</span>
          <span>organiser</span>
        </a>
        <span className="status"><i /> Your space, ready to grow</span>
      </header>

      <section className="hero" aria-labelledby="welcome-title">
        <div className="eyebrow"><span>✳</span> A little more room to think</div>
        <h1 id="welcome-title">Make space for<br /><em>what matters.</em></h1>
        <p className="intro">One thoughtful place for your school days, your work, and everything that connects them.</p>

        <div className="workspace-grid" aria-label="Planned workspaces">
          <article className="workspace-card school">
            <div className="card-icon" aria-hidden="true">✎</div>
            <div className="card-copy">
              <span className="card-kicker">YOUR LEARNING SPACE</span>
              <h2>School</h2>
              <p>Classes, assignments, and the ideas you’re growing.</p>
            </div>
            <span className="card-arrow" aria-hidden="true">↗</span>
          </article>
          <article className="workspace-card work">
            <div className="card-icon" aria-hidden="true">⌘</div>
            <div className="card-copy">
              <span className="card-kicker">YOUR WORK SPACE</span>
              <h2>Work</h2>
              <p>Projects, priorities, and the next good move.</p>
            </div>
            <span className="card-arrow" aria-hidden="true">↗</span>
          </article>
        </div>
        <p className="setup-note"><span aria-hidden="true">✦</span> Your spaces will remember where you left off.</p>
      </section>

      <footer className="footer">
        <span>Less juggling. More doing.</span>
        <span className="footer-divider" />
        <span>School + Work + You</span>
      </footer>
    </main>
  );
}
