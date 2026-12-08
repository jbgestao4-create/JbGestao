/**
 * Utilitário de logging seguro para a aplicação.
 *
 * Centraliza o controle de logs para:
 * - Evitar exposição de dados sensíveis em produção
 * - Permitir futura integração com serviços externos (ex: Sentry)
 * - Manter consistência de formato
 *
 * IMPORTANTE: Nunca registre senhas, tokens, chaves ou dados pessoais.
 */

type LogLevel = 'debug' | 'info' | 'warn' | 'error'

interface LogEntry {
  level: LogLevel
  message: string
  context?: Record<string, unknown>
  timestamp: string
}

const SENSITIVE_KEY_PATTERN =
  /(token|authorization|password|senha|secret|apikey|api_key|cookie|session|cpf|cnpj|document|email|phone|telefone|ip)/i

const JWT_PATTERN = /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g
const BEARER_PATTERN = /\bBearer\s+[A-Za-z0-9._-]+/gi

function sanitizeString(value: string): string {
  return value
    .replace(BEARER_PATTERN, 'Bearer [REDACTED]')
    .replace(JWT_PATTERN, '[REDACTED_JWT]')
}

function sanitizeValue(value: unknown, depth = 0): unknown {
  if (depth > 4) return '[TRUNCATED]'
  if (value === null || value === undefined) return value
  if (typeof value === 'string') return sanitizeString(value)
  if (typeof value === 'number' || typeof value === 'boolean') return value
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => sanitizeValue(item, depth + 1))
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) {
        out[k] = '[REDACTED]'
      } else {
        out[k] = sanitizeValue(v, depth + 1)
      }
    }
    return out
  }
  return String(value)
}

function createEntry(
  level: LogLevel,
  message: string,
  context?: Record<string, unknown>,
): LogEntry {
  return {
    level,
    message: sanitizeString(message),
    context: context ? (sanitizeValue(context) as Record<string, unknown>) : undefined,
    timestamp: new Date().toISOString(),
  }
}

function shouldLog(level: LogLevel): boolean {
  // Em produção, suprime logs de debug
  if (import.meta.env.PROD && level === 'debug') return false
  return true
}

function output(entry: LogEntry): void {
  if (!shouldLog(entry.level)) return

  const prefix = `[${entry.timestamp}] [${entry.level.toUpperCase()}]`

  switch (entry.level) {
    case 'debug':
      console.debug(prefix, entry.message, entry.context ?? '')
      break
    case 'info':
      console.info(prefix, entry.message, entry.context ?? '')
      break
    case 'warn':
      console.warn(prefix, entry.message, entry.context ?? '')
      break
    case 'error':
      console.error(prefix, entry.message, entry.context ?? '')
      break
  }
}

export const logger = {
  debug: (message: string, context?: Record<string, unknown>) =>
    output(createEntry('debug', message, context)),

  info: (message: string, context?: Record<string, unknown>) =>
    output(createEntry('info', message, context)),

  warn: (message: string, context?: Record<string, unknown>) =>
    output(createEntry('warn', message, context)),

  /**
   * Registra um erro. Remove detalhes de stack trace em produção
   * para evitar exposição de informações internas.
   */
  error: (message: string, error?: unknown, context?: Record<string, unknown>) => {
    const errorContext: Record<string, unknown> = { ...context }

    if (error instanceof Error) {
      errorContext['errorMessage'] = error.message
      // Stack trace apenas em desenvolvimento
      if (import.meta.env.DEV) {
        errorContext['stack'] = error.stack
      }
    }

    output(createEntry('error', message, errorContext))
  },
}
