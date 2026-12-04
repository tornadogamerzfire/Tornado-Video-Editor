import { useEffect, useState } from 'react';
import { createModel, fetchModels, updateModel } from '@/admin/adminApi';

type ModelCapability = 'text' | 'tts';

interface ModelConfig {
  id: string;
  name: string;
  model_id: string;
  capability: ModelCapability;
  credit_cost: number;
  thinking: boolean;
  enabled: boolean;
  version: number;
}

interface ModelForm {
  name: string;
  modelId: string;
  capability: ModelCapability;
  creditCost: string;
  thinking: boolean;
  enabled: boolean;
}

const EMPTY_FORM: ModelForm = {
  name: '',
  modelId: '',
  capability: 'text',
  creditCost: '1',
  thinking: false,
  enabled: true,
};
const MODEL_ID_RE = /^[a-z0-9][a-z0-9._-]{1,100}$/;

function validateForm(form: ModelForm, models: ModelConfig[], editingId: string | null): string | null {
  if (!form.name.trim() || form.name.trim().length > 120) return 'Name must be between 1 and 120 characters.';
  if (!MODEL_ID_RE.test(form.modelId)) return 'Enter a valid model identifier using lowercase letters, numbers, dots, underscores or hyphens.';
  const cost = Number(form.creditCost);
  if (!Number.isSafeInteger(cost) || cost < 1 || cost > 1000) return 'Credit cost must be a whole number from 1 to 1000.';
  if (form.capability === 'tts' && form.thinking) return 'Thinking configuration is only available for text models.';
  if (models.some((model) => model.id !== editingId && model.model_id === form.modelId)) {
    return 'A model with this identifier already exists.';
  }
  return null;
}

