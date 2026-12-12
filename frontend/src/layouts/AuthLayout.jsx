import { Outlet } from "react-router-dom";

export function AuthLayout() {
  return <main className="auth-shell">
    <header className="auth-brand"><span className="brand-mark brand-mark-logo"><img className="brand-logo" src="/neuroverse-logo.png" alt="" /></span><span>NeuroVerse <small>Access Portal</small></span></header>
    <section className="auth-stage">
      <aside className="auth-story" aria-label="NeuroVerse secure workspace">
        <div className="auth-story-kicker"><span className="auth-live-dot" /> ENGINEERING DIGITAL GROWTH</div>
        <h2>Secure systems.<br />Confident teams.</h2>
        <p>A trusted workspace to manage user access, roles, and permissions with clarity at every step.</p>
        <div className="security-visual" aria-hidden="true">
          <span className="visual-orbit visual-orbit-one" />
          <span className="visual-orbit visual-orbit-two" />
          <span className="visual-orbit visual-orbit-three" />
          <div className="visual-core"><img className="visual-logo" src="/neuroverse-logo.png" alt="" /><small>NEUROVERSE</small></div>
          <div className="visual-chip visual-chip-users"><i />Identity layer</div>
          <div className="visual-chip visual-chip-roles"><i />Role controls</div>
          <div className="visual-chip visual-chip-shield"><i />Verified access</div>
        </div>
        <div className="auth-story-note"><span className="auth-check" aria-hidden="true">✓</span><span><strong>Built for secure operations</strong><small>Every protected action respects your role.</small></span></div>
      </aside>
      <div className="auth-content"><Outlet /></div>
    </section>
    <footer className="auth-footer"><span>NeuroVerse Software Solutions LLP</span><span>Where innovation meets passion</span></footer>
  </main>;
}
