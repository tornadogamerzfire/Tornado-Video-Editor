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
              The Android app is the supported client, backed by a Supabase account
              system with a server-verified credit ledger. The chat-based editing
              workflow is the product's next milestone — subscribe or follow release
              notes to see it land.
            </p>
            <div className="hero-actions">
              <Link to="/downloads" className="button button-primary button-large">Download for Android</Link>
              <Link to="/features" className="button button-ghost button-large">Explore features</Link>
            </div>
            <div className="platforms">
              <span className="chip">Android app</span>
              <span className="chip">Supabase auth + credits</span>
              <span className="chip">Optional rewarded ads</span>
            </div>
          </div>
          <div className="hero-preview">
            <div className="preview-frame" aria-label="Tornado account and credits preview">
              <svg viewBox="0 0 640 360" role="img" aria-label="Account and credits preview">
                <rect width="640" height="360" fill="#111318" />
                <rect x="40" y="50" width="260" height="260" rx="10" fill="#1c212c" />
                <text x="170" y="95" fill="#94a3b8" fontFamily="system-ui" fontSize="16" textAnchor="middle">Account</text>
                <text x="170" y="150" fill="#e2e8f0" fontFamily="system-ui" fontSize="20" textAnchor="middle" fontWeight="600">Signed in</text>
                <text x="170" y="190" fill="#6366f1" fontFamily="system-ui" fontSize="16" textAnchor="middle">Credits: 120</text>
                <rect x="340" y="50" width="260" height="120" rx="10" fill="#1c212c" />
                <text x="470" y="95" fill="#94a3b8" fontFamily="system-ui" fontSize="16" textAnchor="middle">Rewarded ads</text>
                <text x="470" y="135" fill="#e2e8f0" fontFamily="system-ui" fontSize="16" textAnchor="middle">+10 credits per verified ad</text>
                <rect x="340" y="190" width="260" height="120" rx="10" fill="#1c212c" />
                <text x="470" y="235" fill="#94a3b8" fontFamily="system-ui" fontSize="16" textAnchor="middle">AI editing</text>
                <text x="470" y="275" fill="#94a3b8" fontFamily="system-ui" fontSize="14" textAnchor="middle">On the roadmap</text>
              </svg>
            </div>
            <p className="preview-caption">Account, credit balance, and verified rewarded-ad rewards</p>
          </div>
        </div>
      </section>

      <section className="features">
        <h2 className="section-title">What's available today</h2>
        <div className="feature-grid">
          {[
            {
              title: 'Tornado account (Supabase auth)',
              body: 'Sign in with email and password. Your session is retained and your identity is verified server-side on every request.',
            },
            {
              title: 'Credit balance & ledger',
              body: 'Your credit balance is read from the server-authoritative ledger. Credits are never modified on the device.',
            },
            {
              title: 'Optional rewarded ads',
              body: 'Watch an optional rewarded ad to earn 10 credits. Credits are granted only after Google\'s server-side verification callback is validated by the backend.',
            },
          ].map((f) => (
            <article key={f.title} className="feature-card">
              <div className="feature-number">{1}</div>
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
            <p>Scroll-first app with account, credits, and rewarded-ad flows. The video-editing pipeline is the current development focus.</p>
            <ul className="platform-list">
              <li>Email/password sign-in with session persistence</li>
              <li>Live credit balance and daily ad allowance</li>
              <li>Optional rewarded ads (Google AdMob test ads in debug builds)</li>
              <li>Media import, chat editing, and export — in development</li>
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
          does not upload personal media. Nothing is shared without an explicit
          feature and your consent.
        </p>
        <div className="download-cta">
          <a href="/downloads" className="button button-primary button-large">Download Tornado Video Editor for Android</a>
          <p className="cta-note">Android releases. No fake version numbers — only builds that exist are listed.</p>
        </div>
      </section>
    </div>
  );
}
