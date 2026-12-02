export default function Features() {
  const shipped = [
    {
      title: 'Secure Supabase authentication',
      body: 'Email/password sign-in with persistent sessions. Every privileged request is authorized server-side with your JWT.',
    },
    {
      title: 'Server-verified credit ledger',
      body: 'Credits are tracked in an atomic ledger with idempotent transactions. The app only reads the authoritative balance — it never modifies credits locally.',
    },
    {
      title: 'Optional rewarded ads',
      body: 'Earn 10 credits per verified rewarded ad, up to 6 ads and 60 credits per day. Credits are granted only after Google\'s SSV callback is cryptographically verified by the backend.',
    },
    {
      title: 'Android-first',
      body: 'The Android app is the supported client. The website provides public information, authentication, downloads, and the admin dashboard — all sharing one Supabase backend.',
    },
  ];
  const roadmap = [
    {
      title: 'AI-powered planning',
      body: 'Gemini interprets your prompt, inspects available assets, and produces an explicit composition plan. Model and cost configurable by administrators.',
    },
    {
      title: 'Chat-based editing',
      body: 'Revise with natural language: change the title, reorder clips, adjust timing, swap assets, change transitions or music volume.',
    },
    {
      title: 'Local media pipeline & export',
      body: 'Import media, preview the composition, and render MP4 locally. Native Android rendering is the current development focus.',
    },
  ];
  return (
    <div className="page features">
      <h1 className="section-title">Features</h1>
      <h2>Available today</h2>
      <div className="feature-grid">
        {shipped.map((f) => (
          <article key={f.title} className="feature-card">
            <h3>{f.title}</h3>
            <p>{f.body}</p>
          </article>
        ))}
      </div>
      <h2>On the roadmap</h2>
      <div className="feature-grid">
        {roadmap.map((f) => (
          <article key={f.title} className="feature-card">
            <h3>{f.title}</h3>
            <p>{f.body}</p>
          </article>
        ))}
      </div>
    </div>
  );
}
