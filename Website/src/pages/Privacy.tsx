export default function Privacy() {
  return (
    <div className="page privacy">
      <h1 className="section-title">Privacy policy</h1>
      <p><strong>Last updated:</strong> 2026-10-24</p>
      <h2>Local-first data</h2>
      <p>
        Tornado Video Editor keeps projects, imported media, chat history, compositions, checkpoints,
        and exported videos on your device by default. We do not upload personal media to Supabase or
        any other provider without an explicit product feature and your consent.
      </p>
      <h2>Third-party AI processing</h2>
      <p>
        AI edit planning uses the Gemini API. When you request a plan, your prompt and relevant
        asset metadata are sent to Google for processing. Review Google's terms at
        https://aistudio.google.com/apikey.
      </p>
      <h2>Accounts</h2>
      <p>
        Accounts use Supabase Auth with email and password. Passwords are handled by Supabase only
        and are never stored or logged by this product. Authentication emails (confirmation and
        password reset) may be sent to your email address. Account deletion is not currently
        self-service, and no private support contact is published. Do not include sensitive account
        information in public issue reports. Local media on your device remains your responsibility.
      </p>
      <h2>Rewarded ads</h2>
      <p>
        Where supported (Android), watching a rewarded ad can earn credits. Reward events are validated
        server-side. No forced or background advertising is used.
      </p>
    </div>
  );
}
