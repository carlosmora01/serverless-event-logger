/**
 * serverless-event-logger
 * 
 * Lightweight, zero-dependency structured JSON logger for AWS Lambda.
 * Optimized for observability with automatic context extraction from serverless events.
 * 
 * @packageDocumentation
 */

export { Logger, createLogger } from './logger';

export type {
  LogLevel,
  LoggerConfig,
  Timer,
  ILogger,
  LogEntry,
  ContextFields,
  AdditionalFields,
  LogOutput,
  NormalizedEventLike,
  TimestampFormat,
} from './types';

export { LOG_LEVELS, REDACTED_VALUE } from './constants';

export { extractContext, generateRequestId } from './utils/extract-context';
export { serializeError } from './utils/format';
