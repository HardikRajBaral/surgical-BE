declare global {
  namespace Express {
    interface Request {
      /** Correlation id, also returned in the `x-request-id` response header. */
      id: string;
    }
  }
}

export {};
