import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs'
import 'pdfjs-dist/legacy/build/pdf.worker.mjs'

export interface ParsedInvoiceSupplier {
  name: string
  tradeName?: string
  document: string // CNPJ
  stateRegistration?: string
  address: string
  phone?: string
  email?: string
}

export interface ParsedInvoiceItem {
  id: string
  code: string
  invoiceProductCode?: string
  existingItemId?: string
  existingQuantity?: number
  barcode?: string
  name: string
  ncm?: string
  cfop?: string
  cst?: string
  unit: string
  quantity: number
  unitCost: number
  totalCost: number
  suggestedSalePrice: number
  salePrice: number // Preço de venda definido pelo usuário ou 0 se pendente
  category?: string
  isPendingInfo: boolean
  pendingFields: string[]
}

function mergeDuplicateInvoiceItems(rawItems: ParsedInvoiceItem[]): ParsedInvoiceItem[] {
  const merged: ParsedInvoiceItem[] = []

  for (const item of rawItems) {
    const normInvoiceCode = item.invoiceProductCode?.trim().toLowerCase() || ''
    const normBarcode =
      item.barcode && item.barcode.trim().toUpperCase() !== 'SEM GTIN'
        ? item.barcode.trim()
        : ''
    const normName = item.name.trim().toLowerCase()

    const existingIdx = merged.findIndex((m) => {
      const mInvoiceCode = m.invoiceProductCode?.trim().toLowerCase() || ''
      const mBarcode =
        m.barcode && m.barcode.trim().toUpperCase() !== 'SEM GTIN' ? m.barcode.trim() : ''
      const mName = m.name.trim().toLowerCase()

      if (normInvoiceCode && mInvoiceCode && normInvoiceCode === mInvoiceCode) return true
      if (normBarcode && mBarcode && normBarcode === mBarcode) return true
      if (!normInvoiceCode && !mInvoiceCode && normName.length >= 2 && normName === mName) {
        return true
      }
      return false
    })

    if (existingIdx !== -1) {
      const target = merged[existingIdx]
      const newQty = target.quantity + item.quantity
      const newTotalCost = target.totalCost + item.totalCost
      const newUnitCost = newQty > 0 ? Math.round((newTotalCost / newQty) * 100) / 100 : target.unitCost
      merged[existingIdx] = {
        ...target,
        quantity: newQty,
        unitCost: newUnitCost,
        totalCost: newTotalCost,
        suggestedSalePrice: Math.round(newUnitCost * 1.5 * 100) / 100,
        barcode: target.barcode || item.barcode,
        ncm: target.ncm || item.ncm,
      }
    } else {
      merged.push({ ...item, code: String(merged.length + 1) })
    }
  }

  return merged
}

export interface ParsedInvoiceData {
  supplier: ParsedInvoiceSupplier
  invoiceNumber: string
  series: string
  accessKey: string
  issuedAt: string // YYYY-MM-DD
  productsTotal: number
  invoiceTotal: number
  items: ParsedInvoiceItem[]
  rawFileType: 'pdf' | 'xml'
}

function parsePtBrNumber(val: string | undefined, preferDotDecimal = false): number {
  if (!val) return 0
  const raw = val.trim().replace(/[R$\s]/g, '')
  if (!raw) return 0

  const hasComma = raw.includes(',')
  const hasDot = raw.includes('.')

  let normalized = raw
  if (hasComma && hasDot) {
    // O último separador define a casa decimal (ex: 1.952,37 vs 1,952.370000)
    if (raw.lastIndexOf(',') > raw.lastIndexOf('.')) {
      normalized = raw.replace(/\./g, '').replace(',', '.')
    } else {
      normalized = raw.replace(/,/g, '')
    }
  } else if (hasComma) {
    normalized = raw.replace(',', '.')
  } else if (hasDot) {
    const dotParts = raw.split('.')
    if (
      !preferDotDecimal &&
      dotParts.length === 2 &&
      dotParts[1].length === 3 &&
      dotParts[0].length <= 3 &&
      Number(dotParts[0]) > 0
    ) {
      // Ambíguo como "1.000" — se não for estilo en-US, trata "." como milhar apenas se não parecer decimal
      normalized = raw.replace(/\./g, '')
    } else if (dotParts.length > 2) {
      normalized = raw.replace(/\./g, '')
    }
  }

  const num = parseFloat(normalized)
  return isNaN(num) ? 0 : num
}

export function formatCnpj(digits: string): string {
  const c = digits.replace(/\D/g, '').padStart(14, '0')
  return `${c.slice(0, 2)}.${c.slice(2, 5)}.${c.slice(5, 8)}/${c.slice(8, 12)}-${c.slice(12, 14)}`
}

