export default function DocsFaq() {
  return (
    <div className="page docs-faq">
      <h1 className="section-title">Documentation &amp; FAQ</h1>
      <h2>Getting started</h2>
      <ul>
        <li>When a signed Android release is available, download it from the Downloads page.</li>
        <li>Sign in with your Tornado account (Supabase Auth).</li>
        <li>Developers: copy the <code>.env.example</code> files to <code>.env</code> and add your Supabase URL and publishable key.</li>
        <li>Apply the Supabase migrations in <code>supabase/migrations/</code>.</li>
        <li>Run <code>Website Run.bat</code> to start the website development server.</li>
      </ul>
      <h2>FAQ</h2>
      <dl className="faq">
        <dt>Is my media uploaded to the cloud?</dt>
        <dd>Projects and media stay on your device in the normal editing workflow. Prompts and relevant asset details are sent to Gemini when you request an edit plan.</dd>
        <dt>Which platforms are supported?</dt>
        <dd>Android is the supported application platform. The website provides public information, authentication, downloads, and the admin dashboard.</dd>
        <dt>Do I need a Gemini API key?</dt>
        <dd>Gemini is used for edit-plan requests. Authentication uses email/password on your Tornado account; Gemini authorization is separate.</dd>
        <dt>How are credits charged?</dt>
        <dd>Server-side credit ledger. Costs are defined by the administrator-configured model settings; no client-side balance or charge is trusted.</dd>
      </dl>
    </div>
  );
}
