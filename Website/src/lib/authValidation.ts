export const MIN_PASSWORD_LENGTH = 8;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Trim email for storage; never trim or case-fold passwords. */
export function normalizeEmail(raw: string): string {
  return raw.trim();
}

export function isValidEmail(raw: string): boolean {
  return EMAIL_RE.test(normalizeEmail(raw));
}

export function isValidPassword(raw: string): boolean {
  return raw.length >= MIN_PASSWORD_LENGTH;
}

export function passwordsMatch(a: string, b: string): boolean {
  return a === b;
}

export interface AuthFieldErrors {
  email?: string;
  password?: string;
  confirm?: string;
}

export function validateSignUpFields(emailRaw: string, password: string, confirm: string): AuthFieldErrors {
  const errors: AuthFieldErrors = {};
  const email = normalizeEmail(emailRaw);
  if (!email) errors.email = 'Email is required.';
  else if (!isValidEmail(email)) errors.email = 'Enter a valid email address.';
  if (!password) errors.password = 'Password is required.';
  else if (!isValidPassword(password)) errors.password = `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  if (confirm !== password) errors.confirm = 'Passwords do not match.';
  return errors;
}

export function validateLoginFields(emailRaw: string, password: string): AuthFieldErrors {
  const errors: AuthFieldErrors = {};
  if (!normalizeEmail(emailRaw)) errors.email = 'Email is required.';
  if (!password) errors.password = 'Password is required.';
  return errors;
}

export function validateResetFields(emailRaw: string): AuthFieldErrors {
  const errors: AuthFieldErrors = {};
  if (!normalizeEmail(emailRaw)) errors.email = 'Email is required.';
  else if (!isValidEmail(emailRaw)) errors.email = 'Enter a valid email address.';
  return errors;
}
