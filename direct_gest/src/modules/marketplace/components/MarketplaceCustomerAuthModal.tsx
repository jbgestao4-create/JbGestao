import { useState } from 'react'
import {
  X,
  User,
  Lock,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
  Search,
  UserPlus,
  LogIn,
} from 'lucide-react'
import { formatPhoneNumber } from '@shared/utils/phone'
import {
  formatCustomerDocument,
  validateCustomerDocument,
  sanitizeCustomerDocument,
  CPF_INVALID_ERROR,
  CNPJ_INVALID_ERROR,
} from '@modules/customers/utils/customer-document'
import {
  formatPostalCode,
  formatPostalAddress,
  lookupPostalAddress,
} from '@modules/customers/utils/postal-code'
import { marketplaceService } from '../services/marketplace.service'
import type { MarketplaceCustomer } from '../types/marketplace'
import type { CustomerType } from '@shared/types/common'

interface MarketplaceCustomerAuthModalProps {
  isOpen: boolean
  orgId: string
  initialMode?: 'login' | 'register' | 'cpf'
  onClose: () => void
  onAuthenticated: (customer: MarketplaceCustomer) => void
}

export function MarketplaceCustomerAuthModal({
  isOpen,
  orgId,
  initialMode = 'login',
  onClose,
  onAuthenticated,
}: MarketplaceCustomerAuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register' | 'cpf'>(initialMode)

  // Login (E-mail ou CPF/CNPJ + Senha)
  const [loginIdentifier, setLoginIdentifier] = useState('')
  const [loginPassword, setLoginPassword] = useState('')
  const [isLoggingIn, setIsLoggingIn] = useState(false)
  const [loginError, setLoginError] = useState('')

  // Consulta rápida por CPF/CNPJ
  const [docQuery, setDocQuery] = useState('')
  const [isCheckingDoc, setIsCheckingDoc] = useState(false)
  const [docError, setDocError] = useState('')

  // Cadastro completo (Requisito 3.1)
  const [personType, setPersonType] = useState<CustomerType>('individual')
  const [name, setName] = useState('')
  const [document, setDocument] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [postalCode, setPostalCode] = useState('')
  const [street, setStreet] = useState('')
  const [addressNumber, setAddressNumber] = useState('')
  const [complement, setComplement] = useState('')
  const [neighborhood, setNeighborhood] = useState('')
  const [city, setCity] = useState('')
  const [stateUf, setStateUf] = useState('')
  const [isLookingUpCep, setIsLookingUpCep] = useState(false)
  const [cepError, setCepError] = useState('')
  const [registerError, setRegisterError] = useState('')
  const [isRegistering, setIsRegistering] = useState(false)

  if (!isOpen) return null

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoginError('')

    if (!loginIdentifier.trim() || !loginPassword.trim()) {
      setLoginError('Informe seu e-mail (ou CPF/CNPJ) e sua senha.')
      return
    }

    setIsLoggingIn(true)
    const res = await marketplaceService.loginCustomer(orgId, loginIdentifier.trim(), loginPassword)
    setIsLoggingIn(false)

    if (!res.success) {
      setLoginError(res.error)
      return
    }

    onAuthenticated(res.data)
    onClose()
  }

  const handleCheckDocument = async (e: React.FormEvent) => {
    e.preventDefault()
    setDocError('')

    const rawClean = docQuery.replace(/[.\-/ ]/g, '').toUpperCase()
    const detectedType: CustomerType = rawClean.length > 11 ? 'company' : 'individual'
    const val = validateCustomerDocument(rawClean, detectedType)

    if (!val.isValid) {
      setDocError(val.error ?? (detectedType === 'company' ? CNPJ_INVALID_ERROR : CPF_INVALID_ERROR))
      return
    }

    setIsCheckingDoc(true)
    const res = await marketplaceService.checkCustomerByCpf(orgId, rawClean)
    setIsCheckingDoc(false)

    if (!res.success) {
      setDocError(res.error)
      return
    }

    if (res.data.found && res.data.customer) {
      if (res.data.customer.hasPassword) {
        setLoginIdentifier(formatCustomerDocument(rawClean, detectedType))
        setMode('login')
      } else {
        onAuthenticated(res.data.customer)
        onClose()
      }
    } else {
      setPersonType(detectedType)
      setDocument(formatCustomerDocument(rawClean, detectedType))
      setMode('register')
    }
  }

  const handleCepChange = async (val: string) => {
    const formatted = formatPostalCode(val)
    setPostalCode(formatted)
    setCepError('')

    const clean = formatted.replace(/\D/g, '')
    if (clean.length === 8) {
      setIsLookingUpCep(true)
      try {
        const addr = await lookupPostalAddress(clean)
        setStreet(addr.street || '')
        setNeighborhood(addr.neighborhood || '')
        setCity(addr.city || '')
        setStateUf(addr.state || '')
      } catch (err: unknown) {
        setCepError(err instanceof Error ? err.message : 'CEP não encontrado.')
      } finally {
        setIsLookingUpCep(false)
      }
    }
  }

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setRegisterError('')

    if (!name.trim()) {
      setRegisterError('O nome completo ou razão social é obrigatório.')
      return
    }

    const cleanDoc = sanitizeCustomerDocument(document, personType)
    const docVal = validateCustomerDocument(cleanDoc, personType)
    if (!docVal.isValid) {
      setRegisterError(docVal.error ?? (personType === 'company' ? CNPJ_INVALID_ERROR : CPF_INVALID_ERROR))
      return
    }

    if (!email.trim() || !email.includes('@')) {
      setRegisterError('Informe um e-mail válido.')
      return
    }

    if (!phone.trim() || phone.replace(/\D/g, '').length < 10) {
      setRegisterError('Informe um telefone ou WhatsApp válido com DDD.')
      return
    }

    if (password.trim().length < 6) {
      setRegisterError('A senha deve ter pelo menos 6 caracteres.')
      return
    }

    if (!postalCode.replace(/\D/g, '') || !street.trim() || !addressNumber.trim() || !city.trim() || !stateUf.trim()) {
      setRegisterError('Preencha o endereço completo (CEP, Logradouro, Número, Cidade e Estado).')
      return
    }

    const fullAddress = formatPostalAddress({
      street: `${street.trim()}, nº ${addressNumber.trim()}${complement.trim() ? ` (${complement.trim()})` : ''}`,
      neighborhood: neighborhood.trim(),
      city: city.trim(),
      state: stateUf.trim().toUpperCase(),
    })

    setIsRegistering(true)
    const res = await marketplaceService.registerCustomer(orgId, {
      name: name.trim(),
      personType,
      document: cleanDoc,
      email: email.trim().toLowerCase(),
      phone: phone.trim(),
      password: password.trim(),
      postalCode: postalCode.replace(/\D/g, ''),
      street: street.trim(),
      addressNumber: addressNumber.trim(),
      complement: complement.trim() || null,
      neighborhood: neighborhood.trim(),
      city: city.trim(),
      state: stateUf.trim().toUpperCase(),
      address: fullAddress,
    })
    setIsRegistering(false)

    if (!res.success) {
      setRegisterError(res.error)
      return
    }

    onAuthenticated(res.data)
    onClose()
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="customer-auth-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto bg-black/60 backdrop-blur-xs"
    >
      <div className="relative w-full max-w-xl rounded-3xl bg-white shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4 bg-gradient-to-r from-purple-50 to-white">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-purple-600 text-white flex items-center justify-center shadow-xs">
              <User className="w-5 h-5" />
            </div>
            <div>
              <h2 id="customer-auth-title" className="text-base font-bold text-gray-900">
                {mode === 'login' && 'Entrar na Minha Conta'}
                {mode === 'cpf' && 'Consultar Cadastro por CPF / CNPJ'}
                {mode === 'register' && 'Criar Minha Conta no Marketplace'}
              </h2>
              <p className="text-xs text-gray-500">
                {mode === 'login' && 'Acesse seus dados e acompanhe seus pedidos'}
                {mode === 'cpf' && 'Verifique se você já possui cadastro na loja'}
                {mode === 'register' && 'Preencha seus dados para comprar e acompanhar pedidos'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="h-8 w-8 rounded-full flex items-center justify-center text-gray-400 hover:bg-gray-100 hover:text-gray-700"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Seletor de Modo */}
        <div className="grid grid-cols-3 gap-1.5 bg-gray-100 p-1.5 mx-6 mt-4 rounded-2xl text-xs font-bold">
          <button
            type="button"
            onClick={() => {
              setMode('login')
              setLoginError('')
            }}
            className={`py-2 rounded-xl flex items-center justify-center gap-1.5 transition cursor-pointer ${
              mode === 'login' ? 'bg-white text-purple-700 shadow-xs' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <LogIn className="w-3.5 h-3.5" />
            Login
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('cpf')
              setDocError('')
            }}
            className={`py-2 rounded-xl flex items-center justify-center gap-1.5 transition cursor-pointer ${
              mode === 'cpf' ? 'bg-white text-purple-700 shadow-xs' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <Search className="w-3.5 h-3.5" />
            CPF / CNPJ
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register')
              setRegisterError('')
            }}
            className={`py-2 rounded-xl flex items-center justify-center gap-1.5 transition cursor-pointer ${
              mode === 'register' ? 'bg-white text-purple-700 shadow-xs' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            Criar Conta
          </button>
        </div>

        {/* Corpo */}
        <div className="flex-1 overflow-y-auto p-6">
          {/* MODO 1: LOGIN */}
          {mode === 'login' && (
            <form onSubmit={(e) => void handleLoginSubmit(e)} className="space-y-4">
              {loginError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{loginError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  E-mail ou CPF / CNPJ *
                </label>
                <input
                  type="text"
                  required
                  value={loginIdentifier}
                  onChange={(e) => setLoginIdentifier(e.target.value)}
                  placeholder="seuemail@exemplo.com ou 000.000.000-00"
                  className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm text-gray-900 focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500/20"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Senha *
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type="password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Sua senha de acesso"
                    className="w-full rounded-xl border border-gray-300 pl-10 pr-3.5 py-2.5 text-sm text-gray-900 focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500/20"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoggingIn}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-purple-600 hover:bg-purple-700 py-3 text-sm font-bold text-white shadow-md shadow-purple-500/20 transition cursor-pointer disabled:opacity-50"
              >
                {isLoggingIn ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Autenticando...</span>
                  </>
                ) : (
                  <>
                    <span>Entrar na Minha Conta</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              <p className="text-center text-xs text-gray-500 pt-2">
                Ainda não possui conta?{' '}
                <button
                  type="button"
                  onClick={() => setMode('register')}
                  className="font-bold text-purple-600 hover:underline"
                >
                  Cadastre-se gratuitamente
                </button>
              </p>
            </form>
          )}

          {/* MODO 2: CONSULTA POR CPF / CNPJ */}
          {mode === 'cpf' && (
            <form onSubmit={(e) => void handleCheckDocument(e)} className="space-y-4">
              {docError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{docError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Informe seu CPF ou CNPJ *
                </label>
                <p className="text-xs text-gray-500 mb-2">
                  Se você já é cliente cadastrado na empresa, localizaremos seus dados automaticamente.
                </p>
                <input
                  type="text"
                  required
                  value={docQuery}
                  onChange={(e) => {
                    const clean = e.target.value.replace(/[.\-/ ]/g, '')
                    const type: CustomerType = clean.length > 11 ? 'company' : 'individual'
                    setDocQuery(formatCustomerDocument(e.target.value, type))
                    setDocError('')
                  }}
                  placeholder="000.000.000-00 ou 00.000.000/0000-00"
                  maxLength={18}
                  className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm font-mono text-gray-900 focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500/20"
                />
              </div>

              <button
                type="submit"
                disabled={isCheckingDoc}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-purple-600 hover:bg-purple-700 py-3 text-sm font-bold text-white shadow-md transition cursor-pointer disabled:opacity-50"
              >
                {isCheckingDoc ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Verificando cadastro...</span>
                  </>
                ) : (
                  <>
                    <Search className="w-4 h-4" />
                    <span>Continuar</span>
                  </>
                )}
              </button>
            </form>
          )}

          {/* MODO 3: CADASTRO COMPLETO DE CLIENTE (Requisito 3.1) */}
          {mode === 'register' && (
            <form onSubmit={(e) => void handleRegisterSubmit(e)} className="space-y-3.5">
              {registerError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <span>{registerError}</span>
                    {registerError.toLowerCase().includes('login') && (
                      <button
                        type="button"
                        onClick={() => {
                          setLoginIdentifier(email || document)
                          setMode('login')
                        }}
                        className="block mt-1 font-bold text-purple-700 underline"
                      >
                        Ir para a tela de Login →
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div className="flex gap-4">
                <label className="flex items-center gap-2 text-xs font-bold text-gray-800 cursor-pointer">
                  <input
                    type="radio"
                    checked={personType === 'individual'}
                    onChange={() => {
                      setPersonType('individual')
                      setDocument('')
                    }}
                    className="text-purple-600"
                  />
                  <span>Pessoa Física (CPF)</span>
                </label>
                <label className="flex items-center gap-2 text-xs font-bold text-gray-800 cursor-pointer">
                  <input
                    type="radio"
                    checked={personType === 'company'}
                    onChange={() => {
                      setPersonType('company')
                      setDocument('')
                    }}
                    className="text-purple-600"
                  />
                  <span>Pessoa Jurídica (CNPJ)</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    {personType === 'company' ? 'Razão Social *' : 'Nome Completo *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={personType === 'company' ? 'Empresa Ltda' : 'João da Silva'}
                    className="w-full rounded-xl border border-gray-300 px-3 py-2 text-xs text-gray-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    {personType === 'company' ? 'CNPJ *' : 'CPF *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={document}
                    onChange={(e) => setDocument(formatCustomerDocument(e.target.value, personType))}
                    placeholder={personType === 'company' ? '00.000.000/0000-00' : '000.000.000-00'}
                    maxLength={personType === 'company' ? 18 : 14}
                    className="w-full rounded-xl border border-gray-300 px-3 py-2 text-xs font-mono text-gray-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    E-mail *
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="cliente@email.com"
                    className="w-full rounded-xl border border-gray-300 px-3 py-2 text-xs text-gray-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Telefone / WhatsApp *
                  </label>
                  <input
                    type="text"
                    required
                    value={phone}
                    onChange={(e) => setPhone(formatPhoneNumber(e.target.value))}
                    placeholder="(11) 99999-9999"
                    className="w-full rounded-xl border border-gray-300 px-3 py-2 text-xs text-gray-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Senha de Acesso *
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mínimo 6 caracteres"
                    className="w-full rounded-xl border border-gray-300 px-3 py-2 text-xs text-gray-900"
                  />
                </div>
              </div>

              {/* Endereço Completo (CEP, Logradouro, Número, Complemento, Bairro, Cidade, Estado) */}
              <div className="pt-2 border-t border-gray-100 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      CEP *
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        required
                        value={postalCode}
                        onChange={(e) => void handleCepChange(e.target.value)}
                        placeholder="00000-000"
                        maxLength={9}
                        className="w-full rounded-xl border border-gray-300 px-3 py-2 text-xs font-mono text-gray-900"
                      />
                      {isLookingUpCep && (
                        <Loader2 className="absolute right-2.5 top-2 h-4 w-4 animate-spin text-purple-600" />
                      )}
                    </div>
                    {cepError && <p className="text-[10px] text-rose-600 mt-0.5">{cepError}</p>}
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      Logradouro (Rua / Avenida) *
                    </label>
                    <input
                      type="text"
                      required
                      value={street}
                      onChange={(e) => setStreet(e.target.value)}
                      placeholder="Ex: Av. Paulista"
                      className="w-full rounded-xl border border-gray-300 px-3 py-2 text-xs text-gray-900"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      Número *
                    </label>
                    <input
                      type="text"
                      required
                      value={addressNumber}
                      onChange={(e) => setAddressNumber(e.target.value)}
                      placeholder="1000"
                      className="w-full rounded-xl border border-gray-300 px-3 py-2 text-xs text-gray-900"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      Complemento
                    </label>
                    <input
                      type="text"
                      value={complement}
                      onChange={(e) => setComplement(e.target.value)}
                      placeholder="Apto / Sala"
                      className="w-full rounded-xl border border-gray-300 px-3 py-2 text-xs text-gray-900"
                    />
                  </div>

                  <div className="col-span-2">
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      Bairro *
                    </label>
                    <input
                      type="text"
                      required
                      value={neighborhood}
                      onChange={(e) => setNeighborhood(e.target.value)}
                      placeholder="Centro"
                      className="w-full rounded-xl border border-gray-300 px-3 py-2 text-xs text-gray-900"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="col-span-2">
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      Cidade *
                    </label>
                    <input
                      type="text"
                      required
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="São Paulo"
                      className="w-full rounded-xl border border-gray-300 px-3 py-2 text-xs text-gray-900"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      Estado (UF) *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={2}
                      value={stateUf}
                      onChange={(e) => setStateUf(e.target.value.toUpperCase())}
                      placeholder="SP"
                      className="w-full rounded-xl border border-gray-300 px-3 py-2 text-xs uppercase text-gray-900"
                    />
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={isRegistering}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-purple-600 hover:bg-purple-700 py-3 text-sm font-bold text-white shadow-md transition cursor-pointer disabled:opacity-50 mt-2"
              >
                {isRegistering ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Concluindo cadastro...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Salvar Cadastro e Continuar</span>
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
