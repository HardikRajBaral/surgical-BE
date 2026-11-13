import winston from "winston";

import { env } from "../config/env.js";

const { combine, timestamp, printf, colorize, errors, json, splat } =
  winston.format;

const isProduction = env.NODE_ENV === "production";

const devFormat = combine(
  colorize(),
  timestamp({ format: "HH:mm:ss" }),
  errors({ stack: true }),
  splat(),
  printf(({ level, message, timestamp: ts, stack, ...meta }) => {
    const extra = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : "";
    return `${ts} ${level} ${message}${extra}${stack ? `\n${stack}` : ""}`;
  }),
);

const prodFormat = combine(
  timestamp(),
  errors({ stack: true }),
  splat(),
  json(),
);

export const logger = winston.createLogger({
  level: env.LOG_LEVEL,
  format: isProduction ? prodFormat : devFormat,
  defaultMeta: { service: "surgical-be" },
  transports: [new winston.transports.Console()],
  exitOnError: false,
});

/**
 * Logger for HTTP request/response lines. Kept separate so request logging can
 * be silenced or routed elsewhere without hiding application errors.
 */
export const httpLogger = logger.child({ context: "http" });