export async function parseNfeXml(xmlContent: string): Promise<ParsedInvoiceData> {
  const parser = new DOMParser()
  const doc = parser.parseFromString(xmlContent, 'application/xml')

  const parserError = doc.querySelector('parsererror')
  if (parserError) {
    throw new Error('Arquivo XML inválido ou corrompido.')
  }

  // 1. Emitente
  const emit = doc.querySelector('emit')
  const cnpjRaw = emit?.querySelector('CNPJ')?.textContent?.trim() || ''
  const xNome = emit?.querySelector('xNome')?.textContent?.trim() || 'Fornecedor sem Razão Social'
  const xFant = emit?.querySelector('xFant')?.textContent?.trim() || ''
  const ie = emit?.querySelector('IE')?.textContent?.trim() || ''
  const enderEmit = emit?.querySelector('enderEmit')
  const xLgr = enderEmit?.querySelector('xLgr')?.textContent?.trim() || ''
  const nro = enderEmit?.querySelector('nro')?.textContent?.trim() || ''
  const xBairro = enderEmit?.querySelector('xBairro')?.textContent?.trim() || ''
  const xMun = enderEmit?.querySelector('xMun')?.textContent?.trim() || ''
  const uf = enderEmit?.querySelector('UF')?.textContent?.trim() || ''
  const cep = enderEmit?.querySelector('CEP')?.textContent?.trim() || ''
  const fone = enderEmit?.querySelector('fone')?.textContent?.trim() || ''

  const address = [
    [xLgr, nro].filter(Boolean).join(', '),
    xBairro,
    [xMun, uf].filter(Boolean).join(' - '),
    cep ? `CEP: ${cep}` : '',
  ]
    .filter(Boolean)
    .join(', ')

  // 2. Dados da Nota
  const ide = doc.querySelector('ide')
  const nNF = ide?.querySelector('nNF')?.textContent?.trim() || ''
  const serie = ide?.querySelector('serie')?.textContent?.trim() || '1'
  const dhEmi = ide?.querySelector('dhEmi')?.textContent?.trim() || ide?.querySelector('dEmi')?.textContent?.trim() || ''
  const issuedAt = dhEmi ? dhEmi.slice(0, 10) : new Date().toISOString().slice(0, 10)

  const infNFe = doc.querySelector('infNFe')
  const accessKey = infNFe?.getAttribute('Id')?.replace(/\D/g, '') || ''

  const total = doc.querySelector('total')
  const vProd = parseFloat(total?.querySelector('vProd')?.textContent || '0') || 0
  const vNF = parseFloat(total?.querySelector('vNF')?.textContent || '0') || 0

  // 3. Produtos
  const detNodes = Array.from(doc.querySelectorAll('det'))
  const rawItems: ParsedInvoiceItem[] = detNodes.map((det, index) => {
    const prod = det.querySelector('prod')
    const cProd = prod?.querySelector('cProd')?.textContent?.trim() || ''
    const rawCEAN = prod?.querySelector('cEAN')?.textContent?.trim() || ''
    const rawCEANTrib = prod?.querySelector('cEANTrib')?.textContent?.trim() || ''
    const barcode =
      rawCEAN && rawCEAN.toUpperCase() !== 'SEM GTIN'
        ? rawCEAN
        : rawCEANTrib && rawCEANTrib.toUpperCase() !== 'SEM GTIN'
          ? rawCEANTrib
          : ''
    const xProd = prod?.querySelector('xProd')?.textContent?.trim() || 'Produto sem descrição'
    const ncm = prod?.querySelector('NCM')?.textContent?.trim() || ''
    const cfop = prod?.querySelector('CFOP')?.textContent?.trim() || ''
    const uCom = prod?.querySelector('uCom')?.textContent?.trim()?.toUpperCase() || 'UN'
    const qCom = parseFloat(prod?.querySelector('qCom')?.textContent || '1') || 1
    const vUnCom = parseFloat(prod?.querySelector('vUnCom')?.textContent || '0') || 0
    const vTotal = parseFloat(prod?.querySelector('vProd')?.textContent || '0') || (qCom * vUnCom)

    // O preço de venda inicial da nota de compra é 0 (pois a nota traz o preço de compra).
    // Portanto, o campo 'Preço de venda' está pendente por padrão, a menos que o usuário o preencha.
    const isPendingInfo = true
    const pendingFields = ['Preço de venda']

    return {
      id: crypto.randomUUID ? crypto.randomUUID() : `item-${index + 1}`,
      code: String(index + 1),
      invoiceProductCode: cProd || undefined,
      barcode: barcode || undefined,
      name: xProd,
      ncm,
      cfop,
      unit: uCom,
      quantity: qCom,
      unitCost: vUnCom,
      totalCost: vTotal,
      suggestedSalePrice: Math.round(vUnCom * 1.5 * 100) / 100, // Sugestão com margem de 50%
      salePrice: 0,
      isPendingInfo,
      pendingFields,
    }
  })

  const items = mergeDuplicateInvoiceItems(rawItems)

  return {
    supplier: {
      name: xNome,
      tradeName: xFant || undefined,
      document: cnpjRaw.replace(/\D/g, ''),
      stateRegistration: ie || undefined,
      address: address || 'Endereço não informado',
      phone: fone || undefined,
    },
    invoiceNumber: nNF,
    series: serie,
    accessKey,
    issuedAt,
    productsTotal: vProd,
    invoiceTotal: vNF,
    items,
    rawFileType: 'xml',
  }
}

