import { useEffect, useState } from 'react';
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabaseClient';

interface Release {
  id: string;
  platform: 'android';
  version: string;
  status: 'published';
  releaseNotes: string | null;
  systemRequirements: string;
  downloadUrl: string;
  fileSizeBytes: number;
  checksum: string;
  minSupportedVersion?: string | null;
  publishedAt: string;
}

/**
 * Release metadata is authored in the admin dashboard and stored in Supabase.
 * Only complete records with HTTPS URLs are shown; local/debug/unsigned build
 * outputs are never used as fallbacks when release data is missing.
 */
export function sanitizeDownloadUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const value = raw.trim();
  if (!value) return '';
  try {
    const url = new URL(value);
    return url.protocol === 'https:' &&
      url.hostname &&
      !url.username &&
      !url.password &&
      url.pathname.toLowerCase().endsWith('.apk')
      ? url.toString()
      : '';
  } catch {
    return '';
  }
}

export function isDownloadableRelease(release: {
  version?: unknown;
  download_url?: unknown;
  file_size_bytes?: unknown;
  checksum_sha256?: unknown;
  published_at?: unknown;
}): boolean {
  return Boolean(
    typeof release.version === 'string' &&
    release.version.trim() &&
    sanitizeDownloadUrl(release.download_url) &&
    Number.isSafeInteger(release.file_size_bytes) &&
    Number(release.file_size_bytes) > 0 &&
    typeof release.checksum_sha256 === 'string' &&
    /^[a-f0-9]{64}$/i.test(release.checksum_sha256) &&
    typeof release.published_at === 'string' &&
    Number.isFinite(Date.parse(release.published_at)),
  );
}

function formatFileSize(bytes: number): string {
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function formatReleaseDate(value: string): string {
  return new Date(value).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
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
      setError('Supabase is configured, but the client could not be initialized.');
      return;
    }
    Promise.resolve(
      sb.from('app_releases')
        .select('*')
        .eq('status', 'published')
        .order('created_at', { ascending: false })
    ).then(({ data, error: err }) => {
        setLoading(false);
        if (err) {
          setError(err.message);
          return;
        }
        setReleases(
          (data ?? [])
            .filter((r) => r.platform === 'android' && r.status === 'published' && isDownloadableRelease(r))
            .map((r) => ({
              id: r.id,
              platform: r.platform,
              version: r.version,
              status: 'published',
              releaseNotes: r.release_notes,
              systemRequirements: 'Android 7.0+ (API 24+)',
              downloadUrl: sanitizeDownloadUrl(r.download_url),
              fileSizeBytes: Number(r.file_size_bytes),
              checksum: String(r.checksum_sha256),
              minSupportedVersion: r.min_supported_version,
              publishedAt: String(r.published_at),
            }))
        );
      })
      .catch((err: unknown) => {
        setLoading(false);
        setError(err instanceof Error ? err.message : 'Could not load Android releases.');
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
      {configured === null && <div className="loading">Configuring Supabase…</div>}
      {configured && error && <div className="error-banner">{error}</div>}
      {configured && !error && loading && <div className="loading">Loading releases…</div>}
      {configured && !error && !loading && releases.length === 0 && (
        <div className="empty">
          No complete Android release has been published through release management yet.
          Download links will appear here after an administrator verifies and publishes the release.
        </div>
      )}
      {configured && !error && !loading && releases.length > 0 && (
        <div className="release-grid">
          {releases.map((r) => (
            <article key={r.id} className="release-card">
              <div className="release-header">
                <span className={`chip chip-${r.status.toLowerCase()}`}>{r.status}</span>
                <span className="platform">Android</span>
              </div>
              <h2>Tornado Video Editor</h2>
              <h3>Version {r.version}</h3>
              {r.releaseNotes && <p className="notes">{r.releaseNotes}</p>}
              <div className="release-meta">
                <span>{r.systemRequirements}</span>
                {r.minSupportedVersion && <span>Minimum app version: {r.minSupportedVersion}</span>}
                <span>Published: {formatReleaseDate(r.publishedAt)}</span>
                <span>File size: {formatFileSize(r.fileSizeBytes)}</span>
                {r.checksum && <span className="checksum">SHA-256: {r.checksum}</span>}
              </div>
              <a
                href={r.downloadUrl}
                className="button button-primary"
                target="_blank"
                rel="noopener noreferrer"
              >
                Download APK
              </a>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
