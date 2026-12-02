export default function HowItWorks() {
  const workflow = [
    'Create a project. Project data and imported media are managed locally on your Android device.',
    'Import images, video, and audio. The app labels assets so you can refer to them in your prompt.',
    'Describe the edit you want. Gemini returns a proposed composition plan that the app validates against your project.',
    'Review the plan, then preview and render an MP4 on-device. Export performance depends on your device and media.',
  ];

  return (
    <div className="page how-it-works">
      <h1 className="section-title">How it works</h1>
      <p className="subtitle">
        AI-assisted editing with a local project workflow. Gemini processes
        prompts when you request a plan; project media remains on-device.
      </p>
      <ol className="steps">
        {workflow.map((s, i) => (
          <li key={i} className="step">
            <span className="step-number">{i + 1}</span>
            <p>{s}</p>
          </li>
        ))}
      </ol>
      <p className="note">
        These capabilities are implemented in the Android source. A signed
        production APK is not currently available, and end-to-end device
        acceptance testing has not been completed.
      </p>
    </div>
  );
}
