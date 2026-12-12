import type { RequestHandler } from "express";

import {
  signAccessToken,
  signRefreshToken,
  verifyPassword,
  verifyRefreshToken,
} from "../lib/auth.js";
import { ApiError } from "../lib/api-error.js";
import { prisma } from "../lib/prisma.js";
import type {
  LoginInput,
  RefreshTokenInput,
} from "../lib/validation/auth.js";

interface TokenPair {
  accessToken: string;
  accessTokenExpiresAt: string;
  refreshToken: string;
  refreshTokenExpiresAt: string;
}

interface TokenUser {
  id: string;
  username: string;
}

function buildTokenPair(user: TokenUser): {
  pair: TokenPair;
  refreshTokenJti: string;
  refreshTokenExpiresAt: Date;
} {
  const access = signAccessToken(user);
  const refresh = signRefreshToken(user);

  return {
    pair: {
      accessToken: access.token,
      accessTokenExpiresAt: access.expiresAt,
      refreshToken: refresh.token,
      refreshTokenExpiresAt: refresh.expiresAt.toISOString(),
    },
    refreshTokenJti: refresh.jti,
    refreshTokenExpiresAt: refresh.expiresAt,
  };
}

/**
 * POST /api/v1/auth/login
 * Validates credentials against the seeded env user and returns an access /
 * refresh token pair.
 */
export const login: RequestHandler = async (req, res) => {
  const { username, password } = req.body as LoginInput;

  const user = await prisma.user.findUnique({ where: { username } });

  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    throw ApiError.unauthorized("Invalid username or password");
  }

  const { pair, refreshTokenJti, refreshTokenExpiresAt } = buildTokenPair({
    id: user.id,
    username: user.username,
  });

  await prisma.refreshToken.create({
    data: {
      id: refreshTokenJti,
      userId: user.id,
      expiresAt: refreshTokenExpiresAt,
    },
  });

  res.json({
    ...pair,
    user: { id: user.id, username: user.username },
  });
};

/**
 * POST /api/v1/auth/refresh
 * Rotates a valid refresh token: revokes the old one and returns a new pair.
 * Reusing an already-revoked token revokes every active token for that user.
 */
export const refresh: RequestHandler = async (req, res) => {
  const { refreshToken } = req.body as RefreshTokenInput;
  const payload = verifyRefreshToken(refreshToken);

  if (!payload) {
    throw ApiError.unauthorized("Invalid or expired refresh token");
  }

  const stored = await prisma.refreshToken.findUnique({
    where: { id: payload.jti },
    include: { user: true },
  });

  if (!stored || stored.userId !== payload.sub) {
    throw ApiError.unauthorized("Invalid refresh token");
  }

  if (stored.revokedAt) {
    // Possible token theft/replay: invalidate the whole session family.
    await prisma.refreshToken.updateMany({
      where: { userId: stored.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    throw ApiError.unauthorized("Refresh token has been revoked");
  }

  if (stored.expiresAt.getTime() <= Date.now()) {
    throw ApiError.unauthorized("Refresh token expired");
  }

  const { pair, refreshTokenJti, refreshTokenExpiresAt } = buildTokenPair({
    id: stored.user.id,
    username: stored.user.username,
  });

  await prisma.$transaction([
    prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    }),
    prisma.refreshToken.create({
      data: {
        id: refreshTokenJti,
        userId: stored.userId,
        expiresAt: refreshTokenExpiresAt,
      },
    }),
  ]);

  res.json(pair);
};

/**
 * POST /api/v1/auth/logout
 * Revokes the supplied refresh token. Idempotent.
 */
export const logout: RequestHandler = async (req, res) => {
  const { refreshToken } = req.body as RefreshTokenInput;
  const payload = verifyRefreshToken(refreshToken);

  if (payload) {
    await prisma.refreshToken.updateMany({
      where: {
        id: payload.jti,
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });
  }

  res.status(204).end();
};

/**
 * POST /api/v1/auth/logout-all
 * Revokes every active refresh token for the authenticated user.
 */
export const logoutAll: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw ApiError.unauthorized();
  }

  await prisma.refreshToken.updateMany({
    where: { userId: req.user.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });

  res.status(204).end();
};

/**
 * GET /api/v1/auth/me
 * Returns the authenticated user attached by `requireAuth`.
 */
export const getCurrentUser: RequestHandler = (req, res) => {
  if (!req.user) {
    throw ApiError.unauthorized();
  }

  res.json(req.user);
};
