import Link from "next/link";

export default function Home() {
  return (
    <main className="shell">
      <header className="topbar">
        <Link className="brand" href="/" aria-label="AI Organiser home">
          <span className="brand-mark">a</span>
          <span>AI Organiser</span>
        </Link>
        <nav className="account-actions" aria-label="Account">
          <Link className="login-link" href="/login">Log in</Link>
          <Link className="signup-link" href="/signup">Sign up</Link>
        </nav>
      </header>

      <section className="hero" aria-labelledby="welcome-title">
        <div className="eyebrow"><span>✳</span> Your school and work, in one place</div>
        <h1 id="welcome-title">Log in. Choose your space.<br /><em>Pick up where you left off.</em></h1>
        <p className="intro">Choose School or Work each time you sign in. Your progress stays saved in each space, ready for whenever you return.</p>

        <ol className="journey" aria-label="How AI Organiser works">
          <li className="journey-step">
            <span className="step-number">01</span>
            <span className="step-copy"><strong>Log in</strong><small>Open your account</small></span>
          </li>
          <li className="journey-step">
            <span className="step-number">02</span>
            <span className="step-copy"><strong>Choose a mode</strong><small>School or Work</small></span>
          </li>
          <li className="journey-step">
            <span className="step-number">03</span>
            <span className="step-copy"><strong>Continue your progress</strong><small>Your saved work is waiting</small></span>
          </li>
        </ol>

        <div className="modes-heading">Your modes, ready to choose after sign in</div>

        <div className="workspace-grid" aria-label="Available modes">
          <article className="workspace-card school">
            <div className="card-icon" aria-hidden="true">✎</div>
            <div className="card-copy">
              <span className="card-kicker">YOUR LEARNING MODE</span>
              <h2>School</h2>
              <p>Classes, assignments, and the ideas you’re growing.</p>
            </div>
            <span className="mode-tag">Saved separately</span>
          </article>
          <article className="workspace-card work">
            <div className="card-icon" aria-hidden="true">⌘</div>
            <div className="card-copy">
              <span className="card-kicker">YOUR WORK MODE</span>
              <h2>Work</h2>
              <p>Projects, priorities, and the next good move.</p>
            </div>
            <span className="mode-tag">Saved separately</span>
          </article>
        </div>
        <p className="setup-note"><span aria-hidden="true">✦</span> Shared tools can connect what matters across both modes.</p>
      </section>

      <footer className="footer">
        <span>Less juggling. More doing.</span>
        <span className="footer-divider" />
        <span>School + Work + You</span>
      </footer>
    </main>
  );
}
