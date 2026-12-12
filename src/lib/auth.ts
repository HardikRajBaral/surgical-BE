import { randomUUID } from "node:crypto";

import bcrypt from "bcryptjs";
import jwt, { type JwtPayload } from "jsonwebtoken";

import { env } from "../config/env.js";

const BCRYPT_ROUNDS = 12;
const TOKEN_ISSUER = "surgical-be";
const TOKEN_ALGORITHM = "HS256";

export interface AccessTokenPayload extends JwtPayload {
  sub: string;
  username: string;
  type: "access";
  iat: number;
  exp: number;
}

export interface RefreshTokenPayload extends JwtPayload {
  sub: string;
  username: string;
  type: "refresh";
  jti: string;
  iat: number;
  exp: number;
}

export interface SignedRefreshToken {
  token: string;
  /** JWT id, also used as the primary key of the stored session. */
  jti: string;
  expiresAt: Date;
}

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

export function verifyPassword(
  password: string,
  storedHash: string,
): Promise<boolean> {
  return bcrypt.compare(password, storedHash);
}

function verifyToken<T extends JwtPayload>(token: string): T | null {
  try {
    const payload = jwt.verify(token, env.AUTH_SECRET, {
      issuer: TOKEN_ISSUER,
      algorithms: [TOKEN_ALGORITHM],
    });

    if (typeof payload === "string") return null;
    return payload as T;
  } catch {
    return null;
  }
}

/**
 * Creates a short-lived signed access token with the `access` type claim.
 */
export function signAccessToken(user: { id: string; username: string }): {
  token: string;
  expiresAt: string;
} {
  const token = jwt.sign(
    { username: user.username, type: "access" },
    env.AUTH_SECRET,
    {
      subject: user.id,
      issuer: TOKEN_ISSUER,
      algorithm: TOKEN_ALGORITHM,
      expiresIn: env.AUTH_ACCESS_TOKEN_TTL_MINUTES * 60,
    },
  );

  const payload = jwt.decode(token) as AccessTokenPayload;
  return {
    token,
    expiresAt: new Date(payload.exp * 1000).toISOString(),
  };
}

/**
 * Creates a long-lived signed refresh token. Its `jti` is persisted so the
 * session can be revoked/rotated server-side.
 */
export function signRefreshToken(user: {
  id: string;
  username: string;
}): SignedRefreshToken {
  const jti = randomUUID();

  const token = jwt.sign(
    { username: user.username, type: "refresh" },
    env.AUTH_SECRET,
    {
      subject: user.id,
      jwtid: jti,
      issuer: TOKEN_ISSUER,
      algorithm: TOKEN_ALGORITHM,
      expiresIn: env.AUTH_REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60,
    },
  );

  const payload = jwt.decode(token) as RefreshTokenPayload;
  return {
    token,
    jti,
    expiresAt: new Date(payload.exp * 1000),
  };
}

export function verifyAccessToken(token: string): AccessTokenPayload | null {
  const payload = verifyToken<AccessTokenPayload>(token);

  if (
    !payload ||
    payload.type !== "access" ||
    typeof payload.sub !== "string" ||
    typeof payload.username !== "string" ||
    typeof payload.exp !== "number"
  ) {
    return null;
  }

  return payload;
}

export function verifyRefreshToken(token: string): RefreshTokenPayload | null {
  const payload = verifyToken<RefreshTokenPayload>(token);

  if (
    !payload ||
    payload.type !== "refresh" ||
    typeof payload.sub !== "string" ||
    typeof payload.username !== "string" ||
    typeof payload.jti !== "string" ||
    typeof payload.exp !== "number"
  ) {
    return null;
  }

  return payload;
}
