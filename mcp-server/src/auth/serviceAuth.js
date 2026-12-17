import crypto from 'node:crypto';
import { jwtVerify } from 'jose';

export class AuthError extends Error {
  constructor(message, statusCode = 401) {
    super(message);
    this.name = 'AuthError';
    this.statusCode = statusCode;
  }
}

export function verifyServiceToken(providedToken, expectedToken) {
  if (!expectedToken || !providedToken) {
    throw new AuthError('Missing MCP service authentication token.', 401);
  }
  const a = Buffer.from(String(providedToken), 'utf8');
  const b = Buffer.from(String(expectedToken), 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new AuthError('Invalid MCP service authentication token.', 401);
  }
}

export async function verifyUserJwt(authorizationHeader, jwtSecret) {
  if (!authorizationHeader) {
    return null; // Public product tools may run without end-user JWT
  }
  const parts = String(authorizationHeader).trim().split(/\s+/);
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer') {
    throw new AuthError('Invalid Authorization header format. Expected Bearer <token>.', 401);
  }
  if (!jwtSecret || Buffer.byteLength(jwtSecret, 'utf8') < 32) {
    throw new AuthError('MCP JWT verification secret is not properly configured.', 500);
  }

  try {
    const key = new TextEncoder().encode(jwtSecret);
    const { payload } = await jwtVerify(parts[1], key, { algorithms: ['HS256'] });
    const userId = payload.userId;
    const email = payload.sub || payload.email;
    const role = String(payload.role || 'USER').toUpperCase();
    const sellerId = payload.sellerId !== undefined && payload.sellerId !== null ? Number(payload.sellerId) : null;
    if (!userId || !email) {
      throw new AuthError('JWT missing userId or subject claims.', 401);
    }
    return {
      userId: Number(userId),
      email: String(email),
      role,
      sellerId,
      fullName: payload.fullName ? String(payload.fullName) : null,
    };
  } catch (err) {
    if (err instanceof AuthError) throw err;
    throw new AuthError('Invalid or expired user JWT token.', 401);
  }
}

export function requireCustomerContext(authContext, requestedUserId) {
  if (!authContext || !authContext.userId) {
    throw new AuthError('Authenticated user context is required for this tool.', 401);
  }
  if (requestedUserId !== undefined && requestedUserId !== null && Number(requestedUserId) !== Number(authContext.userId)) {
    throw new AuthError('Forbidden: You cannot access another customer account.', 403);
  }
  return Number(authContext.userId);
}

export function requireSellerContext(authContext, requestedSellerId) {
  if (!authContext || !authContext.userId) {
    throw new AuthError('Authenticated seller context is required for this tool.', 401);
  }
  if (authContext.role !== 'SELLER' && !(authContext.role === 'ADMIN' && authContext.sellerId)) {
    throw new AuthError('Forbidden: Seller role is required for this operation.', 403);
  }
  if (!authContext.sellerId) {
    throw new AuthError('Forbidden: Account does not have an active seller profile.', 403);
  }
  if (requestedSellerId !== undefined && requestedSellerId !== null && Number(requestedSellerId) !== Number(authContext.sellerId)) {
    throw new AuthError('Forbidden: Seller ownership check failed for requested sellerId.', 403);
  }
  return Number(authContext.sellerId);
}

export function requireAdminContext(authContext) {
  if (!authContext || !authContext.userId) {
    throw new AuthError('Authenticated administrator context is required.', 401);
  }
  if (authContext.role !== 'ADMIN') {
    throw new AuthError('Forbidden: Administrator role required.', 403);
  }
  return authContext;
}
