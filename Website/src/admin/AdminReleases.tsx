import { useEffect, useState } from 'react';
import { fetchReleases, publishRelease, updateRelease } from '@/admin/adminApi';
import { fetchBundledApkMetadata, type BundledApkMetadata } from '@/lib/bundledApk';

type ReleaseStatus = 'draft' | 'staged' | 'published' | 'paused' | 'superseded';

interface AdminRelease {
  id: string;
  platform: 'android';
  version: string;
  status: ReleaseStatus;
  release_notes: string | null;
  download_url: string | null;
  file_size_bytes: number | null;
  checksum_sha256: string | null;
  min_supported_version: string | null;
  published_at: string | null;
}

function isCompleteRelease(release: Partial<AdminRelease>): boolean {
  let isHttpsUrl = false;
  try {
    const url = new URL(release.download_url ?? '');
    isHttpsUrl =
      url.protocol === 'https:' &&
      Boolean(url.hostname) &&
      !url.username &&
      !url.password &&
      url.pathname.toLowerCase().endsWith('.apk');
  } catch {
    isHttpsUrl = false;
  }
  return Boolean(
    isHttpsUrl &&
    Number.isSafeInteger(release.file_size_bytes) &&
    Number(release.file_size_bytes) > 0 &&
    typeof release.checksum_sha256 === 'string' &&
    /^[a-f0-9]{64}$/i.test(release.checksum_sha256),
  );
}

