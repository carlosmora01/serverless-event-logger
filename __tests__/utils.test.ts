import { extractContext, generateRequestId } from '../src/utils/extract-context';
import { redactFields } from '../src/utils/redact';
import { getTimestamp, formatLogEntry, serializeError } from '../src/utils/format';

describe('extractContext', () => {
  it('should extract all context fields from NormalizedEvent', () => {
    const event = {
      context: {
        requestId: 'req-abc123',
        identity: { userId: 'user-xyz' },
        segment: 'private',
      },
      payload: {
        httpMethod: 'GET',
        path: '/api/users',
        headers: {
          'user-agent': 'TestAgent/1.0',
        },
      },
    };

    const context = extractContext(event);

    expect(context.requestId).toBe('req-abc123');
    expect(context.userId).toBe('user-xyz');
    expect(context.segment).toBe('private');
    expect(context.method).toBe('GET');
    expect(context.path).toBe('/api/users');
    expect(context.userAgent).toBe('TestAgent/1.0');
  });

  it('should handle missing context gracefully', () => {
    const event = {};
    const context = extractContext(event);

    expect(context.requestId).toMatch(/^req_/);
    expect(context.userId).toBeUndefined();
    expect(context.segment).toBeUndefined();
  });

  it('should handle User-Agent with capital case', () => {
    const event = {
      context: {},
      payload: {
        headers: {
          'User-Agent': 'CapitalAgent/1.0',
        },
      },
    };

    const context = extractContext(event);
    expect(context.userAgent).toBe('CapitalAgent/1.0');
  });
});

describe('extractContext - tenant info', () => {
  it('should extract tenantId from event.context.tenantInfo', () => {
    const event = {
      context: {
        requestId: 'req-123',
        identity: { userId: 'user-1' },
        segment: 'private',
        tenantInfo: {
          tenantId: 'org_century21',
          tenantType: 'ORG',
        },
      },
      payload: {
        httpMethod: 'GET',
        path: '/properties',
      },
    };

    const context = extractContext(event);

    expect(context.tenantId).toBe('org_century21');
    expect(context.tenantType).toBe('ORG');
    expect(context.requestId).toBe('req-123');
    expect(context.userId).toBe('user-1');
  });

  it('should extract PERSON tenant type', () => {
    const event = {
      context: {
        tenantInfo: {
          tenantId: 'person_agent_x',
          tenantType: 'PERSON',
        },
      },
      payload: {},
    };

    const context = extractContext(event);

    expect(context.tenantId).toBe('person_agent_x');
    expect(context.tenantType).toBe('PERSON');
  });

  it('should not include tenantId when tenantInfo is missing', () => {
    const event = {
      context: {
        requestId: 'req-123',
        segment: 'public',
      },
      payload: {},
    };

    const context = extractContext(event);

    expect(context.tenantId).toBeUndefined();
    expect(context.tenantType).toBeUndefined();
  });

  it('should handle tenantInfo without tenantId gracefully', () => {
    const event = {
      context: {
        tenantInfo: {},
      },
      payload: {},
    };

    const context = extractContext(event);

    expect(context.tenantId).toBeUndefined();
    expect(context.tenantType).toBeUndefined();
  });
});

describe('generateRequestId', () => {
  it('should generate unique request IDs', () => {
    const id1 = generateRequestId();
    const id2 = generateRequestId();

    expect(id1).not.toBe(id2);
    expect(id1).toMatch(/^req_/);
    expect(id2).toMatch(/^req_/);
  });
});

describe('redactFields', () => {
  it('should redact specified fields', () => {
    const data = {
      username: 'john',
      password: 'secret123',
      email: 'john@example.com',
    };

    const result = redactFields(data, ['password']);

    expect(result.username).toBe('john');
    expect(result.password).toBe('[REDACTED]');
    expect(result.email).toBe('john@example.com');
  });

  it('should redact nested fields', () => {
    const data = {
      user: {
        name: 'John',
        credentials: {
          token: 'abc123',
          apiKey: 'xyz789',
        },
      },
    };

    const result = redactFields(data, ['token', 'apiKey']) as any;

    expect(result.user.name).toBe('John');
    expect(result.user.credentials.token).toBe('[REDACTED]');
    expect(result.user.credentials.apiKey).toBe('[REDACTED]');
  });

  it('should handle arrays', () => {
    const data = {
      items: [
        { id: 1, secret: 'a' },
        { id: 2, secret: 'b' },
      ],
    };

    const result = redactFields(data, ['secret']) as any;

    expect(result.items[0].secret).toBe('[REDACTED]');
    expect(result.items[1].secret).toBe('[REDACTED]');
    expect(result.items[0].id).toBe(1);
  });

  it('should return original data if no paths to redact', () => {
    const data = { foo: 'bar' };
    const result = redactFields(data, []);
    expect(result).toBe(data);
  });

  it('should handle null and undefined values', () => {
    const data = {
      nullField: null,
      undefinedField: undefined,
      password: 'secret',
    };

    const result = redactFields(data, ['password']);

    expect(result.nullField).toBeNull();
    expect(result.undefinedField).toBeUndefined();
    expect(result.password).toBe('[REDACTED]');
  });
});

describe('getTimestamp', () => {
  it('should return ISO string for iso format', () => {
    const timestamp = getTimestamp('iso');
    expect(typeof timestamp).toBe('string');
    expect(timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
  });

  it('should return epoch number for epoch format', () => {
    const timestamp = getTimestamp('epoch');
    expect(typeof timestamp).toBe('number');
    expect(timestamp).toBeGreaterThan(0);
  });
});

describe('formatLogEntry', () => {
  const entry = {
    timestamp: '2024-01-15T10:30:00.000Z',
    level: 'info' as const,
    message: 'Test',
    service: 'test-service',
  };

  it('should return compact JSON by default', () => {
    const result = formatLogEntry(entry, false);
    expect(result).not.toContain('\n');
    expect(JSON.parse(result)).toEqual(entry);
  });

  it('should return formatted JSON when pretty is true', () => {
    const result = formatLogEntry(entry, true);
    expect(result).toContain('\n');
    expect(result).toContain('  ');
    expect(JSON.parse(result)).toEqual(entry);
  });
});

describe('serializeError', () => {
  it('should serialize Error objects', () => {
    const error = new Error('Test error');
    const result = serializeError(error);

    expect(result.error).toBe('Test error');
    expect(result.name).toBe('Error');
    expect(result.stack).toBeDefined();
  });

  it('should handle string errors', () => {
    const result = serializeError('Something went wrong');
    expect(result.error).toBe('Something went wrong');
  });

  it('should handle object errors', () => {
    const result = serializeError({ code: 'ERR_001', message: 'Custom error' });
    expect(result.code).toBe('ERR_001');
    expect(result.message).toBe('Custom error');
  });

  it('should handle other types', () => {
    const result = serializeError(42);
    expect(result.error).toBe('42');
  });
});
