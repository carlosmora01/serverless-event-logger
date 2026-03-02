# serverless-event-logger

Lightweight, zero-dependency structured JSON logger for AWS Lambda. Optimized for observability with automatic context extraction from `serverless-event-orchestrator` events.

**Version:** 1.1.1

## Features

- **Zero dependencies** - Minimal bundle size (< 5KB minified)
- **Structured JSON output** - Perfect for CloudWatch Insights queries
- **Automatic context extraction** - Captures requestId, userId, tenantId, segment from NormalizedEvent
- **Multi-tenant support** - Extracts `tenantId` and `tenantType` for tenant-aware logging
- **Log level filtering** - debug, info, warn, error, silent
- **Sensitive data redaction** - Automatically redact passwords, tokens, etc.
- **Timer utility** - Measure operation duration with `startTimer()`
- **Child loggers** - Add module-specific context (repositories, services)
- **Error serialization** - `logError()` method for convenient error logging
- **TypeScript first** - Full type definitions included

---

## Installation

### For MLHolding Lambdas (Local Workspace)

```bash
# From your lambda directory
npm install ../serverless-event-logger
```

Or add to `package.json`:

```json
{
  "dependencies": {
    "serverless-event-logger": "file:../serverless-event-logger"
  }
}
```

### From npm (if published)

```bash
npm install serverless-event-logger
```

---

## Lambda Integration Guide

This guide shows the **recommended architecture** for integrating the logger in MLHolding Lambdas.

### 1. Create Logger Instance (Module Level)

Create a centralized logger instance for your Lambda:

```typescript
// src/infrastructure/logging/logger.ts
import { createLogger } from 'serverless-event-logger';

export const logger = createLogger({
  service: process.env.LAMBDA_NAME || 'ml-properties-lambda',
  redactPaths: ['password', 'token', 'authorization', 'apiKey', 'accessToken', 'refreshToken'],
});
```

### 2. Use in Handler (with Context)

The handler extracts context from `NormalizedEvent` and passes the enriched logger to use cases:

```typescript
// src/application/handlers/property/createProperty.handler.ts
import { NormalizedEvent, HttpResponse, httpResponse } from 'serverless-event-orchestrator';
import { logger } from '../../../infrastructure/logging/logger';
import { CreatePropertyUseCase } from '../../use-cases/property/CreatePropertyUseCase';
import { container } from '../../../infrastructure/di/container';

export async function createPropertyHandler(event: NormalizedEvent): Promise<HttpResponse> {
  // Create logger with full request context (requestId, userId, tenantId, path, etc.)
  const log = logger.withContext(event);
  
  log.info('Create property request received');
  
  try {
    const useCase = container.resolve(CreatePropertyUseCase);
    const result = await useCase.execute(event, log);
    
    log.info('Property created successfully', { propertyId: result.id });
    return httpResponse.created(result);
  } catch (error) {
    log.logError('Failed to create property', error);
    throw error;
  }
}
```

### 3. Use in Use Cases

Use cases receive the logger and can create child loggers for sub-operations:

```typescript
// src/application/use-cases/property/CreatePropertyUseCase.ts
import { injectable, inject } from 'tsyringe';
import { NormalizedEvent } from 'serverless-event-orchestrator';
import { ILogger } from 'serverless-event-logger';
import { IPropertiesRepository } from '../../../domain/repositories/IPropertiesRepository';

@injectable()
export class CreatePropertyUseCase {
  constructor(
    @inject('IPropertiesRepository') private readonly propertiesRepo: IPropertiesRepository,
  ) {}

  async execute(event: NormalizedEvent, log: ILogger): Promise<Property> {
    const dto = event.payload.body as CreatePropertyDTO;
    const { userId, tenantId } = event.context.tenantInfo || {};
    
    log.debug('Validating property data', { title: dto.title });
    
    // Timer for measuring repository operation
    const timer = log.startTimer('save-property');
    
    const property = await this.propertiesRepo.create({
      ...dto,
      userId,
      tenantId,
    });
    
    timer.done({ propertyId: property.id });
    
    return property;
  }
}
```

### 4. Use in Repositories (Child Logger)

Repositories use child loggers to add module context:

