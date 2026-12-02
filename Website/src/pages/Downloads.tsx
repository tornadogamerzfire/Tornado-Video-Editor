import { useEffect, useState } from 'react';
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabaseClient';

interface Release {
  platform: string;
  version: string;
  status: string;
  releaseNotes: string;
  systemRequirements: string;
  downloadUrl: string;
  fileSize?: string;
  checksum?: string | null;
  minSupportedVersion?: string | null;
}

/**
 * Release metadata is authored in the admin dashboard and stored in Supabase.
 * Only absolute HTTP(S) URLs are rendered as links; anything else (javascript:,
 * data:, relative paths, malformed values) degrades to a disabled button.
 */
export function sanitizeDownloadUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const value = raw.trim();
  if (!value) return '';
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : '';
  } catch {
    return '';
  }
}

export default function Downloads() {
  const [releases, setReleases] = useState<Release[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [configured, setConfigured] = useState<boolean | null>(null);

  useEffect(() => {
    const cfg = isSupabaseConfigured();
    setConfigured(cfg);
    if (!cfg) {
      setLoading(false);
      setError(
        'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to Website/.env.'
      );
      return;
    }
    const sb = getSupabaseClient();
    if (!sb) {
      setLoading(false);
      return;
    }
    sb.from('app_releases')
      .select('*')
      .eq('status', 'published')
      .order('created_at', { ascending: false })
      .then(({ data, error: err }) => {
        setLoading(false);
        if (err) {
          setError(err.message);
          return;
        }
        setReleases(
          (data ?? [])
            .filter((r) => r.platform === 'android')
            .map((r) => ({
              platform: r.platform,
              version: r.version,
              status: r.status,
              releaseNotes: r.release_notes ?? 'No release notes available.',
              systemRequirements: 'Android 7.0+ (API 24+)',
              downloadUrl: sanitizeDownloadUrl(r.download_url),
              fileSize: r.file_size_bytes ? `${(r.file_size_bytes / 1024 / 1024).toFixed(1)} MB` : undefined,
              checksum: r.checksum_sha256,
              minSupportedVersion: r.min_supported_version,
            }))
        );
      });
  }, []);

  return (
    <div className="page downloads">
      <h1 className="section-title">Downloads</h1>
      {configured === false && (
        <div className="error-banner">
          Supabase is not configured. Release information will appear once the
          backend is set up. No version numbers are invented and no unpublished
          build is offered for download.
        </div>
      )}
      {!configured && <div className="loading">Configuring Supabase…</div>}
      {configured && error && <div className="error-banner">{error}</div>}
      {configured && !error && loading && <div className="loading">Loading releases…</div>}
      {configured && !error && !loading && releases.length === 0 && (
        <div className="empty">
          No published releases are available yet. Check back soon or contact
          support.
        </div>
      )}
      {configured && !error && !loading && releases.length > 0 && (
        <div className="release-grid">
          {releases.map((r, i) => (
            <article key={i} className="release-card">
              <div className="release-header">
                <span className={`chip chip-${r.status.toLowerCase()}`}>{r.status}</span>
                <span className="platform">{r.platform}</span>
              </div>
              <h3>v{r.version}</h3>
              <p className="notes">{r.releaseNotes}</p>
              <div className="release-meta">
                <span>{r.systemRequirements}</span>
                {r.minSupportedVersion && <span>Min: {r.minSupportedVersion}</span>}
                {r.fileSize && <span>Size: {r.fileSize}</span>}
                {r.checksum && <span>SHA-256: {r.checksum}</span>}
              </div>
              {r.downloadUrl ? (
                <a
                  href={r.downloadUrl}
                  className="button button-primary"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Download {r.platform}
                </a>
              ) : (
                <button className="button button-primary" disabled>
                  Download {r.platform}
                </button>
              )}
            </article>
          ))}
        </div>
      )}
      {configured === false && (
        <div className="empty">
          Configure the Supabase backend and apply the migrations in{' '}
          <code>supabase/migrations/</code> to see release information.
        </div>
      )}
    </div>
  );
}
