import winston from 'winston';
import path from 'path';
import { LogEntry } from '../types/index.js';

const logDir = 'logs';

// Create logger instance
const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    winston.format.errors({ stack: true }),
    winston.format.splat(),
    winston.format.json()
  ),
  defaultMeta: { service: 'figma-to-code-workflow' },
  transports: [
    // Write all logs to console
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.printf(({ level, message, timestamp, context }) => {
          const contextStr = context ? ` ${JSON.stringify(context)}` : '';
          return `${timestamp} [${level}]: ${message}${contextStr}`;
        })
      ),
    }),
    // Write all logs with level 'info' and below to combined.log
    new winston.transports.File({
      filename: path.join(logDir, 'combined.log'),
      format: winston.format.json(),
    }),
    // Write all logs with level 'error' to error.log
    new winston.transports.File({
      filename: path.join(logDir, 'error.log'),
      level: 'error',
      format: winston.format.json(),
    }),
  ],
});

// Custom logging functions with structured output
export const log = {
  info: (message: string, context?: Record<string, unknown>): void => {
    logger.info(message, { context });
  },

  warn: (message: string, context?: Record<string, unknown>): void => {
    logger.warn(message, { context });
  },

  error: (message: string, error?: Error | unknown, context?: Record<string, unknown>): void => {
    const errorContext = {
      ...context,
      error: error instanceof Error ? { message: error.message, stack: error.stack } : error,
    };
    logger.error(message, { context: errorContext });
  },

  debug: (message: string, context?: Record<string, unknown>): void => {
    logger.debug(message, { context });
  },

  workflow: (step: string, status: 'started' | 'completed' | 'failed', context?: Record<string, unknown>): void => {
    const level = status === 'failed' ? 'error' : 'info';
    logger.log(level, `[WORKFLOW] ${step} - ${status}`, { context: { step, status, ...context } });
  },

  metric: (metric: string, value: number | string, unit?: string): void => {
    logger.info(`[METRIC] ${metric}: ${value}${unit ? ` ${unit}` : ''}`, {
      context: { metric, value, unit },
    });
  },
};

export default log;
