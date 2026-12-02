import { useEffect, useState } from 'react';
import { fetchReleases, publishRelease, updateRelease } from '@/admin/adminApi';

export default function AdminReleases() {
  const [releases, setReleases] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [newRelease, setNewRelease] = useState({
    platform: 'android',
    version: '',
    status: 'draft' as const,
    releaseNotes: '',
    downloadUrl: '',
    fileSizeBytes: '',
    checksumSha256: '',
    minSupportedVersion: '',
  });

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
    try {
      await publishRelease({
        platform: newRelease.platform,
        version: newRelease.version,
        status: newRelease.status,
        releaseNotes: newRelease.releaseNotes || undefined,
        downloadUrl: newRelease.downloadUrl || undefined,
        fileSizeBytes: newRelease.fileSizeBytes ? parseInt(newRelease.fileSizeBytes) : undefined,
        checksumSha256: newRelease.checksumSha256 || undefined,
        minSupportedVersion: newRelease.minSupportedVersion || undefined,
      });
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
      loadReleases();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Edge Function not deployed');
    }
  }

  async function handleUpdate(id: string, patch: any) {
    setError(null);
    try {
      await updateRelease(id, patch);
      loadReleases();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Edge Function not deployed');
    }
  }

  if (loading) return <div className="admin-panel">Loading releases…</div>;
  if (error) return <div className="admin-panel error">{error}</div>;

  return (
    <div className="admin-panel">
      <h2>Release management</h2>
      <p className="sub">
        Manage Android releases. Only releases with status
        &ldquo;published&rdquo; are visible to ordinary users on the Downloads page.
      </p>

      <form className="model-form" onSubmit={handleCreate}>
        <select
          value={newRelease.platform}
          onChange={(e) => setNewRelease({ ...newRelease, platform: e.target.value as any })}
        >
          <option value="android">Android</option>
        </select>
        <input
          placeholder="Version (e.g. 1.0.0)"
          value={newRelease.version}
          onChange={(e) => setNewRelease({ ...newRelease, version: e.target.value })}
          required
        />
        <select value={newRelease.status} onChange={(e) => setNewRelease({ ...newRelease, status: e.target.value as any })}>
          <option value="draft">Draft</option>
          <option value="staged">Staged</option>
          <option value="published">Published</option>
          <option value="paused">Paused</option>
          <option value="superseded">Superseded</option>
        </select>
        <input
          placeholder="Download URL"
          value={newRelease.downloadUrl}
          onChange={(e) => setNewRelease({ ...newRelease, downloadUrl: e.target.value })}
        />
        <button type="submit" className="button button-primary" disabled={loading}>
          Add release
        </button>
      </form>

      <table className="admin-table" aria-label="Releases">
        <thead>
          <tr>
            <th>Platform</th>
            <th>Version</th>
            <th>Status</th>
            <th>Download URL</th>
            <th>Min version</th>
            <th>Checksum</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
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
              <td className="mono">{r.download_url || '—'}</td>
              <td>{r.min_supported_version || '—'}</td>
              <td className="mono" style={{ fontSize: '11px' }}>
                {r.checksum_sha256 ? r.checksum_sha256.slice(0, 16) + '…' : '—'}
              </td>
              <td>
                <button
                  onClick={() => handleUpdate(r.id, { status: r.status === 'published' ? 'paused' : 'published' })}
                  disabled={loading}
                >
                  {r.status === 'published' ? 'Pause' : 'Publish'}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="admin-note">
        File size and checksum are recorded where generated. Publish requires the
        admin-releases Edge Function. Draft, staged, published, paused, and
        superseded states are supported.
      </div>
    </div>
  );
}
