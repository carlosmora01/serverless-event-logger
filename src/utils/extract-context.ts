import type { ContextFields, NormalizedEventLike } from '../types';

/**
 * Generates a unique request ID
 */
export function generateRequestId(): string {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substring(2, 11);
  return `req_${timestamp}_${random}`;
}

/**
 * Extracts logging context from a NormalizedEvent.
 * Compatible with serverless-event-orchestrator's NormalizedEvent structure.
 * 
 * @param event - The NormalizedEvent or similar event object
 * @returns Context fields for logging
 */
export function extractContext(event: NormalizedEventLike): ContextFields {
  const context: ContextFields = {};

  // Extract requestId
  context.requestId = event.context?.requestId || generateRequestId();

  // Extract userId from identity
  if (event.context?.identity?.userId) {
    context.userId = event.context.identity.userId;
  }

  // Extract tenant info (set by initTenantContext middleware in serverless-event-orchestrator)
  if (event.context?.tenantInfo?.tenantId) {
    context.tenantId = event.context.tenantInfo.tenantId;
  }
  if (event.context?.tenantInfo?.tenantType) {
    context.tenantType = event.context.tenantInfo.tenantType as string;
  }

  // Extract segment
  if (event.context?.segment) {
    context.segment = event.context.segment;
  }

  // Extract HTTP method
  if (event.payload?.httpMethod) {
    context.method = event.payload.httpMethod;
  }

  // Extract path
  if (event.payload?.path) {
    context.path = event.payload.path;
  }

  // Extract User-Agent (optional)
  const userAgent = 
    event.payload?.headers?.['user-agent'] || 
    event.payload?.headers?.['User-Agent'];
  if (userAgent) {
    context.userAgent = userAgent;
  }

  // Remove undefined values
  return Object.fromEntries(
    Object.entries(context).filter(([, value]) => value !== undefined)
  ) as ContextFields;
}
