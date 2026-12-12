export interface AuthenticatedUser {
  id: string;
  username: string;
}

declare global {
  namespace Express {
    interface Request {
      /** Correlation id, also returned in the `x-request-id` response header. */
      id: string;
      /** Authenticated user set by `requireAuth`. */
      user?: AuthenticatedUser;
    }
  }
}

export {};
