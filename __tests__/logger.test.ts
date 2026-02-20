import { createLogger, Logger } from '../src';

describe('Logger', () => {
  let consoleSpy: jest.SpyInstance;
  let consoleWarnSpy: jest.SpyInstance;
  let consoleErrorSpy: jest.SpyInstance;

  beforeEach(() => {
    consoleSpy = jest.spyOn(console, 'log').mockImplementation();
    consoleWarnSpy = jest.spyOn(console, 'warn').mockImplementation();
    consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation();
  });

  afterEach(() => {
    consoleSpy.mockRestore();
    consoleWarnSpy.mockRestore();
    consoleErrorSpy.mockRestore();
  });

  describe('createLogger', () => {
    it('should create a Logger instance', () => {
      const logger = createLogger({ service: 'test-service' });
      expect(logger).toBeInstanceOf(Logger);
    });
  });

  describe('basic logging', () => {
    it('should log info with correct structure', () => {
      const logger = createLogger({ service: 'test-service' });
      logger.info('Test message', { extra: 'data' });

      expect(consoleSpy).toHaveBeenCalledTimes(1);
      const output = JSON.parse(consoleSpy.mock.calls[0][0]);

      expect(output.level).toBe('info');
      expect(output.message).toBe('Test message');
      expect(output.service).toBe('test-service');
      expect(output.extra).toBe('data');
      expect(output.timestamp).toBeDefined();
    });

    it('should log debug messages', () => {
      const logger = createLogger({ service: 'test', defaultLevel: 'debug' });
      logger.debug('Debug message');

      expect(consoleSpy).toHaveBeenCalledTimes(1);
      const output = JSON.parse(consoleSpy.mock.calls[0][0]);
      expect(output.level).toBe('debug');
    });

    it('should log warn messages using console.warn', () => {
      const logger = createLogger({ service: 'test' });
      logger.warn('Warning message');

      expect(consoleWarnSpy).toHaveBeenCalledTimes(1);
      const output = JSON.parse(consoleWarnSpy.mock.calls[0][0]);
      expect(output.level).toBe('warn');
    });

    it('should log error messages using console.error', () => {
      const logger = createLogger({ service: 'test' });
      logger.error('Error message');

      expect(consoleErrorSpy).toHaveBeenCalledTimes(1);
      const output = JSON.parse(consoleErrorSpy.mock.calls[0][0]);
      expect(output.level).toBe('error');
    });
  });

  describe('log level filtering', () => {
    it('should respect log level threshold', () => {
      const logger = createLogger({ service: 'test', defaultLevel: 'warn' });

      logger.debug('Should not appear');
      logger.info('Should not appear');
      logger.warn('Should appear');
      logger.error('Should also appear');

      expect(consoleSpy).toHaveBeenCalledTimes(0);
      expect(consoleWarnSpy).toHaveBeenCalledTimes(1);
      expect(consoleErrorSpy).toHaveBeenCalledTimes(1);
    });

    it('should not log anything when silent is true', () => {
      const logger = createLogger({ service: 'test', silent: true });

      logger.debug('Silent');
      logger.info('Silent');
      logger.warn('Silent');
      logger.error('Silent');

      expect(consoleSpy).toHaveBeenCalledTimes(0);
      expect(consoleWarnSpy).toHaveBeenCalledTimes(0);
      expect(consoleErrorSpy).toHaveBeenCalledTimes(0);
    });
  });

  describe('withContext', () => {
    it('should add context from NormalizedEvent', () => {
      const logger = createLogger({ service: 'test' });
      const mockEvent = {
        context: {
          requestId: 'req-123',
          identity: { userId: 'user-456' },
          segment: 'private',
        },
        payload: {
          httpMethod: 'POST',
          path: '/users',
        },
      };

      const contextLogger = logger.withContext(mockEvent);
      contextLogger.info('With context');

      const output = JSON.parse(consoleSpy.mock.calls[0][0]);
      expect(output.requestId).toBe('req-123');
      expect(output.userId).toBe('user-456');
      expect(output.segment).toBe('private');
      expect(output.method).toBe('POST');
      expect(output.path).toBe('/users');
    });

    it('should generate requestId if not provided', () => {
      const logger = createLogger({ service: 'test' });
      const contextLogger = logger.withContext({ context: {}, payload: {} });
      contextLogger.info('No requestId');

      const output = JSON.parse(consoleSpy.mock.calls[0][0]);
      expect(output.requestId).toMatch(/^req_/);
    });

    it('should extract userAgent from headers', () => {
      const logger = createLogger({ service: 'test' });
      const mockEvent = {
        context: {},
        payload: {
          headers: {
            'user-agent': 'Mozilla/5.0',
          },
        },
      };

      const contextLogger = logger.withContext(mockEvent);
      contextLogger.info('With user agent');

      const output = JSON.parse(consoleSpy.mock.calls[0][0]);
      expect(output.userAgent).toBe('Mozilla/5.0');
    });
  });

  describe('withContext - tenant info', () => {
    it('should include tenantId and tenantType in log output', () => {
      const logger = createLogger({ service: 'test' });
      const mockEvent = {
        context: {
          requestId: 'req-123',
          identity: { userId: 'user-456' },
          segment: 'private',
          tenantInfo: {
            tenantId: 'org_century21',
            tenantType: 'ORG',
          },
        },
        payload: {
          httpMethod: 'POST',
          path: '/properties',
        },
      };

      const contextLogger = logger.withContext(mockEvent);
      contextLogger.info('Property created', { propertyId: 'prop-1' });

      const output = JSON.parse(consoleSpy.mock.calls[0][0]);
      expect(output.tenantId).toBe('org_century21');
      expect(output.tenantType).toBe('ORG');
      expect(output.userId).toBe('user-456');
      expect(output.segment).toBe('private');
      expect(output.propertyId).toBe('prop-1');
    });

    it('should propagate tenantId to child loggers', () => {
      const logger = createLogger({ service: 'test' });
      const contextLogger = logger.withContext({
        context: {
          tenantInfo: {
            tenantId: 'org_abc',
            tenantType: 'ORG',
          },
        },
        payload: {},
      });

      const childLogger = contextLogger.child({ module: 'DynamoRepository' });
      childLogger.info('Query executed');

      const output = JSON.parse(consoleSpy.mock.calls[0][0]);
      expect(output.tenantId).toBe('org_abc');
      expect(output.module).toBe('DynamoRepository');
    });

    it('should work without tenantInfo (public routes)', () => {
      const logger = createLogger({ service: 'test' });
      const contextLogger = logger.withContext({
        context: { segment: 'public' },
        payload: {},
      });

      contextLogger.info('Public search');

      const output = JSON.parse(consoleSpy.mock.calls[0][0]);
      expect(output.tenantId).toBeUndefined();
      expect(output.segment).toBe('public');
    });
  });

  describe('child logger', () => {
    it('should create child logger with additional fields', () => {
      const logger = createLogger({ service: 'test' });
      const childLogger = logger.child({ module: 'database' });

      childLogger.info('Child message');

      const output = JSON.parse(consoleSpy.mock.calls[0][0]);
      expect(output.module).toBe('database');
      expect(output.service).toBe('test');
    });

    it('should inherit parent context', () => {
      const logger = createLogger({ service: 'test' });
      const contextLogger = logger.withContext({
        context: { requestId: 'req-123' },
        payload: {},
      });
      const childLogger = contextLogger.child({ module: 'validation' });

      childLogger.info('Nested context');

      const output = JSON.parse(consoleSpy.mock.calls[0][0]);
      expect(output.requestId).toBe('req-123');
      expect(output.module).toBe('validation');
    });
  });

  describe('logError', () => {
    it('should serialize Error objects and log as error level', () => {
      const logger = createLogger({ service: 'test' });
      const error = new Error('Database connection failed');

      logger.logError('Failed to save property', error, { propertyId: 'prop-1' });

      expect(consoleErrorSpy).toHaveBeenCalledTimes(1);
      const output = JSON.parse(consoleErrorSpy.mock.calls[0][0]);
      expect(output.level).toBe('error');
      expect(output.message).toBe('Failed to save property');
      expect(output.error).toBe('Database connection failed');
      expect(output.name).toBe('Error');
      expect(output.stack).toBeDefined();
      expect(output.propertyId).toBe('prop-1');
    });

    it('should handle string errors', () => {
      const logger = createLogger({ service: 'test' });
      logger.logError('Something failed', 'Connection timeout');

      const output = JSON.parse(consoleErrorSpy.mock.calls[0][0]);
      expect(output.error).toBe('Connection timeout');
    });

    it('should handle unknown errors', () => {
      const logger = createLogger({ service: 'test' });
      logger.logError('Unknown failure', 42);

      const output = JSON.parse(consoleErrorSpy.mock.calls[0][0]);
      expect(output.error).toBe('42');
    });
  });

  describe('startTimer', () => {
    it('should measure elapsed time', () => {
      jest.useFakeTimers();
      const logger = createLogger({ service: 'test' });

      const timer = logger.startTimer('database-query');
      jest.advanceTimersByTime(150);
      timer.done({ recordsFound: 10 });

      const output = JSON.parse(consoleSpy.mock.calls[0][0]);
      expect(output.message).toBe('database-query completed');
      expect(output.duration).toBe(150);
      expect(output.recordsFound).toBe(10);

      jest.useRealTimers();
    });
  });

  describe('redaction', () => {
    it('should redact sensitive fields', () => {
      const logger = createLogger({
        service: 'test',
        redactPaths: ['password', 'token'],
      });

      logger.info('Login', { username: 'john', password: 'secret123' });

      const output = JSON.parse(consoleSpy.mock.calls[0][0]);
      expect(output.username).toBe('john');
      expect(output.password).toBe('[REDACTED]');
    });

    it('should redact nested fields', () => {
      const logger = createLogger({
        service: 'test',
        redactPaths: ['apiKey'],
      });

      logger.info('Config', {
        settings: {
          apiKey: 'super-secret',
          endpoint: 'https://api.example.com',
        },
      });

      const output = JSON.parse(consoleSpy.mock.calls[0][0]);
      expect(output.settings.apiKey).toBe('[REDACTED]');
      expect(output.settings.endpoint).toBe('https://api.example.com');
    });

    it('should be case-insensitive when redacting', () => {
      const logger = createLogger({
        service: 'test',
        redactPaths: ['password'],
      });

      logger.info('Credentials', { PASSWORD: 'secret', Password: 'hidden' });

      const output = JSON.parse(consoleSpy.mock.calls[0][0]);
      expect(output.PASSWORD).toBe('[REDACTED]');
      expect(output.Password).toBe('[REDACTED]');
    });
  });

  describe('timestamp format', () => {
    it('should use ISO format by default', () => {
      const logger = createLogger({ service: 'test' });
      logger.info('Test');

      const output = JSON.parse(consoleSpy.mock.calls[0][0]);
      expect(typeof output.timestamp).toBe('string');
      expect(output.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    });

    it('should use epoch format when configured', () => {
      const logger = createLogger({ service: 'test', timestampFormat: 'epoch' });
      logger.info('Test');

      const output = JSON.parse(consoleSpy.mock.calls[0][0]);
      expect(typeof output.timestamp).toBe('number');
    });
  });

  describe('pretty format', () => {
    it('should output formatted JSON when pretty is true', () => {
      const logger = createLogger({ service: 'test', pretty: true });
      logger.info('Pretty test');

      expect(consoleSpy).toHaveBeenCalledTimes(1);
      const output = consoleSpy.mock.calls[0][0];
      expect(output).toContain('\n');
      expect(output).toContain('  ');
    });
  });
});