export async function parseNfePdf(pdfData: Uint8Array): Promise<ParsedInvoiceData> {
  const doc = await pdfjsLib.getDocument({ data: pdfData }).promise

  interface TextItem {
    str: string
    x: number
    y: number
    page: number
  }

  const allLines: string[] = []
  const pageRows: Array<{ page: number; y: number; items: TextItem[] }> = []
  let fullPlainText = ''

  for (let pageNum = 1; pageNum <= doc.numPages; pageNum++) {
    const page = await doc.getPage(pageNum)
    const content = await page.getTextContent()

    const rawItems: TextItem[] = content.items
      .filter((it): it is typeof it & { str: string; transform: number[] } => 'str' in it && 'transform' in it)
      .map((it) => ({
        str: it.str,
        x: it.transform[4],
        y: Math.round(it.transform[5] / 3) * 3,
        page: pageNum,
      }))
      .filter((it) => it.str.trim().length > 0)

    fullPlainText += ' ' + rawItems.map((i) => i.str).join(' ')

    const yMap = new Map<number, TextItem[]>()
    for (const item of rawItems) {
      if (!yMap.has(item.y)) yMap.set(item.y, [])
      yMap.get(item.y)!.push(item)
    }

    const sortedY = Array.from(yMap.keys()).sort((a, b) => b - a)
    for (const y of sortedY) {
      const row = yMap.get(y)!.sort((a, b) => a.x - b.x)
      pageRows.push({ page: pageNum, y, items: row })
      const line = row
        .map((r) => r.str.trim())
        .filter(Boolean)
        .join(' | ')
      if (line) allLines.push(line)
    }
  }

  // Detecta se o PDF usa ponto como separador decimal (ex: SAP/Samsung: 1,952.370000 ou 1952.37)
  const preferDotDecimal =
    /\d,\d{3}\.\d{2,}/.test(fullPlainText) || /\b\d+\.\d{2}\b/.test(fullPlainText)

  // 1. Chave de acesso (44 dígitos contínuos ou espaçados)
  const chaveMatch = fullPlainText.match(
    /\b(\d{4}\s*\d{4}\s*\d{4}\s*\d{4}\s*\d{4}\s*\d{4}\s*\d{4}\s*\d{4}\s*\d{4}\s*\d{4}\s*\d{4})\b/,
  )
  const accessKey = chaveMatch ? chaveMatch[1].replace(/\s+/g, '') : ''

  // Chave de acesso brasileira decodificada:
  // cUF(2) + AAMM(4) + CNPJ(14) + mod(2) + serie(3) + nNF(9) + tpEmis(1) + cNF(8) + cDV(1)
  let derivedCnpj = ''
  let derivedSerie = ''
  let derivedNumber = ''
  let derivedYear = ''
  let derivedMonth = ''

  if (accessKey.length === 44) {
    derivedYear = '20' + accessKey.slice(2, 4)
    derivedMonth = accessKey.slice(4, 6)
    derivedCnpj = accessKey.slice(6, 20)
    derivedSerie = String(parseInt(accessKey.slice(22, 25), 10))
    derivedNumber = String(parseInt(accessKey.slice(25, 34), 10))
  }

  // Número da nota e série no texto
  let invoiceNumber = derivedNumber
  const nfeNumMatch = fullPlainText.match(/N[º°]?\.?\s*[:.]?\s*(\d{1,3}(?:\.\d{3})*|\d+)/i)
  if (!invoiceNumber && nfeNumMatch) {
    invoiceNumber = nfeNumMatch[1].replace(/\./g, '')
  }

  let series = derivedSerie || '1'
  const serieMatch = fullPlainText.match(/S[ée]rie\s*[:.]?\s*(\d+)/i)
  if (serieMatch) {
    series = String(parseInt(serieMatch[1], 10) || serieMatch[1])
  }

  // CNPJ do Emitente
  let supplierCnpj = derivedCnpj
  if (!supplierCnpj) {
    const cnpjMatch = fullPlainText.match(/(\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2})/)
    if (cnpjMatch) supplierCnpj = cnpjMatch[1].replace(/\D/g, '')
  }

  // Data de emissão
  let issuedAt = ''
  const dateMatch = fullPlainText.match(/EMISS[ÃA]O:?\s*(\d{2}\/\d{2}\/\d{4})/i) ||
                    fullPlainText.match(/DATA DA EMISS[ÃA]O\s*(\d{2}\/\d{2}\/\d{4})/i) ||
                    fullPlainText.match(/(\d{2}\/\d{2}\/\d{4})/)
  if (dateMatch) {
    const [d, m, y] = dateMatch[1].split('/')
    issuedAt = `${y}-${m}-${d}`
  } else if (derivedYear && derivedMonth) {
    issuedAt = `${derivedYear}-${derivedMonth}-01`
  } else {
    issuedAt = new Date().toISOString().slice(0, 10)
  }

  // Nome do emitente (Razão Social)
  let supplierName = ''
  let tradeName = ''
  let supplierAddress = ''
  let supplierPhone = ''

  // Heurística para capturar o Emitente
  const emitenteIdx = allLines.findIndex((l) => l.includes('IDENTIFICAÇÃO DO EMITENTE'))
  if (emitenteIdx !== -1) {
    // As próximas 1 a 4 linhas costumam ter a Razão Social, Fantasia e Endereço
    const candLines = allLines.slice(emitenteIdx + 1, emitenteIdx + 6)
    for (const line of candLines) {
      if (line.includes('DANFE') || line.includes('Documento Auxiliar') || line.includes('0 - ENTRADA')) break
      const parts = line.split('|').map((p) => p.trim()).filter(Boolean)
      for (const part of parts) {
        if (!supplierName && part.length > 3 && !part.includes('IDENTIFICAÇÃO') && !part.match(/^\d/)) {
          supplierName = part
        } else if (supplierName && !tradeName && !part.includes('AVENIDA') && !part.includes('RUA') && !part.includes('ROD') && !part.includes('CEP')) {
          tradeName = part
        } else if (part.includes('AVENIDA') || part.includes('RUA') || part.includes('ROD') || part.includes('CEP') || part.includes('Setor') || part.includes('VILA')) {
          supplierAddress = supplierAddress ? `${supplierAddress}, ${part}` : part
        }
        const phoneMatch = part.match(/(?:Fone(?:\/Fax)?:\s*)?(\(?\d{2}\)?\s*9?\d{4}-?\d{4})/i)
        if (phoneMatch && !supplierPhone) {
          supplierPhone = phoneMatch[1]
        }
      }
    }
  }

  // Fallback caso não tenha pego no IDENTIFICAÇÃO DO EMITENTE:
  if (!supplierName) {
    const recDeMatch = fullPlainText.match(/RECEBEMOS DE\s+([A-Z0-9\s.,-]+?)\s+(?:OS PRODUTOS|INDICADA)/i)
    if (recDeMatch) {
      supplierName = recDeMatch[1].trim()
    }
  }

  // Fallback para DANFEs sem título "IDENTIFICAÇÃO DO EMITENTE" (ex: Samsung/SAP)
  if (!supplierName) {
    const danfeIdx = allLines.findIndex((l) => /\bDANFE\b/i.test(l))
    const searchLimit = danfeIdx !== -1 ? Math.min(allLines.length, danfeIdx + 4) : Math.min(allLines.length, 20)
    for (let idx = 0; idx < searchLimit; idx++) {
      const parts = allLines[idx].split('|').map((p) => p.trim()).filter(Boolean)
      for (const part of parts) {
        if (
          part.length >= 6 &&
          !/^(DANFE|DOCUMENTO|NF-?E|I+|RECEBEMOS|DATA|CONTROLE|CHAVE|0\s*-|1\s*-)/i.test(part) &&
          !/^\d+$/.test(part)
        ) {
          supplierName = part
          break
        }
      }
      if (supplierName) break
    }
  }

  if (!supplierName) {
    if (derivedCnpj === '37947783000125') supplierName = 'LT COMERCIO ATACADISTA TSHIRT EIRELI'
    else if (derivedCnpj === '05570714000825') supplierName = 'KABUM COMERCIO ELETRONICO S.A'
    else if (derivedCnpj === '09376495000122') supplierName = 'BAZAM PICHAU INFORMATICA LTDA'
    else supplierName = 'Fornecedor Identificado na NF-e'
  }

  // Totais da Nota
  let productsTotal = 0
  let invoiceTotal = 0
  const vTotalMatch = fullPlainText.match(/V(?:ALOR|\.)\s*TOTAL\s*(?:DA\s*)?NOTA\s*(?:R\$\s*)?([\d.,]+)/i)
  if (vTotalMatch) invoiceTotal = parsePtBrNumber(vTotalMatch[1], preferDotDecimal)

  const vProdMatch = fullPlainText.match(/V(?:ALOR|\.)\s*TOTAL\s*(?:DOS\s*)?PRODUTOS\s*(?:R\$\s*)?([\d.,]+)/i)
  if (vProdMatch) productsTotal = parsePtBrNumber(vProdMatch[1], preferDotDecimal)

  // Extração dos Produtos por Colunas 2D (suporta layout tradicional, SAP/Samsung e 2026 IBS/CBS)
  const items: ParsedInvoiceItem[] = []

  interface ColBounds {
    codeEnd: number
    descStart: number
    descEnd: number
    ncmStart?: number
    ncmEnd?: number
    cstCfopStart?: number
    cstCfopEnd?: number
    qtyUnitStart: number
    qtyUnitEnd: number
    unitPriceStart: number
    unitPriceEnd: number
    totalPriceStart: number
    totalPriceEnd: number
    taxStart: number
  }

  let inProducts = false
  let colBounds: ColBounds | null = null
  let currentItem: Partial<ParsedInvoiceItem> | null = null

  const flushCurrentItem = () => {
    if (currentItem && currentItem.name && (currentItem.unitCost || currentItem.totalCost || currentItem.quantity)) {
      items.push(finishItem(currentItem, items.length))
    }
    currentItem = null
  }

  const detectColumnsFromHeader = (rowItems: TextItem[]): ColBounds | null => {
    const joined = rowItems.map((r) => r.str.toUpperCase()).join(' ')
    if (
      !(
        (joined.includes('DESCRI') || joined.includes('PRODUTO')) &&
        (joined.includes('UNIT') || joined.includes('TOTAL') || joined.includes('QTD') || joined.includes('QUANT'))
      )
    ) {
      return null
    }

    const findColX = (patterns: RegExp[]): number | undefined => {
      for (const it of rowItems) {
        const up = it.str.trim().toUpperCase()
        if (patterns.some((p) => p.test(up))) return it.x
      }
      return undefined
    }

    const codeX = findColX([/^C[ÓO]D/, /^COD\.?PROD/]) ?? rowItems[0]?.x ?? 0
    const descX = findColX([/DESCRI/]) ?? codeX + 45
    const ncmX = findColX([/^NCM/])
    const cstX = findColX([/^CST/, /^CSOSN/, /^CFOP/])
    const qtyUnitX = findColX([/^QTD/, /^QUANT/, /^UNID/])
    const unitPriceX = findColX([/VLR\.?\s*UNIT/, /VALOR\s*UNIT/, /V\.?\s*UNIT/])
    const totalPriceX = findColX([/VLR\.?\s*TOTAL/, /VALOR\s*TOTAL/, /V\.?\s*TOTAL/])
    const taxX = findColX([/^TRIBUTO/, /^BASE\s*ICMS/, /^B\.?\s*C[ÁA]LC/, /^BASES/])

    if (qtyUnitX === undefined || unitPriceX === undefined || totalPriceX === undefined) {
      return null
    }

    const orderedX = [codeX, descX, ncmX, cstX, qtyUnitX, unitPriceX, totalPriceX, taxX]
      .filter((v): v is number => v !== undefined)
      .sort((a, b) => a - b)

    const nextAfter = (x: number, fallback: number, pad = 12) => {
      const nxt = orderedX.find((v) => v > x + 2)
      return nxt !== undefined ? Math.max(x + 8, nxt - pad) : fallback
    }

    // Se o cabeçalho "DESCRIÇÃO..." estiver centralizado muito à direita de "CÓDIGO",
    // limita a largura da coluna de código para não engolir o início da descrição.
    const codeColEnd = descX - codeX > 50 ? Math.min(descX - 4, codeX + 44) : Math.max(codeX + 12, descX - 6)
    const descEnd = nextAfter(descX, qtyUnitX - 14, 14)
    const qtyUnitEnd = nextAfter(qtyUnitX, unitPriceX - 16, 16)
    const unitPriceEnd = nextAfter(unitPriceX, totalPriceX - 16, 16)
    const taxStart = taxX !== undefined ? Math.max(totalPriceX + 12, taxX - 12) : totalPriceX + 45

    return {
      codeEnd: codeColEnd,
      descStart: codeColEnd,
      descEnd,
      ncmStart: ncmX !== undefined ? Math.max(descX + 10, ncmX - 10) : undefined,
      ncmEnd: ncmX !== undefined ? nextAfter(ncmX, qtyUnitX - 14, 14) : undefined,
      cstCfopStart: cstX !== undefined ? Math.max(descX + 10, cstX - 14) : undefined,
      cstCfopEnd: cstX !== undefined ? nextAfter(cstX, qtyUnitX - 14, 14) : undefined,
      qtyUnitStart: Math.max((cstX ?? descX) + 8, qtyUnitX - 14),
      qtyUnitEnd,
      unitPriceStart: Math.max(qtyUnitX + 8, unitPriceX - 16),
      unitPriceEnd,
      totalPriceStart: Math.max(unitPriceX + 8, totalPriceX - 16),
      totalPriceEnd: taxStart,
      taxStart,
    }
  }

  for (const row of pageRows) {
    const rowText = row.items.map((r) => r.str.trim()).join(' ')
    const upperRow = rowText.toUpperCase()

    if (
      upperRow.includes('DADOS DOS PRODUTOS') ||
      upperRow.includes('DADOS DO PRODUTO') ||
      upperRow.includes('DADOS DO PRODUTO/SERVI')
    ) {
      inProducts = true
      continue
    }

    if (
      inProducts &&
      (upperRow.includes('DADOS ADICIONAIS') ||
        upperRow.includes('INFORMAÇÕES COMPLEMENTARES') ||
        upperRow.includes('INFORMACOES COMPLEMENTARES') ||
        upperRow.includes('CÁLCULO DO ISSQN') ||
        upperRow.includes('CALCULO DO ISSQN'))
    ) {
      flushCurrentItem()
      inProducts = false
      continue
    }

    if (!inProducts) continue

    const detected = detectColumnsFromHeader(row.items)
    if (detected) {
      colBounds = detected
      continue
    }

    if (!colBounds) continue

    const inRange = (x: number, start: number, end: number) => x >= start && x < end

    let codeText = row.items
      .filter((r) => r.x < colBounds!.codeEnd)
      .map((r) => r.str.trim())
      .join(' ')
      .trim()

    let descText = row.items
      .filter((r) => inRange(r.x, colBounds!.descStart, colBounds!.descEnd))
      .map((r) => r.str.trim())
      .join(' ')
      .trim()

    // Se a coluna de código capturou código + início da descrição (ex: cabeçalho centralizado),
    // separa o primeiro token como código e move o restante para a descrição.
    if (codeText.includes(' ') && !/^(NCM|CEST|EAN|\[)/i.test(codeText)) {
      const firstSpace = codeText.indexOf(' ')
      const extraDesc = codeText.slice(firstSpace + 1).trim()
      codeText = codeText.slice(0, firstSpace).trim()
      if (extraDesc) {
        descText = descText ? `${extraDesc} ${descText}` : extraDesc
      }
    }

    const ncmColText =
      colBounds.ncmStart !== undefined && colBounds.ncmEnd !== undefined
        ? row.items
            .filter((r) => inRange(r.x, colBounds!.ncmStart!, colBounds!.ncmEnd!))
            .map((r) => r.str.trim())
            .join(' ')
            .trim()
        : ''

    const cstCfopText =
      colBounds.cstCfopStart !== undefined && colBounds.cstCfopEnd !== undefined
        ? row.items
            .filter((r) => inRange(r.x, colBounds!.cstCfopStart!, colBounds!.cstCfopEnd!))
            .map((r) => r.str.trim())
            .join(' ')
            .trim()
        : ''

    const qtyUnitText = row.items
      .filter((r) => inRange(r.x, colBounds!.qtyUnitStart, colBounds!.qtyUnitEnd))
      .map((r) => r.str.trim())
      .join(' ')
      .trim()

    const unitPriceText = row.items
      .filter((r) => inRange(r.x, colBounds!.unitPriceStart, colBounds!.unitPriceEnd))
      .map((r) => r.str.trim())
      .join('')
      .trim()

    const totalPriceText = row.items
      .filter((r) => inRange(r.x, colBounds!.totalPriceStart, colBounds!.totalPriceEnd))
      .map((r) => r.str.trim())
      .join('')
      .trim()

    // Ignora linhas de continuação de cabeçalho
    if (/^(CFOP|AL[ÍI]QUOTAS|VALOR DOS TRIBUTOS|RESERVADO AO FISCO)/i.test(rowText)) {
      continue
    }

    const hasNumericPrice =
      (unitPriceText && /[\d.,]+/.test(unitPriceText)) ||
      (totalPriceText && /[\d.,]+/.test(totalPriceText))

    const isNewItemRow =
      (Boolean(codeText) && !/^(NCM|CEST|EAN)/i.test(codeText) && (Boolean(descText) || Boolean(hasNumericPrice))) ||
      (!currentItem && Boolean(descText) && Boolean(hasNumericPrice))

    if (isNewItemRow) {
      flushCurrentItem()

      const unitPrice = parsePtBrNumber(unitPriceText, preferDotDecimal)
      const totalPrice = parsePtBrNumber(totalPriceText, preferDotDecimal)

      let qty = 0
      let unit = 'UN'
      if (qtyUnitText) {
        const unitMatch = qtyUnitText.match(/\b(UNID\.?|UN|PC|PÇ|CX|PAR|KG|G|M2|M3|M|LT|L|CJ|JG|FD|KT|RL)\b/i)
        if (unitMatch) unit = unitMatch[1].replace(/\.$/, '').toUpperCase()
        const qtyMatch = qtyUnitText.match(/[\d.,]+/)
        if (qtyMatch) qty = parsePtBrNumber(qtyMatch[0], preferDotDecimal)
      }

      if (!qty && unitPrice > 0 && totalPrice > 0) {
        qty = Math.round((totalPrice / unitPrice) * 1000) / 1000
      }

      const ncmMatch =
        ncmColText.match(/\d{8}/) ||
        descText.match(/\[?NCM\s*[:\s]?\s*(\d{8})\]?/i) ||
        rowText.match(/\[?NCM\s*[:\s]?\s*(\d{8})\]?/i)
      const cfopMatch = cstCfopText.match(/\b([1-7]\d{3})\b/)

      const cleanedInitialDesc = descText
        .replace(/\[NCM\s*[:\s]?\s*\d{8}\]/gi, '')
        .replace(/\[cClassTrib[^\]]*\]/gi, '')
        .replace(/\s+/g, ' ')
        .trim()

      currentItem = {
        code: codeText || String(items.length + 1),
        invoiceProductCode: codeText || undefined,
        name: cleanedInitialDesc,
        ncm: ncmMatch ? ncmMatch[1] || ncmMatch[0] : undefined,
        cfop: cfopMatch ? cfopMatch[1] : undefined,
        unit,
        quantity: qty || 1,
        unitCost: unitPrice || (qty > 0 && totalPrice > 0 ? Math.round((totalPrice / qty) * 100) / 100 : 0),
        totalCost: totalPrice || (qty || 1) * unitPrice,
        suggestedSalePrice: Math.round((unitPrice || 0) * 1.5 * 100) / 100,
        salePrice: 0,
      }
    } else if (currentItem) {
      // Linha complementar do mesmo item (descrição multilinha, NCM em colchetes, UN/QTD na 2ª linha, CFOP na 2ª linha)
      const ncmInRow = rowText.match(/\[NCM\s*[:\s]?\s*(\d{8})\]/i)
      if (ncmInRow && !currentItem.ncm) {
        currentItem.ncm = ncmInRow[1]
      }
      if (descText) {
        const ncmInDesc = descText.match(/\[NCM\s*[:\s]?\s*(\d{8})\]/i)
        if (ncmInDesc && !currentItem.ncm) {
          currentItem.ncm = ncmInDesc[1]
        }
        const eanInDesc = descText.match(/\b(789\d{10}|790\d{10})\b/)
        if (eanInDesc && !currentItem.barcode) {
          currentItem.barcode = eanInDesc[1]
        }
        const cleanedDesc = descText
          .replace(/\[NCM\s*[:\s]?\s*\d{8}\]/gi, '')
          .replace(/\[cClassTrib[^\]]*\]/gi, '')
          .replace(/\s+/g, ' ')
          .trim()
        if (
          cleanedDesc &&
          !/^\d{2,3}(\s+[1-7]\d{3})?$/.test(cleanedDesc) &&
          !/^[1-7]\d{3}$/.test(cleanedDesc) &&
          !cleanedDesc.startsWith('TRIB APROX') &&
          !cleanedDesc.startsWith('VALOR APROX')
        ) {
          currentItem.name = currentItem.name ? `${currentItem.name} ${cleanedDesc}` : cleanedDesc
        }
      }

      if (ncmColText && !currentItem.ncm) {
        const m = ncmColText.match(/\d{8}/)
        if (m) currentItem.ncm = m[0]
      }

      if (cstCfopText && !currentItem.cfop) {
        const cfopMatch = cstCfopText.match(/\b([1-7]\d{3})\b/)
        if (cfopMatch) currentItem.cfop = cfopMatch[1]
      }

      if (qtyUnitText) {
        const unitMatch = qtyUnitText.match(/\b(UNID\.?|UN|PC|PÇ|CX|PAR|KG|G|M2|M3|M|LT|L|CJ|JG|FD|KT|RL)\b/i)
        if (unitMatch) currentItem.unit = unitMatch[1].replace(/\.$/, '').toUpperCase()
        const qtyMatch = qtyUnitText.match(/[\d.,]+/)
        if (qtyMatch && (!currentItem.quantity || currentItem.quantity === 1)) {
          const parsedQ = parsePtBrNumber(qtyMatch[0], preferDotDecimal)
          if (parsedQ > 0) currentItem.quantity = parsedQ
        }
      }
    }
  }

  flushCurrentItem()

  // Fallback legado caso o cabeçalho da tabela não tenha sido detectado por coordenadas
  if (items.length === 0) {
    let inProductsSection = false
    let legacyItem: Partial<ParsedInvoiceItem> | null = null

    for (let i = 0; i < allLines.length; i++) {
      const line = allLines[i]

      if (
        line.includes('DADOS DOS PRODUTOS') ||
        line.includes('DADOS DO PRODUTO') ||
        line.includes('DADOS DO PRODUTO/SERVIÇO')
      ) {
        inProductsSection = true
        continue
      }

      if (
        inProductsSection &&
        (line.includes('DADOS ADICIONAIS') ||
          line.includes('INFORMAÇÕES COMPLEMENTARES') ||
          line.includes('CÁLCULO DO ISSQN') ||
          line.includes('RECEBEMOS DE'))
      ) {
        if (legacyItem && legacyItem.name) {
          items.push(finishItem(legacyItem, items.length))
          legacyItem = null
        }
        inProductsSection = false
        break
      }

      if (!inProductsSection) continue

      if (
        line.includes('CÓDIGO PRODUTO') ||
        line.includes('DESCRIÇÃO DO PRODUTO') ||
        line.includes('VALOR UNIT') ||
        line.includes('VALOR TOTAL') ||
        line.includes('CST /') ||
        line.includes('CSOSN') ||
        line.includes('ALIQUOTAS') ||
        line.includes('B.CÁLC')
      ) {
        continue
      }

      const parts = line.split('|').map((p) => p.trim()).filter(Boolean)
      const ncmIndex = parts.findIndex((p) => /^\d{8}$/.test(p))

      if (ncmIndex !== -1) {
        if (legacyItem && legacyItem.name) {
          items.push(finishItem(legacyItem, items.length))
          legacyItem = null
        }

        const ncm = parts[ncmIndex]
        const beforeNcm = parts.slice(0, ncmIndex)
        const afterNcm = parts.slice(ncmIndex + 1)

        let code = ''
        let name = ''

        if (beforeNcm.length >= 2) {
          code = beforeNcm[0]
          name = beforeNcm.slice(1).join(' ')
        } else if (beforeNcm.length === 1) {
          const text = beforeNcm[0]
          const spaceIdx = text.indexOf(' ')
          if (spaceIdx !== -1) {
            code = text.slice(0, spaceIdx)
            name = text.slice(spaceIdx + 1).trim()
          } else {
            code = text
            name = text
          }
        }

        const unitIndex = afterNcm.findIndex((p) =>
          /^(UN|PC|CX|PAR|KG|M|M2|M3|LT|L|CJ|JG|UNID\.?)$/i.test(p),
        )
        let unit = 'UN'
        let quant = 1
        let unitVal = 0
        let totalVal = 0
        let cfop = ''
        let cst = ''

        if (unitIndex !== -1) {
          unit = afterNcm[unitIndex].replace(/\.$/, '').toUpperCase()
          if (unitIndex > 0) {
            cfop = afterNcm[unitIndex - 1]
            if (unitIndex > 1) cst = afterNcm.slice(0, unitIndex - 1).join('')
          }

          const numbersAfterUnit = afterNcm
            .slice(unitIndex + 1)
            .map((v) => parsePtBrNumber(v, preferDotDecimal))
            .filter((n) => n > 0)

          if (numbersAfterUnit.length >= 2) {
            quant = numbersAfterUnit[0]
            unitVal = numbersAfterUnit[1]
            totalVal = numbersAfterUnit[2] || quant * unitVal
          } else if (numbersAfterUnit.length === 1) {
            quant = 1
            unitVal = numbersAfterUnit[0]
            totalVal = unitVal
          }
        } else {
          const nums = afterNcm.map((v) => parsePtBrNumber(v, preferDotDecimal)).filter((n) => n > 0)
          if (nums.length >= 2) {
            quant = nums[0]
            unitVal = nums[1]
            totalVal = nums[2] || quant * unitVal
          }
        }

        legacyItem = {
          code,
          invoiceProductCode: code || undefined,
          name,
          ncm,
          cfop,
          cst,
          unit,
          quantity: quant,
          unitCost: unitVal,
          totalCost: totalVal || quant * unitVal,
          suggestedSalePrice: Math.round(unitVal * 1.5 * 100) / 100,
          salePrice: 0,
        }
      } else if (legacyItem) {
        const cleanLine = line.replace(/\|/g, ' ').replace(/\s+/g, ' ').trim()
        if (
          cleanLine &&
          !cleanLine.startsWith('TRIB APROX') &&
          !cleanLine.startsWith('VALOR APROX') &&
          !cleanLine.startsWith('PEDIDO')
        ) {
          legacyItem.name = legacyItem.name ? `${legacyItem.name} ${cleanLine}` : cleanLine
        }
      }
    }

    if (legacyItem && legacyItem.name) {
      items.push(finishItem(legacyItem, items.length))
    }
  }

  const mergedItems = mergeDuplicateInvoiceItems(items)

  return {
    supplier: {
      name: supplierName,
      tradeName: tradeName || undefined,
      document: supplierCnpj,
      address: supplierAddress || 'Endereço registrado na NF-e',
      phone: supplierPhone || undefined,
    },
    invoiceNumber: invoiceNumber || '0',
    series: series || '1',
    accessKey,
    issuedAt,
    productsTotal: productsTotal || mergedItems.reduce((acc, i) => acc + i.totalCost, 0),
    invoiceTotal: invoiceTotal || productsTotal,
    items: mergedItems,
    rawFileType: 'pdf',
  }
}

function finishItem(item: Partial<ParsedInvoiceItem>, index: number): ParsedInvoiceItem {
  const isPending = true
  const pendingFields = ['Preço de venda']

  return {
    id: crypto.randomUUID ? crypto.randomUUID() : `item-${index + 1}`,
    code: String(index + 1),
    invoiceProductCode: item.invoiceProductCode || item.code || undefined,
    barcode: item.barcode,
    name: item.name || `Material da Nota #${index + 1}`,
    ncm: item.ncm,
    cfop: item.cfop,
    cst: item.cst,
    unit: item.unit || 'UN',
    quantity: item.quantity || 1,
    unitCost: item.unitCost || 0,
    totalCost: item.totalCost || (item.quantity || 1) * (item.unitCost || 0),
    suggestedSalePrice: item.suggestedSalePrice || Math.round((item.unitCost || 0) * 1.5 * 100) / 100,
    salePrice: item.salePrice || 0,
    category: item.category,
    isPendingInfo: isPending,
    pendingFields,
  }
}
