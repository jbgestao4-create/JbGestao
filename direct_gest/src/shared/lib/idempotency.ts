/**
 * Utilitário de geração e rastreamento de Chaves de Idempotência no cliente.
 *
 * Mantém a mesma chave para uma intenção de operação enquanto ela estiver
 * em andamento ou após falha transitória de rede (permitindo reenvio seguro),
 * e gera uma nova chave somente após conclusão bem-sucedida ou reinício explícito.
 */

const activeOperationKeys = new Map<string, string>()
const inFlightOperations = new Set<string>()

export function generateIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `idem_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`
}

/**
 * Obtém ou cria uma chave de idempotência estável para um contexto de operação
 * (ex: `sale:cart`, `bill:pay:<billId>`, `payment:entry:<entryId>`).
 */
export function getOrCreateOperationKey(contextKey: string): string {
  let key = activeOperationKeys.get(contextKey)
  if (!key) {
    key = generateIdempotencyKey()
    activeOperationKeys.set(contextKey, key)
  }
  return key
}

/**
 * Libera a chave após a conclusão confirmada da operação para que uma nova
 * operação legítima receba uma chave nova.
 */
export function clearOperationKey(contextKey: string): void {
  activeOperationKeys.delete(contextKey)
}

/**
 * Executa uma operação assíncrona garantindo:
 * 1. Bloqueio de execução concorrente na mesma aba (single-flight).
 * 2. Reutilização da mesma idempotencyKey em caso de erro de rede/reenvio.
 * 3. Limpeza da chave apenas quando a operação conclui com sucesso ou erro de negócio definitivo.
 */
export async function runIdempotentOperation<T extends { success: boolean }>(
  contextKey: string,
  fn: (idempotencyKey: string) => Promise<T>,
  options?: {
    explicitKey?: string
    preserveKeyOnError?: boolean
  },
): Promise<T> {
  if (inFlightOperations.has(contextKey)) {
    return {
      success: false,
      error: 'Esta operação já está sendo processada.',
    } as unknown as T
  }

  const key = options?.explicitKey?.trim() || getOrCreateOperationKey(contextKey)
  inFlightOperations.add(contextKey)

  try {
    const result = await fn(key)
    if (result.success || !options?.preserveKeyOnError) {
      clearOperationKey(contextKey)
    }
    return result
  } catch (err) {
    if (!options?.preserveKeyOnError) {
      clearOperationKey(contextKey)
    }
    throw err
  } finally {
    inFlightOperations.delete(contextKey)
  }
}
