import { Link } from 'react-router-dom';

export default function Home() {
  return (
    <div className="page home">
      <section className="hero">
        <div className="hero-inner">
          <div className="hero-copy">
            <span className="badge">Tornado Video Editor</span>
            <h1>AI-assisted video editing for Android.</h1>
            <p className="lead">
              Start with a local project, bring in your media, and ask Gemini for
              an edit plan. Preview and render an MP4 on your Android device;
              your source media stays local by default.
            </p>
            <div className="hero-actions">
              <Link to="/downloads" className="button button-primary button-large">Check Android availability</Link>
              <Link to="/features" className="button button-ghost button-large">Explore features</Link>
            </div>
            <div className="platforms">
              <span className="chip">Built for Android</span>
              <span className="chip">Projects stored locally</span>
              <span className="chip">AI-assisted edit plans</span>
            </div>
          </div>
          <div className="hero-visual" aria-label="Tornado editing workflow">
            <div className="workflow-preview">
              <div className="workflow-topline"><span className="workflow-mark">T</span><span>Made for your creative flow</span></div>
              <div className="workflow-step">
                <span className="workflow-index">01</span>
                <div><strong>Start with a project</strong><small>Keep your work on your device</small></div>
              </div>
              <div className="workflow-step">
                <span className="workflow-index">02</span>
                <div><strong>Bring in your media</strong><small>Images, video, and audio</small></div>
              </div>
              <div className="workflow-step">
                <span className="workflow-index">03</span>
                <div><strong>Shape it with a prompt</strong><small>Review an AI-generated edit plan</small></div>
              </div>
              <div className="workflow-step">
                <span className="workflow-index">04</span>
                <div><strong>Preview and export</strong><small>Render an MP4 on Android</small></div>
              </div>
            </div>
            <p className="preview-caption">An overview of the implemented Android workflow, not a product screenshot.</p>
          </div>
        </div>
      </section>

      <section className="features">
        <h2 className="section-title">Implemented in the Android app</h2>
        <div className="feature-grid">
          {[
            {
              number: '01',
              title: 'Tornado account (Supabase auth)',
              body: 'Sign in with email and password. Your session is retained and your identity is verified server-side on every request.',
            },
            {
              number: '02',
              title: 'Credit balance & ledger',
              body: 'Your credit balance is read from the server-authoritative ledger. Credits are never modified on the device.',
            },
            {
              number: '03',
              title: 'Optional rewarded ads',
              body: 'Earn credits through optional rewarded ads when available. Rewards are granted only after the backend verifies the ad provider\'s server-side callback.',
            },
          ].map((f) => (
            <article key={f.title} className="feature-card">
              <div className="feature-number">{f.number}</div>
              <h3>{f.title}</h3>
              <p>{f.body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="platforms">
        <h2 className="section-title">Platforms</h2>
        <div className="platform-grid">
          <div className="platform-card">
            <h3>Android application</h3>
            <p>A local-first editing workflow with account, AI planning, preview, and export features.</p>
            <ul className="platform-list">
              <li>Email/password sign-in with session persistence</li>
              <li>Local project management and media import</li>
              <li>Gemini-assisted composition plans from chat prompts</li>
              <li>On-device preview and MP4 export</li>
              <li>Optional rewarded ads, subject to backend verification</li>
            </ul>
          </div>
          <div className="platform-card">
            <h3>Supabase-powered account backend</h3>
            <p>One shared backend for authentication, credits, Gemini AI requests, model configuration, and admin operations.</p>
            <ul className="platform-list">
              <li>Email authentication</li>
              <li>Server-verified credit ledger</li>
              <li>Encrypted Gemini API-key storage</li>
              <li>Admin dashboard on the website</li>
            </ul>
          </div>
        </div>
      </section>

      <section className="privacy">
        <h2 className="section-title">Privacy by design</h2>
        <p>
          Your account data and credit ledger are managed by the backend; the app
          keeps project media on your device by default. AI prompts and relevant
          asset details are sent to Gemini when you request an edit plan.
        </p>
        <div className="download-cta">
          <Link to="/downloads" className="button button-primary button-large">Check Android release status</Link>
          <p className="cta-note">The Downloads page lists only complete published releases; development builds are never offered.</p>
        </div>
      </section>
    </div>
  );
}
