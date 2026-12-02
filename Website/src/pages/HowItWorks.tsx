export default function HowItWorks() {
  const available = [
    'Create your Tornado account and sign in. Your session is kept on the device and verified server-side.',
    'View your live credit balance and today\'s remaining rewarded-ad allowance (6 ads / 60 credits per day).',
    'Optionally watch a rewarded ad. Credits appear only after the backend verifies Google\'s server-side callback.',
  ];
  const roadmap = [
    'Import images, video, and audio; assets are labeled automatically (Image1, Video1, Audio1…).',
    'Send a prompt such as "Create a 30-second promotional video using Video1 and Image1."',
    'The agent validates asset references and durations and proposes a composition plan.',
    'Preview, request changes, then render to MP4 and export.',
  ];
  return (
    <div className="page how-it-works">
      <h1 className="section-title">How it works</h1>
      <h2>Available today</h2>
      <ol className="steps">
        {available.map((s, i) => (
          <li key={i} className="step">
            <span className="step-number">{i + 1}</span>
            <p>{s}</p>
          </li>
        ))}
      </ol>
      <h2>Chat-based editing (on the roadmap)</h2>
      <ol className="steps">
        {roadmap.map((s, i) => (
          <li key={i} className="step">
            <span className="step-number">{i + 1}</span>
            <p>{s}</p>
          </li>
        ))}
      </ol>
      <p className="note">
        The editing pipeline is not shipped yet and is not advertised as operational.
        Follow the release notes for availability.
      </p>
    </div>
  );
}