```typescript
// src/infrastructure/repositories/DynamoPropertiesRepository.ts
import { injectable } from 'tsyringe';
import { logger } from '../logging/logger';
import { IPropertiesRepository } from '../../domain/repositories/IPropertiesRepository';

@injectable()
export class DynamoPropertiesRepository implements IPropertiesRepository {
  private readonly log = logger.child({ module: 'DynamoPropertiesRepository' });

  async create(data: CreatePropertyData): Promise<Property> {
    const timer = this.log.startTimer('dynamodb-put');
    
    try {
      const property = new PropertyModel(data);
      await property.save();
      
      timer.done({ propertyId: property.id, tenantId: data.tenantId });
      return property;
    } catch (error) {
      this.log.logError('Failed to save property to DynamoDB', error, { 
        tenantId: data.tenantId 
      });
      throw error;
    }
  }
  
  async findByTenant(tenantId: string, options?: QueryOptions): Promise<Property[]> {
    this.log.debug('Querying properties by tenant', { tenantId, options });
    
    const timer = this.log.startTimer('dynamodb-query');
    const results = await PropertyModel.query('tenantId').eq(tenantId).exec();
    timer.done({ count: results.length, tenantId });
    
    return results;
  }
}
```

---

## API Reference

### `createLogger(config)`

Creates a new logger instance.

```typescript
interface LoggerConfig {
  service: string;                    // REQUIRED: Name of your lambda/service
  defaultLevel?: LogLevel;            // Default: 'info'
  silent?: boolean;                   // Default: false (set true for tests)
  redactPaths?: string[];             // Fields to redact (e.g., ['password', 'token'])
  timestampFormat?: 'iso' | 'epoch';  // Default: 'iso'
  pretty?: boolean;                   // Default: false (formatted output for local dev)
}

type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'silent';
```

### Logging Methods

```typescript
logger.debug(message: string, data?: object): void  // Only if LOG_LEVEL=debug
logger.info(message: string, data?: object): void
logger.warn(message: string, data?: object): void
logger.error(message: string, data?: object): void
```

### `logger.logError(message, error, data?)`

Convenience method that serializes errors automatically:

```typescript
try {
  await riskyOperation();
} catch (error) {
  log.logError('Operation failed', error, { operationId: '123' });
  // Output includes: error (message), name, stack, plus your data
}
```

### `logger.withContext(event)`

Creates a new logger with context extracted from a `NormalizedEvent`:

```typescript
const log = logger.withContext(event);
// Extracts: requestId, userId, tenantId, tenantType, segment, path, method, userAgent
```

**Extracted fields from NormalizedEvent:**

| Field | Source |
|-------|--------|
| `requestId` | `event.context.requestId` (or auto-generated) |
| `userId` | `event.context.identity.userId` |
| `tenantId` | `event.context.tenantInfo.tenantId` |
| `tenantType` | `event.context.tenantInfo.tenantType` |
| `segment` | `event.context.segment` |
| `path` | `event.payload.path` |
| `method` | `event.payload.httpMethod` |
| `userAgent` | `event.payload.headers['user-agent']` |

### `logger.child(fields)`

Creates a child logger with additional fixed fields:

```typescript
const repoLog = logger.child({ module: 'DynamoPropertiesRepository' });
repoLog.info('Query executed', { table: 'Properties' });
// Output includes: module: 'DynamoPropertiesRepository'
```

### `logger.startTimer(label)`

Measures operation duration:

```typescript
const timer = log.startTimer('external-api-call');
await callExternalAPI();
timer.done({ statusCode: 200, endpoint: '/search' });
// Output: {"message":"external-api-call completed","duration":234,"statusCode":200,...}
```

---

## Configuration

### Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `LOG_LEVEL` | Minimum log level (`debug`, `info`, `warn`, `error`, `silent`) | `info` |
| `LOG_SILENT` | Disable all logs (`true`/`false`) | `false` |
| `LOG_PRETTY` | Formatted JSON output for local dev | `false` |

**Recommended `template.yaml` config:**

```yaml
Globals:
  Function:
    Environment:
      Variables:
        LOG_LEVEL: info
        # LOG_PRETTY: true  # Enable only for local debugging
```

### Sensitive Data Redaction

```typescript
const logger = createLogger({
  service: 'ml-auth-lambda',
  redactPaths: ['password', 'token', 'authorization', 'apiKey', 'accessToken', 'refreshToken', 'secret'],
});

logger.info('Login attempt', { 
  username: 'john',
  password: 'secret123',
  headers: { authorization: 'Bearer xyz' }
});
// Output: {..., "password": "[REDACTED]", "headers": { "authorization": "[REDACTED]" }}
```

---

## Log Output Structure

### Base Fields (always present)

```json
{
  "timestamp": "2024-01-15T10:30:00.000Z",
  "level": "info",
  "message": "Property created",
  "service": "ml-properties-lambda"
}
```

### Context Fields (with `withContext`)

