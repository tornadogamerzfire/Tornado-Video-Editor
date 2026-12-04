const CAPABILITIES = new Set(['text', 'tts']);
const MODEL_ID_RE = /^[a-z0-9][a-z0-9._-]{1,100}$/;

export function validateModelFields(value: Record<string, unknown>, creating: boolean): string | null {
  if (creating || 'name' in value) {
    if (typeof value.name !== 'string' || value.name.trim().length < 1 || value.name.trim().length > 120) {
      return 'name must be 1-120 characters';
    }
  }
  if ('modelId' in value && 'model_id' in value && value.modelId !== value.model_id) {
    return 'modelId fields must not conflict';
  }
  const hasModelId = 'modelId' in value || 'model_id' in value;
  const modelId = 'modelId' in value ? value.modelId : value.model_id;
  if (creating || hasModelId) {
    if (typeof modelId !== 'string' || !MODEL_ID_RE.test(modelId)) {
      return 'modelId must be a valid model identifier';
    }
  }
  if (value.capability !== undefined && (typeof value.capability !== 'string' || !CAPABILITIES.has(value.capability))) {
    return 'capability must be text or tts';
  }
  if (value.thinking !== undefined && typeof value.thinking !== 'boolean') return 'thinking must be a boolean';
  if (value.capability === 'tts' && value.thinking === true) return 'thinking is not supported for TTS models';
  if ('creditCost' in value && 'credit_cost' in value && value.creditCost !== value.credit_cost) {
    return 'creditCost fields must not conflict';
  }
  const hasCreditCost = 'creditCost' in value || 'credit_cost' in value;
  const creditCost = 'creditCost' in value ? value.creditCost : value.credit_cost;
  if (hasCreditCost && (!Number.isSafeInteger(creditCost) || (creditCost as number) < 1 || (creditCost as number) > 1000)) {
    return 'creditCost must be an integer between 1 and 1000';
  }
  if (value.enabled !== undefined && typeof value.enabled !== 'boolean') return 'enabled must be a boolean';
  if ('fallbackModelId' in value && 'fallback_model_id' in value && value.fallbackModelId !== value.fallback_model_id) {
    return 'fallback model fields must not conflict';
  }
  const hasFallback = 'fallbackModelId' in value || 'fallback_model_id' in value;
  const fallback = 'fallbackModelId' in value ? value.fallbackModelId : value.fallback_model_id;
  if (hasFallback && fallback !== null && (typeof fallback !== 'string' || !MODEL_ID_RE.test(fallback))) {
    return 'fallbackModelId must be null or a valid model identifier';
  }
  return null;
}

export function isModelIdConflict(error: { code?: unknown } | null | undefined): boolean {
  return error?.code === '23505';
}
