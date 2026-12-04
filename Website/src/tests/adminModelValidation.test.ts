import { describe, expect, it } from 'vitest';
import { isModelIdConflict, validateModelFields } from '../../../supabase/functions/admin-models/modelValidation';

describe('admin model server validation', () => {
  it('rejects invalid model IDs, malformed fields, and TTS thinking settings', () => {
    expect(validateModelFields({ name: 'Valid', modelId: 'Bad ID', capability: 'text', creditCost: 1 }, true))
      .toMatch(/valid model identifier/i);
    expect(validateModelFields({ name: 'Valid', modelId: 'valid-id', capability: 'tts', thinking: true }, true))
      .toMatch(/not supported for TTS/i);
    expect(validateModelFields({ name: 'Valid', modelId: 'valid-id', capability: 'text', creditCost: 1001 }, true))
      .toMatch(/between 1 and 1000/i);
    expect(validateModelFields({ capability: 'invalid' }, false)).toMatch(/text or tts/i);
    expect(validateModelFields({ model_id: null }, false)).toMatch(/valid model identifier/i);
    expect(validateModelFields({ modelId: 'valid-id', model_id: 'other-id' }, false)).toMatch(/must not conflict/i);
    expect(validateModelFields({ credit_cost: null }, false)).toMatch(/between 1 and 1000/i);
  });

  it('allows valid TTS configurations and recognizes database uniqueness conflicts', () => {
    expect(validateModelFields({
      name: 'Speech',
      modelId: 'gemini-3.8-flash-tts',
      capability: 'tts',
      thinking: false,
      creditCost: 2,
      enabled: true,
    }, true)).toBeNull();
    expect(isModelIdConflict({ code: '23505' })).toBe(true);
    expect(isModelIdConflict({ code: '42501' })).toBe(false);
  });
});