```json
{
  "timestamp": "2024-01-15T10:30:00.000Z",
  "level": "info",
  "message": "Property created",
  "service": "ml-properties-lambda",
  "requestId": "req_m2abc123_xyz789",
  "userId": "user_abc123",
  "tenantId": "org_century21",
  "tenantType": "ORG",
  "segment": "private",
  "path": "/properties",
  "method": "POST"
}
```

### Error Output (with `logError`)

```json
{
  "timestamp": "2024-01-15T10:30:00.000Z",
  "level": "error",
  "message": "Failed to save property",
  "service": "ml-properties-lambda",
  "requestId": "req_m2abc123_xyz789",
  "tenantId": "org_century21",
  "error": "ConditionalCheckFailedException",
  "name": "Error",
  "stack": "Error: ConditionalCheckFailedException\n    at ..."
}
```

---

## CloudWatch Insights Queries

### Find errors by service

```sql
fields @timestamp, message, path, method, error, userId, tenantId
| filter level = "error"
| filter service = "ml-properties-lambda"
| sort @timestamp desc
| limit 100
```

### Errors by tenant

```sql
fields @timestamp, message, error, path, userId
| filter level = "error"
| filter tenantId = "org_century21"
| sort @timestamp desc
| limit 50
```

### Activity for a specific tenant

```sql
fields @timestamp, level, message, path, method, userId
| filter tenantId = "org_century21"
| sort @timestamp desc
| limit 100
```

### Latency analysis by endpoint

```sql
fields @timestamp, path, method, duration, tenantId
| filter message like /completed/
| stats avg(duration) as avg_ms, max(duration) as max_ms, count() as requests by path, method
| sort avg_ms desc
```

### Slow operations (> 1 second)

```sql
fields @timestamp, message, duration, path, tenantId, userId
| filter duration > 1000
| sort duration desc
| limit 50
```

### User activity trace

```sql
fields @timestamp, level, message, path, method, tenantId
| filter userId = "user_abc123"
| sort @timestamp desc
| limit 50
```

### Request trace by requestId

```sql
fields @timestamp, level, message, module, duration
| filter requestId = "req_m2abc123_xyz789"
| sort @timestamp asc
```

### Tenant usage statistics

```sql
fields tenantId
| filter level = "info"
| stats count() as requests by tenantId
| sort requests desc
| limit 20
```

---

## Project Structure (Recommended)

```
ml-properties-lambda/
├── src/
│   ├── application/
│   │   ├── handlers/
│   │   │   └── property/
│   │   │       └── createProperty.handler.ts   # Uses logger.withContext(event)
│   │   └── use-cases/
│   │       └── property/
│   │           └── CreatePropertyUseCase.ts    # Receives ILogger as parameter
│   │
│   ├── infrastructure/
│   │   ├── logging/
│   │   │   └── logger.ts                       # createLogger({ service: '...' })
│   │   │
│   │   └── repositories/
│   │       └── DynamoPropertiesRepository.ts   # Uses logger.child({ module: '...' })
│   │
│   └── domain/
│       └── repositories/
│           └── IPropertiesRepository.ts
```

---

## TypeScript Support

Full TypeScript definitions included:

```typescript
import { 
  createLogger, 
  Logger, 
  LoggerConfig, 
  LogLevel,
  Timer,
  ILogger,              // Interface for dependency injection
  NormalizedEventLike,
  ContextFields,
  serializeError,       // Utility for manual error serialization
} from 'serverless-event-logger';
```

---

## Testing

Disable logging in tests with `silent: true`:

```typescript
// In your test setup or individual tests
import { createLogger } from 'serverless-event-logger';

const logger = createLogger({
  service: 'test',
  silent: true,  // No console output during tests
});
```

Or via environment variable:

```bash
LOG_SILENT=true npm test
```

---

## Best Practices

1. **One logger per Lambda** - Create at module level in `src/infrastructure/logging/logger.ts`
2. **Use `withContext` in handlers** - Captures requestId, userId, tenantId automatically
3. **Pass logger to use cases** - Use `ILogger` interface for testability
4. **Use `child` for repositories/services** - Adds module identification
5. **Use `logError` for exceptions** - Automatically serializes Error objects
6. **Use `startTimer` for I/O operations** - DynamoDB, external APIs, file operations
7. **Redact sensitive data** - Configure `redactPaths` for passwords, tokens, keys
8. **Set LOG_LEVEL per environment** - `debug` for dev, `info` for production

---

## Compatibility

- **Node.js:** >= 18.0.0
- **TypeScript:** >= 5.0
- **serverless-event-orchestrator:** ^1.2.0 (optional peer dependency)

---

## License

MIT © MLHolding
