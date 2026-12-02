import { useEffect, useState } from 'react';
import { fetchAnnouncements, createAnnouncement } from '@/admin/adminApi';

export default function AdminAnnouncements() {
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [newAnnouncement, setNewAnnouncement] = useState({
    title: '',
    message: '',
    targetPlatform: 'all' as const,
  });

  useEffect(() => {
    loadAnnouncements();
  }, []);

  async function loadAnnouncements() {
    setLoading(true);
    setError(null);
    try {
      const { data, error: err } = await fetchAnnouncements();
      if (err) throw err;
      setAnnouncements(data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load announcements');
    } finally {
      setLoading(false);
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await createAnnouncement({
        title: newAnnouncement.title,
        message: newAnnouncement.message,
        targetPlatform: newAnnouncement.targetPlatform,
      });
      setNewAnnouncement({ title: '', message: '', targetPlatform: 'all' });
      loadAnnouncements();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Edge Function not deployed');
    }
  }

  if (loading) return <div className="admin-panel">Loading announcements…</div>;
  if (error) return <div className="admin-panel error">{error}</div>;

  return (
    <div className="admin-panel">
      <h2>Announcements</h2>
      <p className="sub">
        Announcements appear in the in-app feed/banner. Visibility follows
        publication time, expiry, and platform targeting.
      </p>

      <form className="model-form" onSubmit={handleCreate}>
        <input
          aria-label="Announcement title"
          placeholder="Title"
          value={newAnnouncement.title}
          onChange={(e) => setNewAnnouncement({ ...newAnnouncement, title: e.target.value })}
          required
        />
        <textarea
          aria-label="Announcement message"
          placeholder="Message"
          value={newAnnouncement.message}
          onChange={(e) => setNewAnnouncement({ ...newAnnouncement, message: e.target.value })}
          required
        />
        <select
          aria-label="Announcement target platform"
          value={newAnnouncement.targetPlatform}
          onChange={(e) => setNewAnnouncement({ ...newAnnouncement, targetPlatform: e.target.value as any })}
        >
          <option value="all">All platforms</option>
          <option value="android">Android</option>
        </select>
        <button type="submit" className="button button-primary" disabled={loading}>
          Publish announcement
        </button>
      </form>

      <table className="admin-table" aria-label="Announcements">
        <thead>
          <tr>
            <th>Title</th>
            <th>Target platform</th>
            <th>Published at</th>
            <th>Related release</th>
          </tr>
        </thead>
        <tbody>
          {announcements.map((a) => (
            <tr key={a.id || a.title}>
              <td>{a.title}</td>
              <td>{a.target_platform}</td>
              <td>{a.published_at}</td>
              <td>{a.related_release || '—'}</td>
            </tr>
          ))}
          {announcements.length === 0 && (
            <tr><td colSpan={4} className="empty-cell">No announcements have been published.</td></tr>
          )}
        </tbody>
      </table>
      <div className="admin-note">
        In-app announcement feed/banner is the first delivery channel. Push
        notifications are not claimed unless the platform integration exists.
        Create announcements via the admin-announcements Edge Function.
      </div>
    </div>
  );
}
