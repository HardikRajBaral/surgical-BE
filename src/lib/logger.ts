import fs from "node:fs";
import path from "node:path";

import winston from "winston";

import { env } from "../config/env.js";

const { combine, timestamp, printf, colorize, errors, json, splat } =
  winston.format;

const isProduction = env.NODE_ENV === "production";

const logDir = path.resolve(process.cwd(), env.LOG_DIR);
fs.mkdirSync(logDir, { recursive: true });

const devConsoleFormat = combine(
  colorize(),
  timestamp({ format: "HH:mm:ss" }),
  errors({ stack: true }),
  splat(),
  printf(({ level, message, timestamp: ts, stack, ...meta }) => {
    const extra = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : "";
    return `${ts} ${level} ${message}${extra}${stack ? `\n${stack}` : ""}`;
  }),
);

const structuredFormat = combine(
  timestamp(),
  errors({ stack: true }),
  splat(),
  json(),
);

const MAX_LOG_FILE_BYTES = 5 * 1024 * 1024;
const MAX_LOG_FILES = 5;

export const logger = winston.createLogger({
  level: env.LOG_LEVEL,
  format: structuredFormat,
  defaultMeta: { service: "surgical-be" },
  transports: [
    new winston.transports.Console({
      format: isProduction ? structuredFormat : devConsoleFormat,
    }),
    new winston.transports.File({
      filename: path.join(logDir, "combined.log"),
      format: structuredFormat,
      maxsize: MAX_LOG_FILE_BYTES,
      maxFiles: MAX_LOG_FILES,
    }),
    new winston.transports.File({
      filename: path.join(logDir, "error.log"),
      level: "error",
      format: structuredFormat,
      maxsize: MAX_LOG_FILE_BYTES,
      maxFiles: MAX_LOG_FILES,
    }),
  ],
  exitOnError: false,
});

/**
 * Logger for HTTP request/response lines. Kept separate so request logging can
 * be silenced or routed elsewhere without hiding application errors.
 */
export const httpLogger = logger.child({ context: "http" });
