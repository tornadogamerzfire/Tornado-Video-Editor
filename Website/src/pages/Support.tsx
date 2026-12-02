export default function Support() {
  return (
    <div className="page support">
      <h1 className="section-title">Support</h1>
      <p>
        Having trouble? Start with <a href="/docs">Documentation &amp; FAQ</a>
        {' '}or review the{' '}
        <a href="https://github.com/tornadogamerzfire/Tornado-Video-Editor/blob/main/docs/TROUBLESHOOTING.md">
          troubleshooting guide
        </a>.
      </p>
      <h2>Common issues</h2>
      <ul>
        <li>Sign-in fails: confirm the Email provider is enabled in Supabase Authentication &gt; Providers.</li>
        <li>Android build fails: confirm Java 17 JDK and ANDROID_SDK_ROOT are configured.</li>
        <li>The Downloads page is empty: no published Android release exists yet or the backend is not configured.</li>
      </ul>
      <h2>Contact</h2>
      <p>
        Report non-sensitive technical issues in the{' '}
        <a href="https://github.com/tornadogamerzfire/Tornado-Video-Editor/issues">
          project issue tracker
        </a>. Do not include passwords, API keys, or private account details in
        public reports.
      </p>
    </div>
  );
}
