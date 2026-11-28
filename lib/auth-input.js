// Reuse basic input checks in login, registration, and password reset.
export const isValidEmail = (value) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value ?? "").trim());

export const hasMinPasswordLength = (value) =>
  String(value ?? "").length >= 6;