export default function AdminModels() {
  const [models, setModels] = useState<ModelConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ModelForm>(EMPTY_FORM);

  useEffect(() => {
    void loadModels();
  }, []);

  async function loadModels(showLoading = true): Promise<boolean> {
    if (showLoading) setLoading(true);
    setError(null);
    try {
      const { data } = await fetchModels();
      setModels((data ?? []) as ModelConfig[]);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load models.');
      return false;
    } finally {
      if (showLoading) setLoading(false);
    }
  }

  function startEditing(model: ModelConfig) {
    setEditingId(model.id);
    setForm({
      name: model.name,
      modelId: model.model_id,
      capability: model.capability,
      creditCost: String(model.credit_cost),
      thinking: Boolean(model.thinking),
      enabled: Boolean(model.enabled),
    });
    setError(null);
    setSuccess(null);
  }

  function cancelEditing() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setError(null);
    setSuccess(null);
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    const validationError = validateForm(form, models, editingId);
    if (validationError) {
      setError(validationError);
      return;
    }

    setSaving(true);
    try {
      const patch = {
        name: form.name.trim(),
        modelId: form.modelId,
        capability: form.capability,
        creditCost: Number(form.creditCost),
        thinking: form.capability === 'text' && form.thinking,
        enabled: form.enabled,
      };
      if (editingId) {
        await updateModel(editingId, patch);
        setSuccess('Model changes saved.');
        setEditingId(null);
        setForm(EMPTY_FORM);
      } else {
        await createModel(patch);
        setSuccess('Model added.');
        setForm(EMPTY_FORM);
      }
      await loadModels(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The model change could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  async function toggleModel(model: ModelConfig) {
    setError(null);
    setSuccess(null);
    setSaving(true);
    try {
      await updateModel(model.id, { enabled: !model.enabled });
      setSuccess(model.enabled ? 'Model paused.' : 'Model enabled.');
      await loadModels(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The model status could not be changed.');
    } finally {
      setSaving(false);
    }
  }

  async function toggleThinking(model: ModelConfig) {
    setError(null);
    setSuccess(null);
    setSaving(true);
    try {
      await updateModel(model.id, { thinking: !model.thinking });
      setSuccess('Thinking setting updated.');
      await loadModels(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The thinking setting could not be changed.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="admin-panel">
      <h2>AI model management</h2>
      <p className="sub">
        Changes are versioned and audited. Verify model IDs against the Gemini
        catalogue before enabling them.
      </p>
      {error && <div className="error-banner" role="alert">{error}</div>}
      {success && <div className="success-banner" role="status">{success}</div>}

      <form className="model-form" onSubmit={(event) => void handleSubmit(event)}>
        <h3 className="model-form-heading">{editingId ? 'Edit model' : 'Add model'}</h3>
        <label>
          Friendly name
          <input
            aria-label="Friendly model name"
            value={form.name}
            onChange={(event) => setForm({ ...form, name: event.target.value })}
            maxLength={120}
            required
          />
        </label>
        <label>
          Gemini model ID
          <input
            aria-label="Model identifier"
            value={form.modelId}
            onChange={(event) => setForm({ ...form, modelId: event.target.value })}
            maxLength={101}
            required
          />
        </label>
        <label>
          Capability
          <select
            aria-label="Model capability"
            value={form.capability}
            onChange={(event) => {
              const capability = event.target.value as ModelCapability;
              setForm({ ...form, capability, thinking: capability === 'text' && form.thinking });
            }}
          >
            <option value="text">Text</option>
            <option value="tts">Text-to-speech</option>
          </select>
        </label>
        <label>
          Credit cost
          <input
            aria-label="Credit cost"
            type="number"
            min="1"
            max="1000"
            step="1"
            value={form.creditCost}
            onChange={(event) => setForm({ ...form, creditCost: event.target.value })}
            required
          />
        </label>
        <label className="model-thinking-option">
          <input
            type="checkbox"
            disabled={form.capability !== 'text'}
            checked={form.thinking}
            onChange={(event) => setForm({ ...form, thinking: event.target.checked })}
          />
          Enable high thinking (text models only)
        </label>
        <label>
          Status
          <select
            aria-label="Model status"
            value={form.enabled ? 'enabled' : 'paused'}
            onChange={(event) => setForm({ ...form, enabled: event.target.value === 'enabled' })}
          >
            <option value="enabled">Enabled</option>
            <option value="paused">Paused</option>
          </select>
        </label>
        {editingId && (
          <p className="admin-note model-form-warning">
            The Android app currently requests fixed model IDs. Replacing an ID can disconnect this configuration from app workflows and may require a separate app/backend update. Provider availability is not checked here.
          </p>
        )}
        <div className="model-form-actions">
          <button type="submit" className="button button-primary" disabled={saving}>
            {saving ? 'Saving…' : editingId ? 'Save changes' : 'Add model'}
          </button>
          {editingId && (
            <button type="button" className="button button-ghost" onClick={cancelEditing} disabled={saving}>
              Cancel
            </button>
          )}
        </div>
      </form>

      {loading ? (
        <div className="admin-panel" role="status">Loading models…</div>
      ) : (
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
            {models.map((model) => (
              <tr key={model.id}>
                <td>{model.name}</td>
                <td className="mono">{model.model_id}</td>
                <td>{model.capability}</td>
                <td>{model.credit_cost}</td>
                <td>{model.capability === 'text' ? (model.thinking ? 'High' : 'Default') : 'N/A'}</td>
                <td>{model.enabled ? 'Yes' : 'Paused'}</td>
                <td className="model-actions">
                  <button type="button" onClick={() => startEditing(model)} disabled={saving}>
                    Edit
                  </button>
                  <button type="button" onClick={() => void toggleModel(model)} disabled={saving}>
                    {model.enabled ? 'Pause' : 'Enable'}
                  </button>
                  {model.capability === 'text' && (
                    <button type="button" onClick={() => void toggleThinking(model)} disabled={saving}>
                      {model.thinking ? 'Use default thinking' : 'Use high thinking'}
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
      )}
    </div>
  );
}
