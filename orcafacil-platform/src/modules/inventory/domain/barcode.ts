/**
 * Pure TypeScript Code 128 (Code Set B) encoder and internal barcode generator.
 *
 * Follows ISO/IEC 15417 for Code 128B (printable ASCII 0x20..0x7E) so that
 * generated internal barcodes and custom alphanumeric barcodes can be rendered
 * as crisp SVG bars and read reliably by standard USB/laser barcode scanners.
 */

// 107 Code 128 bar/space width patterns (indices 0..106).
// Indices 0..105 have 6 alternating bar/space widths (sum = 11 modules).
// Index 106 (Stop) has 7 widths (sum = 13 modules).
const CODE128_PATTERNS: readonly string[] = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
  '114131', '311141', '411131', '211412', '211214', '211232', '2331112',
]

const START_CODE_B = 104
const STOP_CODE = 106
const QUIET_ZONE_MODULES = 10

// Unambiguous uppercase alphanumeric alphabet (avoids 0/O and 1/I/L confusion).
const INTERNAL_BARCODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
const INTERNAL_BARCODE_PREFIX = 'INT-'
const INTERNAL_BARCODE_RANDOM_LENGTH = 8

export interface Code128Encoding {
  /** Original value encoded */
  value: string
  /** Sequence of bar segments (x offset in modules, width in modules) */
  bars: Array<{ x: number; width: number }>
  /** Total width in modules including quiet zones */
  totalModules: number
}

/**
 * Checks whether a string can be encoded in Code 128B (printable ASCII 32..126).
 */
export function isCode128Encodable(value: string): boolean {
  if (!value) return false
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i)
    if (code < 32 || code > 126) return false
  }
  return true
}

/**
 * Encodes a string into Code 128B bar geometry (with 10-module quiet zones).
 * Returns null if the string is empty or contains non-ASCII/control characters.
 */
export function encodeCode128B(rawValue: string): Code128Encoding | null {
  const value = rawValue.trim()
  if (!value || !isCode128Encodable(value)) return null

  const codes: number[] = [START_CODE_B]
  let checksum = START_CODE_B

  for (let i = 0; i < value.length; i++) {
    const symbolValue = value.charCodeAt(i) - 32
    codes.push(symbolValue)
    checksum += symbolValue * (i + 1)
  }

  codes.push(checksum % 103)
  codes.push(STOP_CODE)

  const bars: Array<{ x: number; width: number }> = []
  let cursor = QUIET_ZONE_MODULES

  for (const code of codes) {
    const pattern = CODE128_PATTERNS[code]
    if (!pattern) return null
    for (let j = 0; j < pattern.length; j++) {
      const width = Number(pattern[j])
      const isBar = j % 2 === 0
      if (isBar) {
        bars.push({ x: cursor, width })
      }
      cursor += width
    }
  }

  return {
    value,
    bars,
    totalModules: cursor + QUIET_ZONE_MODULES,
  }
}

/**
 * Generates an internal Code 128 barcode identifier (e.g. "INT-7K4M9P2X").
 * Uses an alphanumeric prefix so it is never confused with official GS1/GTIN/EAN-13 codes.
 */
export function generateInternalBarcode(): string {
  const bytes = new Uint8Array(INTERNAL_BARCODE_RANDOM_LENGTH)
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes)
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256)
    }
  }

  let suffix = ''
  for (let i = 0; i < INTERNAL_BARCODE_RANDOM_LENGTH; i++) {
    suffix += INTERNAL_BARCODE_ALPHABET[bytes[i] % INTERNAL_BARCODE_ALPHABET.length]
  }
  return `${INTERNAL_BARCODE_PREFIX}${suffix}`
}
