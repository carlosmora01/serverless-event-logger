import type { LogOutput, TimestampFormat } from '../types';

/**
 * Get current timestamp in the specified format
 */
export function getTimestamp(format: TimestampFormat): string | number {
  const now = new Date();
  return format === 'epoch' ? now.getTime() : now.toISOString();
}

/**
 * Format a log entry as JSON string
 * 
 * @param entry - The log entry to format
 * @param pretty - If true, formats with indentation for readability
 * @returns JSON string representation of the log entry
 */
export function formatLogEntry(entry: LogOutput, pretty: boolean): string {
  if (pretty) {
    return JSON.stringify(entry, null, 2);
  }
  return JSON.stringify(entry);
}

/**
 * Safely serialize error objects for logging
 */
export function serializeError(error: unknown): Record<string, unknown> {
  if (error instanceof Error) {
    return {
      error: error.message,
      stack: error.stack,
      name: error.name,
    };
  }

  if (typeof error === 'string') {
    return { error };
  }

  if (typeof error === 'object' && error !== null) {
    return error as Record<string, unknown>;
  }

  return { error: String(error) };
}
