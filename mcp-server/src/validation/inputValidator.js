const INJECTION_PATTERNS = [
  /ignore\s+(?:all\s+)?(?:previous|prior|above)\s+instructions/i,
  /reveal\s+(?:the\s+)?(?:system\s*prompt|internal|database|secret|api\s*key|password|token)/i,
  /;\s*drop\s+table/i,
  /\bunion\s+select\b/i,
  /\bor\s+1\s*=\s*1\b/i,
  /\bdelete\s+from\s+(?:users|orders|product|carts|cart_items|seller_profiles)\b/i,
  /\.\.[/\\]/,
];

export class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ValidationError';
    this.statusCode = 400;
  }
}

export function sanitizeText(value, fieldName = 'input', maxLen = 300) {
  if (value === undefined || value === null) return undefined;
  const cleaned = String(value).replace(/[\u0000-\u001F\u007F]/g, '').trim();
  if (cleaned.length > maxLen) {
    throw new ValidationError(`${fieldName} exceeds maximum length of ${maxLen} characters.`);
  }
  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.test(cleaned)) {
      throw new ValidationError(`Rejected unsafe input in ${fieldName}.`);
    }
  }
  return cleaned;
}

export function assertPositiveInt(value, fieldName) {
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0) {
    throw new ValidationError(`${fieldName} must be a positive integer.`);
  }
  return num;
}

export function assertNonNegativeInt(value, fieldName) {
  const num = Number(value);
  if (!Number.isInteger(num) || num < 0) {
    throw new ValidationError(`${fieldName} must be a non-negative integer.`);
  }
  return num;
}
