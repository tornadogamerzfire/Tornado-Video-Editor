import { useEffect, useState } from 'react';
import { fetchModels, updateModel, createModel } from '@/admin/adminApi';

export default function AdminModels() {
  const [models, setModels] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [newModel, setNewModel] = useState({
    name: '',
    modelId: '',
    capability: 'text',
    creditCost: 1,
    thinking: false,
    enabled: true,
  });

  useEffect(() => {
    loadModels();
  }, []);

  async function loadModels() {
    setLoading(true);
    setError(null);
    try {
      const { data, error: err } = await fetchModels();
      if (err) throw err;
      setModels(data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load models');
    } finally {
      setLoading(false);
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await createModel({
        name: newModel.name,
        modelId: newModel.modelId,
        capability: newModel.capability,
        creditCost: newModel.creditCost,
        thinking: newModel.thinking,
        enabled: newModel.enabled,
      });
      setNewModel({ name: '', modelId: '', capability: 'text', creditCost: 1, thinking: false, enabled: true });
      loadModels();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Edge Function not deployed');
    }
  }

  async function toggleModel(id: string, enabled: boolean) {
    setError(null);
    try {
      await updateModel(id, { enabled: !enabled });
      loadModels();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Edge Function not deployed');
    }
  }

  async function toggleThinking(id: string, thinking: boolean) {
    setError(null);
    try {
      await updateModel(id, { thinking: !thinking });
      loadModels();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Edge Function not deployed');
    }
  }

  if (loading) return <div className="admin-panel">Loading models…</div>;
  if (error) return <div className="admin-panel error">{error}</div>;

  return (
    <div className="admin-panel">
      <h2>AI model management</h2>
      <p className="sub">
        Model identifiers, credit costs, and enable/pause are configured here.
        Changes are versioned and audited. Verify model IDs against the Gemini
        model catalogue before enabling.
      </p>

      <form className="model-form" onSubmit={handleCreate}>
        <input
          aria-label="Friendly model name"
          placeholder="Friendly name (e.g. Brain High)"
          value={newModel.name}
          onChange={(e) => setNewModel({ ...newModel, name: e.target.value })}
          required
        />
        <input
          aria-label="Model identifier"
          placeholder="Model ID (e.g. gemini-3.8-flash)"
          value={newModel.modelId}
          onChange={(e) => setNewModel({ ...newModel, modelId: e.target.value })}
          required
        />
        <select
          aria-label="Model capability"
          value={newModel.capability}
          onChange={(e) => setNewModel({
            ...newModel,
            capability: e.target.value as any,
            thinking: e.target.value === 'text' ? newModel.thinking : false,
          })}
        >
          <option value="text">Text</option>
          <option value="tts">Text-to-speech</option>
        </select>
        <input
          aria-label="Credit cost"
          type="number"
          placeholder="Credits"
          value={newModel.creditCost}
          onChange={(e) => setNewModel({ ...newModel, creditCost: parseInt(e.target.value) || 1 })}
        />
        <label className="model-thinking-option">
          <input
            type="checkbox"
            disabled={newModel.capability !== 'text'}
            checked={newModel.thinking}
            onChange={(e) => setNewModel({ ...newModel, thinking: e.target.checked })}
          />
          Request high thinking (supported text models only)
        </label>
        <button type="submit" className="button button-primary" disabled={loading}>
          Add model
        </button>
      </form>

      <table className="admin-table" aria-label="AI models">
        <thead>
          <tr>
            <th>Friendly name</th>
            <th>Model ID</th>
            <th>Capability</th>
            <th>Cost (credits)</th>
            <th>Thinking</th>
            <th>Enabled</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          {models.map((m) => (
            <tr key={m.id || m.name}>
              <td>{m.name}</td>
              <td className="mono">{m.model_id}</td>
              <td>{m.capability}</td>
              <td>{m.credit_cost}</td>
              <td>{m.capability === 'text' ? (m.thinking ? 'High' : 'Default') : 'N/A'}</td>
              <td>{m.enabled ? 'Yes' : 'Paused'}</td>
              <td>
                <button
                  onClick={() => toggleModel(m.id || m.name, m.enabled)}
                  disabled={loading}
                >
                  {m.enabled ? 'Pause' : 'Enable'}
                </button>
                {m.capability === 'text' && (
                  <button
                    onClick={() => void toggleThinking(m.id || m.name, Boolean(m.thinking))}
                    disabled={loading}
                  >
                    {m.thinking ? 'Use default thinking' : 'Use high thinking'}
                  </button>
                )}
              </td>
            </tr>
          ))}
          {models.length === 0 && (
            <tr><td colSpan={7} className="empty-cell">No AI models are configured.</td></tr>
          )}
        </tbody>
      </table>
      <div className="admin-note">
        Validated model identifiers and capability metadata are required before
        publishing. Admin writes require the admin-models Edge Function (see
        Website/src/admin/adminApi.ts).
      </div>
    </div>
  );
}
