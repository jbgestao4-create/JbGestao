import { describe, expect, it } from 'vitest'
import { encodeCode128B, generateInternalBarcode, isCode128Encodable } from './barcode'

describe('barcode domain (Code 128B)', () => {
  it('validates Code 128B encodable ASCII strings', () => {
    expect(isCode128Encodable('INT-7K4M9P2X')).toBe(true)
    expect(isCode128Encodable('ABC-12345')).toBe(true)
    expect(isCode128Encodable('7891234567895')).toBe(true)
    expect(isCode128Encodable('')).toBe(false)
    expect(isCode128Encodable('PRODUTO-ÇÃ')).toBe(false)
    expect(isCode128Encodable('ABC\n123')).toBe(false)
  })

  it('encodes Code 128B with exact module count and quiet zones', () => {
    const encoded = encodeCode128B('INT-1234')
    expect(encoded).not.toBeNull()
    if (!encoded) return

    // 10 quiet + 11 start + (8 * 11 data) + 11 checksum + 13 stop + 10 quiet = 143
    expect(encoded.totalModules).toBe(10 + 11 + 8 * 11 + 11 + 13 + 10)
    // First bar starts after 10-module quiet zone
    expect(encoded.bars[0].x).toBe(10)
    // Last bar ends 10 modules before totalModules
    const lastBar = encoded.bars[encoded.bars.length - 1]
    expect(lastBar.x + lastBar.width).toBe(encoded.totalModules - 10)
  })

  it('returns null when encoding invalid characters or empty string', () => {
    expect(encodeCode128B('')).toBeNull()
    expect(encodeCode128B('   ')).toBeNull()
    expect(encodeCode128B('CÓDIGO-123')).toBeNull()
  })

  it('generates internal alphanumeric barcodes that are not GTIN/EAN-13', () => {
    const generated = new Set<string>()
    for (let i = 0; i < 20; i++) {
      const code = generateInternalBarcode()
      expect(code).toMatch(/^INT-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$/)
      expect(/^\d+$/.test(code)).toBe(false)
      expect(isCode128Encodable(code)).toBe(true)
      generated.add(code)
    }
    expect(generated.size).toBe(20)
  })
})
