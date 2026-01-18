import type { LogLevel, ResolvedLoggerConfig } from './types';

/**
 * Log level priority mapping.
 * Lower number = more verbose (will log more)
 */
export const LOG_LEVELS: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
  silent: 4,
} as const;

/**
 * Default configuration values
 */
export const DEFAULT_CONFIG: Omit<ResolvedLoggerConfig, 'service'> = {
  defaultLevel: 'info',
  silent: false,
  redactPaths: [],
  timestampFormat: 'iso',
  pretty: false,
} as const;

/**
 * Environment variable names
 */
export const ENV_VARS = {
  LOG_LEVEL: 'LOG_LEVEL',
  LOG_SILENT: 'LOG_SILENT',
  LOG_PRETTY: 'LOG_PRETTY',
} as const;

/**
 * Redaction placeholder
 */
export const REDACTED_VALUE = '[REDACTED]';
