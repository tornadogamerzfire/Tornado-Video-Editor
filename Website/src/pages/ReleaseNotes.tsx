export default function ReleaseNotes() {
  return (
    <div className="page release-notes">
      <h1 className="section-title">Release notes</h1>
      <p>
        Releases are published through the admin dashboard and listed on the Downloads page.
        See the <a href="/downloads">Downloads page</a> for available Android builds, versions, notes, and checksums.
      </p>

      <h2>0.2.0 (2026-11-06) — Android + Website only</h2>
      <ul>
        <li>The former Windows desktop application was removed from the product.</li>
        <li>The Supabase backend now supports Android and Web platforms only (schema constraints updated).</li>
        <li>The website and admin panel present Android as the supported application platform.</li>
        <li>Release management in the admin panel is Android-only.</li>
      </ul>

      <h2>0.1.0 (2026-10-24) — Initial source release <span className="chip">historical</span></h2>
      <ul>
        <li>Public website, admin dashboard, Supabase schema + RLS.</li>
        <li>Android application source (Kotlin/Gradle).</li>
        <li>Build, test, and packaging scripts for all platforms at the time (including the former Windows application).</li>
        <li>Documentation: architecture, design system, security, testing, deployment, troubleshooting.</li>
      </ul>

      <h2>Local build outputs (unpublished)</h2>
      <ul>
        <li>
          Android debug and unsigned release APKs are build outputs only. No
          signed release APK is produced until a signing identity is configured.
        </li>
      </ul>
      <p className="note">
        These local artifacts are not public releases. The Downloads page lists
        only release records explicitly published through the admin dashboard.
        Build locally with the provided scripts and see
        <code>docs/TROUBLESHOOTING.md</code> for environment requirements.
      </p>
    </div>
  );
}
