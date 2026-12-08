export interface PostalAddress {
  street: string
  neighborhood: string
  city: string
  state: string
}

export interface ParsedFormattedAddress extends PostalAddress {
  addressNumber: string
  complement: string
}

/**
 * Extrai logradouro, número, complemento, bairro, cidade e UF de uma string de endereço formatada
 * (ex: "Rua X, Bairro, Cidade - MG" ou "Rua X, nº 123 (Apto 1) - Bairro, Cidade/MG").
 */
export function parseFormattedAddress(rawAddress?: string | null): ParsedFormattedAddress {
  const empty: ParsedFormattedAddress = {
    street: '',
    addressNumber: '',
    complement: '',
    neighborhood: '',
    city: '',
    state: '',
  }
  if (!rawAddress || !rawAddress.trim()) return empty

  const text = rawAddress.trim()

  // Formato completo do checkout: "Rua, nº 123 (Comp) - Bairro, Cidade/UF"
  const checkoutMatch =
    /^(.+?),\s*n[º°o.]*\s*([^(-]+?)(?:\s*\(([^)]+)\))?\s*-\s*([^,]+?),\s*([^/]+?)\/([A-Za-z]{2})$/i.exec(
      text,
    )
  if (checkoutMatch) {
    return {
      street: checkoutMatch[1].trim(),
      addressNumber: checkoutMatch[2].trim(),
      complement: (checkoutMatch[3] ?? '').trim(),
      neighborhood: checkoutMatch[4].trim(),
      city: checkoutMatch[5].trim(),
      state: checkoutMatch[6].trim().toUpperCase(),
    }
  }

  // Formato padrão de formatPostalAddress: "Logradouro, Bairro, Cidade - UF" (ou "Cidade/UF")
  const parts = text
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean)

  if (parts.length >= 3) {
    const cityStateRaw = parts[parts.length - 1]
    const cityStateMatch = /^(.+?)\s*(?:-|\/)\s*([A-Za-z]{2})$/.exec(cityStateRaw)
    if (cityStateMatch) {
      return {
        street: parts.slice(0, parts.length - 2).join(', '),
        addressNumber: '',
        complement: '',
        neighborhood: parts[parts.length - 2],
        city: cityStateMatch[1].trim(),
        state: cityStateMatch[2].trim().toUpperCase(),
      }
    }
  }

  if (parts.length === 2) {
    const cityStateMatch = /^(.+?)\s*(?:-|\/)\s*([A-Za-z]{2})$/.exec(parts[1])
    if (cityStateMatch) {
      return {
        street: parts[0],
        addressNumber: '',
        complement: '',
        neighborhood: '',
        city: cityStateMatch[1].trim(),
        state: cityStateMatch[2].trim().toUpperCase(),
      }
    }
  }

  return { ...empty, street: text }
}

export function formatPostalCode(value: string) {
  const digits = value.replace(/\D/g, '').slice(0, 8)
  return digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits
}

export function formatPostalAddress(address: PostalAddress) {
  return [
    address.street,
    address.neighborhood,
    [address.city, address.state].filter(Boolean).join(' - '),
  ]
    .filter(Boolean)
    .join(', ')
}

export async function lookupPostalAddress(
  postalCode: string,
  signal?: AbortSignal,
): Promise<PostalAddress> {
  const digits = postalCode.replace(/\D/g, '')
  if (digits.length !== 8) {
    throw new Error('Informe um CEP com 8 dígitos.')
  }

  let response: Response
  try {
    response = await fetch(`https://viacep.com.br/ws/${digits}/json/`, { signal })
  } catch {
    if (signal?.aborted) {
      throw new Error('Consulta de CEP cancelada.')
    }
    throw new Error('Não foi possível consultar o CEP. Verifique sua conexão e tente novamente.')
  }

  if (!response.ok) {
    throw new Error('Não foi possível consultar o CEP. Tente novamente.')
  }

  let result: unknown
  try {
    result = await response.json()
  } catch {
    throw new Error('O serviço de CEP retornou uma resposta inválida.')
  }
  if (!result || typeof result !== 'object') {
    throw new Error('O serviço de CEP retornou uma resposta inválida.')
  }

  const data = result as Record<string, unknown>
  if (data['erro'] === true) {
    throw new Error('CEP não encontrado. Confira os números ou preencha o endereço manualmente.')
  }

  const city = typeof data['localidade'] === 'string' ? data['localidade'] : ''
  const state = typeof data['uf'] === 'string' ? data['uf'] : ''
  const street = typeof data['logradouro'] === 'string' ? data['logradouro'] : ''
  const neighborhood = typeof data['bairro'] === 'string' ? data['bairro'] : ''

  if (!city || !state) {
    throw new Error(
      'O serviço de CEP não retornou cidade e estado. Preencha o endereço manualmente.',
    )
  }

  return { street, neighborhood, city, state }
}