export default function AdminReleases() {
  const [releases, setReleases] = useState<AdminRelease[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadingBundledMetadata, setLoadingBundledMetadata] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [bundledMetadata, setBundledMetadata] = useState<BundledApkMetadata | null>(null);
  const [editingReleaseId, setEditingReleaseId] = useState<string | null>(null);
  const [newRelease, setNewRelease] = useState({
    platform: 'android',
    version: '',
    status: 'draft' as ReleaseStatus,
    releaseNotes: '',
    downloadUrl: '',
    fileSizeBytes: '',
    checksumSha256: '',
    minSupportedVersion: '',
  });
  const [signedReleaseConfirmed, setSignedReleaseConfirmed] = useState(false);

  useEffect(() => {
    loadReleases();
  }, []);

  async function loadReleases() {
    setLoading(true);
    setError(null);
    try {
      const { data, error: err } = await fetchReleases();
      if (err) throw err;
      setReleases(data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load releases');
    } finally {
      setLoading(false);
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    const fileSizeBytes = Number(newRelease.fileSizeBytes);
    const complete = isCompleteRelease({
      download_url: newRelease.downloadUrl,
      file_size_bytes: fileSizeBytes,
      checksum_sha256: newRelease.checksumSha256,
    });
    if (newRelease.status === 'published' && !complete) {
      setError('A published release requires a direct HTTPS .apk URL, a positive file size, and a valid SHA-256 checksum.');
      return;
    }
    if (newRelease.status === 'published' && !signedReleaseConfirmed) {
      setError('Confirm that the APK is signed with the approved identity, is not a debug/unsigned build, and has passed device testing.');
      return;
    }
    setSaving(true);
    try {
      if (editingReleaseId) {
        await updateRelease(editingReleaseId, {
          platform: 'android',
          version: newRelease.version.trim(),
          status: newRelease.status,
          release_notes: newRelease.releaseNotes || null,
          download_url: newRelease.downloadUrl || null,
          file_size_bytes: newRelease.fileSizeBytes ? fileSizeBytes : null,
          checksum_sha256: newRelease.checksumSha256 || null,
          min_supported_version: newRelease.minSupportedVersion || null,
        });
        setEditingReleaseId(null);
        setSuccess('Release changes saved.');
      } else {
        await publishRelease({
          platform: newRelease.platform,
          version: newRelease.version.trim(),
          status: newRelease.status,
          releaseNotes: newRelease.releaseNotes || undefined,
          downloadUrl: newRelease.downloadUrl || undefined,
          fileSizeBytes: newRelease.fileSizeBytes ? fileSizeBytes : undefined,
          checksumSha256: newRelease.checksumSha256 || undefined,
          minSupportedVersion: newRelease.minSupportedVersion || undefined,
        });
        setSuccess('Release record created. Review its status before publishing.');
      }
      setNewRelease({
        platform: 'android',
        version: '',
        status: 'draft',
        releaseNotes: '',
        downloadUrl: '',
        fileSizeBytes: '',
        checksumSha256: '',
        minSupportedVersion: '',
      });
      setSignedReleaseConfirmed(false);
      await loadReleases();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create release');
    } finally {
      setSaving(false);
    }
  }

  function handleEdit(release: AdminRelease) {
    setEditingReleaseId(release.id);
    setSignedReleaseConfirmed(false);
    setSuccess(null);
    setNewRelease({
      platform: 'android',
      version: release.version,
      status: release.status,
      releaseNotes: release.release_notes ?? '',
      downloadUrl: release.download_url ?? '',
      fileSizeBytes: release.file_size_bytes == null ? '' : String(release.file_size_bytes),
      checksumSha256: release.checksum_sha256 ?? '',
      minSupportedVersion: release.min_supported_version ?? '',
    });
    setError(null);
  }

  function handleCancelEdit() {
    setEditingReleaseId(null);
    setSignedReleaseConfirmed(false);
    setBundledMetadata(null);
    setSuccess(null);
    setNewRelease({
      platform: 'android',
      version: '',
      status: 'draft',
      releaseNotes: '',
      downloadUrl: '',
      fileSizeBytes: '',
      checksumSha256: '',
      minSupportedVersion: '',
    });
  }

  async function handleUpdate(id: string, patch: { status: ReleaseStatus }) {
    setError(null);
    setSuccess(null);
    setSaving(true);
    try {
      await updateRelease(id, patch);
      setSuccess(patch.status === 'published' ? 'Release published.' : 'Release paused.');
      await loadReleases();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update release');
    } finally {
      setSaving(false);
    }
  }

  async function loadBundledMetadata() {
    setError(null);
    setSuccess(null);
    setLoadingBundledMetadata(true);
    try {
      const metadata = await fetchBundledApkMetadata();
      setBundledMetadata(metadata);
      setNewRelease((current) => ({
        ...current,
        version: metadata.versionName,
        status: 'draft',
        downloadUrl: metadata.downloadUrl,
        fileSizeBytes: String(metadata.fileSizeBytes),
        checksumSha256: metadata.sha256,
      }));
      setSignedReleaseConfirmed(false);
      setSuccess('Bundled APK metadata loaded. Review the details; the release remains a draft.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bundled APK metadata could not be loaded.');
    } finally {
      setLoadingBundledMetadata(false);
    }
  }

  if (loading) return <div className="admin-panel">Loading releases…</div>;

  return (
    <div className="admin-panel">
      <h2>Release management</h2>
      <p className="sub">
        Publish only a signed, device-tested Android APK. Published records
        appear on the public Downloads page.
      </p>
      {error && <div className="error-banner" role="alert">{error}</div>}
      {success && <div className="success-banner" role="status">{success}</div>}

      <form className="model-form" onSubmit={handleCreate}>
        {!editingReleaseId && (
          <div className="release-bundle-loader">
            <button
              type="button"
              className="button button-ghost"
              onClick={() => void loadBundledMetadata()}
              disabled={loadingBundledMetadata || saving}
            >
              {loadingBundledMetadata ? 'Loading metadata…' : 'Use bundled APK'}
            </button>
            {bundledMetadata && (
              <p className="admin-note" role="status">
                Verified bundle: {bundledMetadata.applicationId}, version {bundledMetadata.versionName} (code {bundledMetadata.versionCode}), Android API {bundledMetadata.minSdkVersion}+ (target {bundledMetadata.targetSdkVersion}).
              </p>
            )}
          </div>
        )}
        <label>
          Platform
          <select value={newRelease.platform} disabled>
            <option value="android">Android</option>
          </select>
        </label>
        <label>
          Version
          <input
            placeholder="e.g. 1.0.0"
            value={newRelease.version}
            onChange={(e) => setNewRelease({ ...newRelease, version: e.target.value })}
            required
          />
        </label>
        <label>
          Status
          <select
            value={newRelease.status}
            onChange={(e) => setNewRelease({ ...newRelease, status: e.target.value as ReleaseStatus })}
          >
            <option value="draft">Draft</option>
            <option value="staged">Staged</option>
            <option value="published">Published</option>
            <option value="paused">Paused</option>
            <option value="superseded">Superseded</option>
          </select>
        </label>
        <label>
          Direct HTTPS URL ending in .apk
          <input
            type="url"
            value={newRelease.downloadUrl}
            onChange={(e) => setNewRelease({ ...newRelease, downloadUrl: e.target.value })}
            placeholder="https://…"
          />
        </label>
        <label>
          File size (bytes)
          <input
            type="number"
            min="1"
            step="1"
            value={newRelease.fileSizeBytes}
            onChange={(e) => setNewRelease({ ...newRelease, fileSizeBytes: e.target.value })}
          />
        </label>
        <label>
          SHA-256 checksum
          <input
            value={newRelease.checksumSha256}
            onChange={(e) => setNewRelease({ ...newRelease, checksumSha256: e.target.value.trim() })}
            maxLength={64}
            placeholder="64 hexadecimal characters"
          />
        </label>
        <label>
          Minimum supported app version (optional)
          <input
            value={newRelease.minSupportedVersion}
            onChange={(e) => setNewRelease({ ...newRelease, minSupportedVersion: e.target.value })}
          />
        </label>
        <p className="admin-note release-notes-field">
          This field is the minimum app version, not the Android OS requirement. The OS minimum comes from the APK metadata.
        </p>
        <label className="release-notes-field">
          Release notes (optional)
          <textarea
            value={newRelease.releaseNotes}
            onChange={(e) => setNewRelease({ ...newRelease, releaseNotes: e.target.value })}
            rows={3}
          />
        </label>
        {newRelease.status === 'published' && (
          <label className="release-confirmation">
            <input
              type="checkbox"
              checked={signedReleaseConfirmed}
              onChange={(e) => setSignedReleaseConfirmed(e.target.checked)}
            />
            I verified this APK is signed with the approved app identity, is not
            a debug or unsigned build, and passed device acceptance testing.
          </label>
        )}
        <button type="submit" className="button button-primary" disabled={saving}>
          {saving ? 'Saving…' : editingReleaseId ? 'Save changes' : 'Add release'}
        </button>
        {editingReleaseId && (
          <button type="button" className="button button-ghost" onClick={handleCancelEdit} disabled={saving}>
            Cancel edit
          </button>
        )}
      </form>

      <table className="admin-table" aria-label="Releases">
        <thead>
          <tr>
            <th>Platform</th>
            <th>Version</th>
            <th>Status</th>
            <th>Published</th>
            <th>File size</th>
            <th>Download URL</th>
            <th>Min version</th>
            <th>Checksum</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          {releases.length === 0 && (
            <tr><td colSpan={9} className="empty-cell">No releases have been created.</td></tr>
          )}
          {releases.map((r) => (
            <tr key={r.id || r.version}>
              <td>{r.platform}</td>
              <td>{r.version}</td>
              <td>
                <span
                  className={`chip chip-${r.status}`}
                  title={r.status}
                >
                  {r.status}
                </span>
              </td>
              <td>{r.published_at ? new Date(r.published_at).toLocaleDateString() : '—'}</td>
              <td>{r.file_size_bytes ? `${(r.file_size_bytes / 1024 / 1024).toFixed(1)} MB` : '—'}</td>
              <td className="mono">{r.download_url || '—'}</td>
              <td>{r.min_supported_version || '—'}</td>
              <td className="mono checksum">
                {r.checksum_sha256 ? r.checksum_sha256.slice(0, 16) + '…' : '—'}
              </td>
              <td>
                <button type="button" onClick={() => handleEdit(r)} disabled={saving}>
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (r.status !== 'published' && !window.confirm('Confirm this is the signed, tested production APK. Debug and unsigned builds must never be published.')) return;
                    void handleUpdate(r.id, { status: r.status === 'published' ? 'paused' : 'published' });
                  }}
                  disabled={saving || (r.status !== 'published' && !isCompleteRelease(r))}
                  title={r.status !== 'published' && !isCompleteRelease(r) ? 'Add an HTTPS URL, positive file size, and valid SHA-256 checksum before publishing.' : undefined}
                >
                  {r.status === 'published' ? 'Pause' : 'Publish'}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="admin-note">
        Draft or staged metadata is not publicly visible. The Downloads page
        requires a complete published record and direct HTTPS APK URL; this form
        cannot verify APK signatures, so confirm the signing certificate and
        device test results before publishing.
      </div>
    </div>
  );
}
