import { describe, expect, it } from 'vitest';
import {
  MIN_PASSWORD_LENGTH,
  isValidEmail,
  isValidPassword,
  normalizeEmail,
  passwordsMatch,
  validateLoginFields,
  validateResetFields,
  validateSignUpFields,
} from '@/lib/authValidation';

describe('authValidation', () => {
  it('trims email but never password', () => {
    expect(normalizeEmail('  a@b.com  ')).toBe('a@b.com');
    const errors = validateSignUpFields('  a@b.com  ', '  pass  ', '  pass  ');
    // password is not trimmed: the raw string is used for comparison/policy
    expect(errors.password).toBeUndefined();
    expect(passwordsMatch(' pa ss ', ' pa ss ')).toBe(true);
  });

  it('validates email format', () => {
    expect(isValidEmail('a@b.com')).toBe(true);
    expect(isValidEmail('not-an-email')).toBe(false);
    expect(isValidEmail('')).toBe(false);
  });

  it('validates password length policy', () => {
    expect(isValidPassword('x'.repeat(MIN_PASSWORD_LENGTH))).toBe(true);
    expect(isValidPassword('short')).toBe(false);
  });

  it('requires matching confirmation', () => {
    const err = validateSignUpFields('a@b.com', 'password123', 'different');
    expect(err.confirm).toBe('Passwords do not match.');
    const ok = validateSignUpFields('a@b.com', 'password123', 'password123');
    expect(ok.confirm).toBeUndefined();
  });

  it('login validation requires both fields', () => {
    const err = validateLoginFields('  ', '');
    expect(err.email).toBeTruthy();
    expect(err.password).toBeTruthy();
    expect(validateLoginFields('a@b.com', 'pw').password).toBeUndefined();
  });

  it('reset validation requires a valid email', () => {
    expect(validateResetFields('  ').email).toBeTruthy();
    expect(validateResetFields('bad').email).toBeTruthy();
    expect(validateResetFields('a@b.com').email).toBeUndefined();
  });
});
