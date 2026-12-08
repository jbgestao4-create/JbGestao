import { useEffect, useRef } from 'react'
import type { CrossTabDataDomain } from '@shared/lib/cross-tab-sync'

interface CrossTabDataChangedDetail {
  domain: CrossTabDataDomain
  action: string
  organizationId: string
  entityId?: string
  isLocal?: boolean
}

/**
 * Inscreve a tela/componente para revalidar automaticamente quando outra aba
 * alterar dados dos domínios observados na mesma organização.
 */
export function useCrossTabDataSync(
  organizationId: string | null | undefined,
  domains: CrossTabDataDomain[],
  onDataChanged: (detail: CrossTabDataChangedDetail) => void,
  options?: { includeLocal?: boolean },
): void {
  const callbackRef = useRef(onDataChanged)
  callbackRef.current = onDataChanged

  const domainsKey = domains.join(',')

  useEffect(() => {
    if (!organizationId || typeof window === 'undefined') return

    const domainSet = new Set(domainsKey.split(',').filter(Boolean))

    const handler = (event: Event) => {
      const custom = event as CustomEvent<CrossTabDataChangedDetail>
      const detail = custom.detail
      if (!detail) return
      if (detail.isLocal && !options?.includeLocal) return
      if (detail.organizationId !== organizationId) return
      if (!domainSet.has(detail.domain)) return

      callbackRef.current(detail)
    }

    window.addEventListener('directgest-cross-tab-data-changed', handler)
    return () => {
      window.removeEventListener('directgest-cross-tab-data-changed', handler)
    }
  }, [organizationId, domainsKey, options?.includeLocal])
}
