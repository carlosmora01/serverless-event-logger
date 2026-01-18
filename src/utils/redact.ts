import { REDACTED_VALUE } from '../constants';

/**
 * Recursively redacts sensitive fields from an object.
 * Creates a new object without mutating the original.
 * 
 * @param data - The object to redact
 * @param paths - Array of field names to redact (case-insensitive matching)
 * @returns A new object with sensitive fields replaced by '[REDACTED]'
 */
export function redactFields(
  data: Record<string, unknown>,
  paths: string[]
): Record<string, unknown> {
  if (!data || typeof data !== 'object' || paths.length === 0) {
    return data;
  }

  const lowerPaths = paths.map((p) => p.toLowerCase());

  return redactRecursive(data, lowerPaths) as Record<string, unknown>;
}

function redactRecursive(
  obj: unknown,
  lowerPaths: string[]
): unknown {
  if (obj === null || obj === undefined) {
    return obj;
  }

  if (Array.isArray(obj)) {
    return obj.map((item) => redactRecursive(item, lowerPaths));
  }

  if (typeof obj !== 'object') {
    return obj;
  }

  const result: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
    if (lowerPaths.includes(key.toLowerCase())) {
      result[key] = REDACTED_VALUE;
    } else if (value !== null && typeof value === 'object') {
      result[key] = redactRecursive(value, lowerPaths);
    } else {
      result[key] = value;
    }
  }

  return result;
}
