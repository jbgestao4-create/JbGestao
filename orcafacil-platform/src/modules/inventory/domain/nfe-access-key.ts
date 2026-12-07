/**
 * NF-e / NFC-e 44-digit access key validation and metadata extraction.
 *
 * Implements the official SEFAZ Module 11 check-digit algorithm.
 */

export interface NfeAccessKeyValidationResult {
  valid: boolean
  normalizedKey: string
  error?: string
  ufCode?: string
  yearMonth?: string
  cnpj?: string
  model?: string
  series?: string
  invoiceNumber?: string
}

const INVALID_ACCESS_KEY_MESSAGE =
  'Chave de acesso inválida. Verifique o código de barras da nota fiscal e tente novamente.'

/**
 * Removes all non-digit characters from an input string.
 */
export function normalizeNfeAccessKey(raw: string): string {
  return raw.replace(/\D/g, '')
}

/**
 * Extracts up to 44 NF-e access key digits from pasted or scanned text
 * (handling formatted keys with spaces/hyphens/dots as well as URLs).
 */
export function extractNfeAccessKeyDigits(raw: string): string {
  const digits = normalizeNfeAccessKey(raw)
  if (digits.length <= 44) return digits

  const explicitMatch = raw.match(/(?<!\d)\d{44}(?!\d)/)
  if (explicitMatch) {
    return explicitMatch[0]
  }

  return digits.slice(0, 44)
}

/**
 * Computes the SEFAZ Module 11 check digit for the first 43 digits of an NF-e access key.
 */
export function computeNfeCheckDigit(key43: string): number {
  let weight = 2
  let sum = 0

  for (let i = key43.length - 1; i >= 0; i--) {
    sum += Number(key43[i]) * weight
    weight = weight === 9 ? 2 : weight + 1
  }

  const remainder = sum % 11
  return remainder < 2 ? 0 : 11 - remainder
}

/**
 * Validates a 44-digit NF-e access key (length, numeric format, model, and Module 11 check digit).
 */
export function validateNfeAccessKey(raw: string): NfeAccessKeyValidationResult {
  const trimmed = raw.trim()
  if (!trimmed) {
    return {
      valid: false,
      normalizedKey: '',
      error: INVALID_ACCESS_KEY_MESSAGE,
    }
  }

  // Reject if non-digits other than spaces/hyphens/dots formatting are present
  if (/[^\d\s.-]/.test(trimmed)) {
    return {
      valid: false,
      normalizedKey: normalizeNfeAccessKey(trimmed),
      error: INVALID_ACCESS_KEY_MESSAGE,
    }
  }

  const normalizedKey = normalizeNfeAccessKey(trimmed)
  if (normalizedKey.length !== 44) {
    return {
      valid: false,
      normalizedKey,
      error: INVALID_ACCESS_KEY_MESSAGE,
    }
  }

  // Reject trivial repeated digits like 0000...0000
  if (/^(\d)\1{43}$/.test(normalizedKey)) {
    return {
      valid: false,
      normalizedKey,
      error: INVALID_ACCESS_KEY_MESSAGE,
    }
  }

  const model = normalizedKey.slice(20, 22)
  if (model !== '55' && model !== '65') {
    return {
      valid: false,
      normalizedKey,
      error: INVALID_ACCESS_KEY_MESSAGE,
    }
  }

  const expectedCheckDigit = computeNfeCheckDigit(normalizedKey.slice(0, 43))
  const actualCheckDigit = Number(normalizedKey[43])
  if (expectedCheckDigit !== actualCheckDigit) {
    return {
      valid: false,
      normalizedKey,
      error: INVALID_ACCESS_KEY_MESSAGE,
    }
  }

  return {
    valid: true,
    normalizedKey,
    ufCode: normalizedKey.slice(0, 2),
    yearMonth: normalizedKey.slice(2, 6),
    cnpj: normalizedKey.slice(6, 20),
    model,
    series: String(Number(normalizedKey.slice(22, 25))),
    invoiceNumber: String(Number(normalizedKey.slice(25, 34))),
  }
}
