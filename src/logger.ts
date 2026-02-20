import type {
  LoggerConfig,
  ResolvedLoggerConfig,
  LogLevel,
  LogOutput,
  Timer,
  ILogger,
  NormalizedEventLike,
} from './types';
import { LOG_LEVELS, DEFAULT_CONFIG, ENV_VARS } from './constants';
import { redactFields, getTimestamp, formatLogEntry, extractContext, serializeError } from './utils';

/**
 * Resolves configuration by merging provided config with defaults and environment variables
 */
function resolveConfig(config: LoggerConfig): ResolvedLoggerConfig {
  const envLevel = process.env[ENV_VARS.LOG_LEVEL] as LogLevel | undefined;
  const envSilent = process.env[ENV_VARS.LOG_SILENT] === 'true';
  const envPretty = process.env[ENV_VARS.LOG_PRETTY] === 'true';

  return {
    service: config.service,
    defaultLevel: config.defaultLevel ?? envLevel ?? DEFAULT_CONFIG.defaultLevel,
    silent: config.silent ?? envSilent ?? DEFAULT_CONFIG.silent,
    redactPaths: config.redactPaths ?? DEFAULT_CONFIG.redactPaths,
    timestampFormat: config.timestampFormat ?? DEFAULT_CONFIG.timestampFormat,
    pretty: config.pretty ?? envPretty ?? DEFAULT_CONFIG.pretty,
  };
}

/**
 * Logger class for structured JSON logging.
 * Optimized for AWS Lambda and CloudWatch Insights.
 */
export class Logger implements ILogger {
  private readonly config: ResolvedLoggerConfig;
  private readonly contextData: Record<string, unknown>;

  constructor(config: LoggerConfig, context: Record<string, unknown> = {}) {
    this.config = resolveConfig(config);
    this.contextData = context;
  }

  /**
   * Creates a new Logger instance with context extracted from a NormalizedEvent.
   * The new logger includes requestId, userId, segment, path, method from the event.
   */
  withContext(event: NormalizedEventLike): Logger {
    const eventContext = extractContext(event);
    return new Logger(
      this.config,
      { ...this.contextData, ...eventContext }
    );
  }

  /**
   * Creates a child logger with additional fixed fields.
   * Useful for adding module-specific context.
   */
  child(fields: Record<string, unknown>): Logger {
    return new Logger(
      this.config,
      { ...this.contextData, ...fields }
    );
  }

  /**
   * Log a debug message. Only outputs if LOG_LEVEL is 'debug'.
   */
  debug(message: string, data?: Record<string, unknown>): void {
    this.log('debug', message, data);
  }

  /**
   * Log an info message.
   */
  info(message: string, data?: Record<string, unknown>): void {
    this.log('info', message, data);
  }

  /**
   * Log a warning message.
   */
  warn(message: string, data?: Record<string, unknown>): void {
    this.log('warn', message, data);
  }

  /**
   * Log an error message.
   */
  error(message: string, data?: Record<string, unknown>): void {
    this.log('error', message, data);
  }

  /**
   * Convenience method to log an error with automatic serialization.
   * Combines serializeError() + error() in a single call.
   *
   * @param message - Error description
   * @param err - The caught error (Error, string, or unknown)
   * @param data - Additional context data
   */
  logError(message: string, err: unknown, data?: Record<string, unknown>): void {
    const serialized = serializeError(err);
    this.log('error', message, { ...serialized, ...data });
  }

  /**
   * Starts a timer for measuring operation duration.
   * Call timer.done() when the operation completes.
   * 
   * @param label - Description of the operation being timed
   * @returns Timer object with done() method
   */
  startTimer(label: string): Timer {
    const start = Date.now();
    return {
      done: (data?: Record<string, unknown>) => {
        const duration = Date.now() - start;
        this.info(`${label} completed`, { duration, ...data });
      },
    };
  }

  /**
   * Internal method to output a log entry
   */
  private log(level: LogLevel, message: string, data?: Record<string, unknown>): void {
    // Check if logging is disabled
    if (this.config.silent) {
      return;
    }

    // Check log level threshold
    const currentLevelPriority = LOG_LEVELS[level];
    const configuredLevelPriority = LOG_LEVELS[this.config.defaultLevel];
    
    if (currentLevelPriority === undefined || configuredLevelPriority === undefined) {
      return;
    }
    
    if (currentLevelPriority < configuredLevelPriority) {
      return;
    }

    // Build log entry
    const entry: LogOutput = {
      timestamp: getTimestamp(this.config.timestampFormat),
      level,
      message,
      service: this.config.service,
      ...this.contextData,
      ...this.redact(data),
    };

    // Format output
    const output = formatLogEntry(entry, this.config.pretty);

    // Output to appropriate console method for CloudWatch categorization
    switch (level) {
      case 'error':
        console.error(output);
        break;
      case 'warn':
        console.warn(output);
        break;
      default:
        console.log(output);
    }
  }

  /**
   * Redacts sensitive fields from data
   */
  private redact(data?: Record<string, unknown>): Record<string, unknown> {
    if (!data || this.config.redactPaths.length === 0) {
      return data ?? {};
    }
    return redactFields(data, this.config.redactPaths);
  }
}

/**
 * Factory function to create a new Logger instance.
 * 
 * @example
 * ```typescript
 * const logger = createLogger({
 *   service: 'my-lambda',
 *   defaultLevel: 'info',
 * });
 * 
 * logger.info('Hello world', { userId: '123' });
 * ```
 */
export function createLogger(config: LoggerConfig): Logger {
  return new Logger(config);
}
