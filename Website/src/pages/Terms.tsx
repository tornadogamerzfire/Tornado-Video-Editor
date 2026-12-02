export default function Terms() {
  return (
    <div className="page terms">
      <h1 className="section-title">Terms of service</h1>
      <p><strong>Last updated:</strong> 2026-10-24</p>
      <p>
        By using Tornado Video Editor you agree to these terms. The software is provided as source
        code; binaries are produced by you via the build scripts. We do not guarantee availability of
        any cloud service, AI model, or advertising integration.
      </p>
      <h2>Credits and rewarded ads</h2>
      <p>
        Credits are a platform accounting unit, not a currency. Rewarded-ad earnings are capped
        server-side (6 ads per quota day, 60 ad-earned credits per quota day) where the integration
        is available.
      </p>
      <h2>Third-party services</h2>
      <p>
        Supabase (auth/database), Gemini API (Google), and (optionally for Android) AdMob
        are governed by their own terms and licenses. See LICENSES.md.
      </p>
    </div>
  );
}
