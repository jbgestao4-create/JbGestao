import { describe, expect, it } from 'vitest'
import {
  computeNfeCheckDigit,
  extractNfeAccessKeyDigits,
  normalizeNfeAccessKey,
  validateNfeAccessKey,
} from './nfe-access-key'

function buildValidNfeKey(base43: string): string {
  const dv = computeNfeCheckDigit(base43)
  return `${base43}${String(dv)}`
}

describe('nfe-access-key domain', () => {
  // 2 (UF) + 4 (AAMM) + 14 (CNPJ) + 2 (mod 55) + 3 (serie) + 9 (nNF) + 1 (tpEmis) + 8 (cNF) = 43
  const sampleBase43 = '3526121234567800019555001000001234100001234'
  const validKey = buildValidNfeKey(sampleBase43)

  it('validates a valid 44-digit NF-e access key and extracts metadata', () => {
    const result = validateNfeAccessKey(validKey)
    expect(result.valid).toBe(true)
    expect(result.normalizedKey).toBe(validKey)
    expect(result.ufCode).toBe('35')
    expect(result.yearMonth).toBe('2612')
    expect(result.cnpj).toBe('12345678000195')
    expect(result.model).toBe('55')
    expect(result.series).toBe('1')
    expect(result.invoiceNumber).toBe('1234')
  })

  it('accepts formatted access keys with spaces or dots', () => {
    const formatted = `${validKey.slice(0, 4)} ${validKey.slice(4, 22)}-${validKey.slice(22)}`
    const result = validateNfeAccessKey(formatted)
    expect(result.valid).toBe(true)
    expect(result.normalizedKey).toBe(validKey)
  })

  it('rejects keys with fewer than 44 digits', () => {
    const result = validateNfeAccessKey(validKey.slice(0, 43))
    expect(result.valid).toBe(false)
    expect(result.error).toContain('Chave de acesso inválida')
  })

  it('rejects keys with non-numeric characters', () => {
    const invalid = `${validKey.slice(0, 10)}A${validKey.slice(11)}`
    const result = validateNfeAccessKey(invalid)
    expect(result.valid).toBe(false)
    expect(result.error).toContain('Chave de acesso inválida')
  })

  it('rejects keys with invalid Module 11 check digit', () => {
    const lastDigit = Number(validKey[43])
    const wrongDigit = (lastDigit + 1) % 10
    const tampered = `${validKey.slice(0, 43)}${String(wrongDigit)}`
    const result = validateNfeAccessKey(tampered)
    expect(result.valid).toBe(false)
    expect(result.error).toContain('Chave de acesso inválida')
  })

  it('normalizes non-digit characters', () => {
    expect(normalizeNfeAccessKey('3526 1212-3456')).toBe('352612123456')
  })

  it('extracts all 44 digits from spaced DANFE access keys', () => {
    const spaced = '5226 1201 0087 1300 4909 5501 2002 6306 6717 8377 8545'
    expect(extractNfeAccessKeyDigits(spaced)).toBe(
      '52261201008713004909550120026306671783778545',
    )
  })

  it('extracts 44-digit access key embedded in a QR/URL string', () => {
    const url = `https://nfce.sefaz.go.gov.br/nfe?p=${validKey}|2|1|1|ABC123`
    expect(extractNfeAccessKeyDigits(url)).toBe(validKey)
  })
})
