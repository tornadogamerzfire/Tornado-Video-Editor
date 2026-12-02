export default function Support() {
  return (
    <div className="page support">
      <h1 className="section-title">Support</h1>
      <p>
        Having trouble? Check <a href="/docs">Documentation &amp; FAQ</a> and
        <a href="/docs">docs/TROUBLESHOOTING.md</a> in the repository first.
      </p>
      <h2>Common issues</h2>
      <ul>
        <li>Sign-in fails: confirm the Google/Email provider is enabled in Supabase Authentication &gt; Providers.</li>
        <li>Android build fails: confirm Java 17 JDK and ANDROID_SDK_ROOT are configured.</li>
        <li>The Downloads page is empty: no published Android release exists yet or the backend is not configured.</li>
      </ul>
      <h2>Contact</h2>
      <p>
        Open an issue in the project repository. A dedicated support email can
        be configured and published here before launch.
      </p>
    </div>
  );
}
