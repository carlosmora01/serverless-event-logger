/**
 * Log levels supported by the logger
 */
export type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'silent';

/**
 * Timestamp format options
 */
export type TimestampFormat = 'iso' | 'epoch';

/**
 * Configuration options for creating a logger instance
 */
export interface LoggerConfig {
  /** REQUIRED: Name of the lambda/service */
  service: string;
  /** Minimum log level to output. Default: 'info' */
  defaultLevel?: LogLevel;
  /** If true, disables all log output (useful for tests). Default: false */
  silent?: boolean;
  /** Array of field names to redact from logs (e.g., ['password', 'token']) */
  redactPaths?: string[];
  /** Timestamp format. Default: 'iso' */
  timestampFormat?: TimestampFormat;
  /** If true, outputs formatted JSON (useful for local development). Default: false */
  pretty?: boolean;
}

/**
 * Internal resolved configuration (all fields required)
 */
export interface ResolvedLoggerConfig {
  service: string;
  defaultLevel: LogLevel;
  silent: boolean;
  redactPaths: string[];
  timestampFormat: TimestampFormat;
  pretty: boolean;
}

/**
 * Base fields always present in log output
 */
export interface LogEntry {
  timestamp: string | number;
  level: LogLevel;
  message: string;
  service: string;
}

/**
 * Context fields extracted from NormalizedEvent
 */
export interface ContextFields {
  requestId?: string;
  userId?: string;
  tenantId?: string;
  tenantType?: string;
  segment?: string;
  path?: string;
  method?: string;
  userAgent?: string;
}

/**
 * Additional fields that can be added to log entries
 */
export interface AdditionalFields {
  [key: string]: unknown;
  error?: string;
  stack?: string;
  duration?: number;
  module?: string;
}

/**
 * Complete log output structure
 */
export type LogOutput = LogEntry & ContextFields & AdditionalFields;

/**
 * Timer interface returned by startTimer()
 */
export interface Timer {
  /** Call when the operation is complete */
  done: (data?: Record<string, unknown>) => void;
}

/**
 * Identity information from NormalizedEvent
 */
export interface EventIdentity {
  userId?: string;
  [key: string]: unknown;
}

/**
 * Context from NormalizedEvent
 */
export interface EventContext {
  requestId?: string;
  identity?: EventIdentity;
  segment?: string;
  tenantInfo?: {
    tenantId?: string;
    tenantType?: string;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

/**
 * Payload from NormalizedEvent
 */
export interface EventPayload {
  httpMethod?: string;
  path?: string;
  headers?: Record<string, string | undefined>;
  [key: string]: unknown;
}

/**
 * Minimal NormalizedEvent interface for context extraction.
 * Compatible with serverless-event-orchestrator's NormalizedEvent.
 */
export interface NormalizedEventLike {
  context?: EventContext;
  payload?: EventPayload;
  [key: string]: unknown;
}

/**
 * Logger interface defining the public API
 */
export interface ILogger {
  /** Log a debug message */
  debug(message: string, data?: Record<string, unknown>): void;
  /** Log an info message */
  info(message: string, data?: Record<string, unknown>): void;
  /** Log a warning message */
  warn(message: string, data?: Record<string, unknown>): void;
  /** Log an error message */
  error(message: string, data?: Record<string, unknown>): void;
  /** Create a new logger with context extracted from a NormalizedEvent */
  withContext(event: NormalizedEventLike): ILogger;
  /** Create a child logger with additional fixed fields */
  child(fields: Record<string, unknown>): ILogger;
  /** Convenience method to log an error with automatic serialization */
  logError(message: string, err: unknown, data?: Record<string, unknown>): void;
  /** Start a timer for measuring operation duration */
  startTimer(label: string): Timer;
}
