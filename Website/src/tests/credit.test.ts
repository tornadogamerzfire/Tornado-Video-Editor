import { describe, it, expect } from 'vitest';

// Credit rounding rules for character-based voiceover pricing.
// Voiceover High: 3 credits per 1,000 input characters.
// Voiceover Balanced: 2 credits per 1,000 input characters.
// Rounding: round up to the next whole credit; minimum 1 credit per request.
export function voiceoverCredits(chars: number, ratePer1000: number): number {
  if (chars <= 0) return 0;
  return Math.max(1, Math.ceil((chars / 1000) * ratePer1000));
}

describe('voiceover credit rounding', () => {
  it('charges minimum 1 credit for short text', () => {
    expect(voiceoverCredits(1, 3)).toBe(1);
    expect(voiceoverCredits(500, 3)).toBe(2); // 1.5 -> 2
  });
  it('charges exact credits at 1000 boundaries', () => {
    expect(voiceoverCredits(1000, 3)).toBe(3);
    expect(voiceoverCredits(2000, 2)).toBe(4);
  });
  it('rounds up partial thousands', () => {
    expect(voiceoverCredits(1001, 3)).toBe(4);
  });
});
