export default function Features() {
  const features = [
    {
      title: 'Local project workspace',
      body: 'Create, reopen, rename, and manage projects on your Android device. Imported media stays in the local project workflow.',
    },
    {
      title: 'Prompt-guided edit plans',
      body: 'Describe an edit in chat. The Android app sends the request to Gemini and validates the returned composition plan against the project assets.',
    },
    {
      title: 'Preview and MP4 export',
      body: 'Preview a completed render and export MP4 locally on Android. Rendering uses the device media pipeline and depends on available device resources.',
    },
    {
      title: 'Account and credits',
      body: 'Email/password sign-in, persistent sessions, and a server-managed credit balance. The client cannot change its own credit balance.',
    },
    {
      title: 'Optional rewarded ads',
      body: 'Rewarded-ad requests are optional and credits are granted only after server-side verification. Availability depends on backend configuration.',
    },
  ];

  return (
    <div className="page features">
      <h1 className="section-title">Features</h1>
      <p className="subtitle">
        The Android source implements these editing and account workflows. Release
        signing and device-by-device acceptance testing remain separate before
        public distribution.
      </p>
      <div className="feature-grid">
        {features.map((f) => (
          <article key={f.title} className="feature-card">
            <h3>{f.title}</h3>
            <p>{f.body}</p>
          </article>
        ))}
      </div>
    </div>
  );
}
