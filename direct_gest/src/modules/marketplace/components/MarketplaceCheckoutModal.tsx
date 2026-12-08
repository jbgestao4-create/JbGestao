import { useState } from 'react'
import {
  X,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  ArrowLeft,
  Loader2,
  ShoppingBag,
  Search,
  Check,
} from 'lucide-react'
import { formatCurrency } from '@shared/utils/monetary'
import { formatPhoneNumber } from '@shared/utils/phone'
import {
  formatCustomerDocument,
  validateCustomerDocument,
  sanitizeCustomerDocument,
  CPF_INVALID_ERROR,
} from '@modules/customers/utils/customer-document'
import {
  formatPostalCode,
  formatPostalAddress,
  lookupPostalAddress,
} from '@modules/customers/utils/postal-code'
import { useMarketplaceCart } from '../context/MarketplaceCartContext'
import { marketplaceService } from '../services/marketplace.service'
import type {
  MarketplaceCustomer,
  MarketplaceOrderCreated,
} from '../types/marketplace'
import type { CustomerType } from '@shared/types/common'

interface MarketplaceCheckoutModalProps {
  isOpen: boolean
  orgId: string
  onClose: () => void
}

type CheckoutStep = 'identification' | 'register' | 'confirmation' | 'success'

export function MarketplaceCheckoutModal({
  isOpen,
  orgId,
  onClose,
}: MarketplaceCheckoutModalProps) {
  const { cart, total, clearCart } = useMarketplaceCart()

  // Fluxo de etapas
  const [step, setStep] = useState<CheckoutStep>('identification')

  // Identificação por CPF
  const [cpfInput, setCpfInput] = useState('')
  const [isSearchingCpf, setIsSearchingCpf] = useState(false)
  const [cpfError, setCpfError] = useState('')
  const [cpfNotFound, setCpfNotFound] = useState(false)
  const [selectedCustomer, setSelectedCustomer] = useState<MarketplaceCustomer | null>(null)

  // Formulário de Cadastro de Novo Cliente (reutilizando todos os campos de /orcafacil/customers/new)
  const [personType, setPersonType] = useState<CustomerType>('individual')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [postalCode, setPostalCode] = useState('')
  const [address, setAddress] = useState('')
  const [addressNumber, setAddressNumber] = useState('')
  const [customerNotes, setCustomerNotes] = useState('')
  const [isLookingUpCep, setIsLookingUpCep] = useState(false)
  const [cepError, setCepError] = useState('')
  const [registerError, setRegisterError] = useState('')
  const [isRegistering, setIsRegistering] = useState(false)

  // Confirmação e Envio da Ordem de Compra
  const [orderNotes, setOrderNotes] = useState('')
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false)
  const [orderError, setOrderError] = useState('')
  const [createdOrder, setCreatedOrder] = useState<MarketplaceOrderCreated | null>(null)

  if (!isOpen) return null

  // 1. Manipulação do CPF
  const handleCpfChange = (val: string) => {
    const formatted = formatCustomerDocument(val, 'individual')
    setCpfInput(formatted)
    setCpfError('')
    setCpfNotFound(false)
  }

  const handleSearchCpf = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    setCpfError('')
    setCpfNotFound(false)

    const clean = sanitizeCustomerDocument(cpfInput, 'individual')
    const val = validateCustomerDocument(clean, 'individual')

    if (!val.isValid) {
      setCpfError(val.error ?? CPF_INVALID_ERROR)
      return
    }

    setIsSearchingCpf(true)
    const result = await marketplaceService.checkCustomerByCpf(orgId, clean)
    setIsSearchingCpf(false)

    if (!result.success) {
      setCpfError(result.error)
      return
    }

    if (result.data.found && result.data.customer) {
      setSelectedCustomer(result.data.customer)
      setCpfNotFound(false)
    } else {
      setSelectedCustomer(null)
      setCpfNotFound(true)
    }
  }

  // 2. Transição para Cadastro
  const handleStartRegistration = () => {
    setRegisterError('')
    setCepError('')
    setStep('register')
  }

  // 3. Busca de CEP
  const handleCepChange = async (val: string) => {
    const formatted = formatPostalCode(val)
    setPostalCode(formatted)
    setCepError('')

    const clean = formatted.replace(/\D/g, '')
    if (clean.length === 8) {
      setIsLookingUpCep(true)
      try {
        const addr = await lookupPostalAddress(clean)
        setAddress(formatPostalAddress(addr))
      } catch (err: unknown) {
        setCepError(err instanceof Error ? err.message : 'CEP não encontrado.')
      } finally {
        setIsLookingUpCep(false)
      }
    }
  }

  // 4. Salvar Novo Cliente
  const handleSaveCustomer = async (e: React.FormEvent) => {
    e.preventDefault()
    setRegisterError('')

    if (!name.trim()) {
      setRegisterError('O nome completo é obrigatório.')
      return
    }

    const cleanDoc = sanitizeCustomerDocument(cpfInput, personType)
    const valDoc = validateCustomerDocument(cleanDoc, personType)
    if (!valDoc.isValid) {
      setRegisterError(valDoc.error ?? CPF_INVALID_ERROR)
      return
    }

    setIsRegistering(true)
    const result = await marketplaceService.registerCustomer(orgId, {
      name: name.trim(),
      personType,
      document: cleanDoc,
      phone: phone.trim() || null,
      email: email.trim() || null,
      postalCode: postalCode.replace(/\D/g, '') || null,
      address: address.trim() || null,
      addressNumber: addressNumber.trim() || null,
      notes: customerNotes.trim() || null,
    })
    setIsRegistering(false)

    if (!result.success) {
      setRegisterError(result.error)
      return
    }

    setSelectedCustomer(result.data)
    setStep('confirmation')
  }

  // 5. Finalizar e Criar Ordem de Compra
  const handleConfirmOrder = async () => {
    if (!selectedCustomer?.id) {
      setOrderError('Cliente não identificado para emissão da ordem.')
      return
    }

    setIsSubmittingOrder(true)
    setOrderError('')

    const itemsPayload = cart.map((item) => ({
      inventoryItemId: item.product.id,
      quantity: item.quantity,
    }))

    const result = await marketplaceService.createOrder(
      orgId,
      selectedCustomer.id,
      itemsPayload,
      orderNotes.trim() || undefined,
    )

    setIsSubmittingOrder(false)

    if (!result.success) {
      setOrderError(result.error)
      return
    }

    setCreatedOrder(result.data)
    setStep('success')
  }

  const handleFinishSuccess = () => {
    clearCart()
    onClose()
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkout-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity"
        onClick={() => {
          if (step !== 'success' && !isSubmittingOrder) onClose()
        }}
      />

      <div className="relative w-full max-w-2xl overflow-hidden rounded-3xl bg-white shadow-2xl transition-all z-10 max-h-[90vh] flex flex-col">
        {/* Header do Modal */}
        <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4 sm:py-5 bg-gradient-to-r from-gray-50 to-white">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-100 text-purple-700">
              <ShoppingBag className="h-5 w-5" />
            </div>
            <div>
              <h2 id="checkout-modal-title" className="text-base sm:text-lg font-bold text-gray-900">
                {step === 'identification' && 'Identificação do Cliente'}
                {step === 'register' && 'Cadastro de Novo Cliente'}
                {step === 'confirmation' && 'Confirmação da Ordem de Compra'}
                {step === 'success' && 'Ordem de Compra Gerada!'}
              </h2>
              <p className="text-xs text-gray-500">
                {step === 'identification' && 'Informe seu CPF para consultar ou iniciar seu pedido'}
                {step === 'register' && 'Preencha seus dados para vincular seu pedido no Direct Gest'}
                {step === 'confirmation' && 'Revise os dados antes de gerar a Ordem de Compra oficial'}
                {step === 'success' && 'Sua solicitação foi registrada com sucesso'}
              </p>
            </div>
          </div>

          {step !== 'success' && (
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmittingOrder}
              aria-label="Fechar"
              className="flex h-8 w-8 items-center justify-center rounded-full text-gray-400 hover:bg-gray-100 hover:text-gray-700 transition"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        {/* Corpo do Modal (com scroll) */}
        <div className="flex-1 overflow-y-auto p-6 sm:p-8">
          {/* ======================================================== */}
          {/* ETAPA 1: IDENTIFICAÇÃO POR CPF */}
          {/* ======================================================== */}
          {step === 'identification' && (
            <div className="space-y-6">
              <form onSubmit={handleSearchCpf} className="space-y-4">
                <div>
                  <label htmlFor="customer-cpf" className="block text-xs font-bold uppercase tracking-wider text-gray-700">
                    CPF do Cliente *
                  </label>
                  <p className="text-xs text-gray-500 mb-2">
                    Digite o CPF para verificar se você já possui cadastro no sistema.
                  </p>
                  <div className="flex gap-2">
                    <input
                      id="customer-cpf"
                      type="text"
                      value={cpfInput}
                      onChange={(e) => handleCpfChange(e.target.value)}
                      placeholder="000.000.000-00"
                      maxLength={14}
                      className="flex-1 rounded-xl border border-gray-300 px-4 py-2.5 text-sm text-gray-900 font-mono tracking-wide placeholder-gray-400 focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500/20"
                    />
                    <button
                      type="submit"
                      disabled={isSearchingCpf || !cpfInput}
                      className="flex items-center gap-2 rounded-xl bg-purple-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-purple-700 disabled:opacity-50 transition"
                    >
                      {isSearchingCpf ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Consultando...</span>
                        </>
                      ) : (
                        <>
                          <Search className="h-4 w-4" />
                          <span>Verificar</span>
                        </>
                      )}
                    </button>
                  </div>

                  {cpfError && (
                    <p className="mt-1.5 text-xs font-medium text-rose-600 flex items-center gap-1">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      {cpfError}
                    </p>
                  )}
                </div>
              </form>

              {/* CENÁRIO 1: CPF JÁ CADASTRADO */}
              {selectedCustomer && (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-5 space-y-4 animate-fade-in">
                  <div className="flex items-center gap-2 text-emerald-800 font-semibold text-sm">
                    <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                    <span>Cadastro localizado com sucesso!</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-white rounded-xl p-4 border border-emerald-100 shadow-xs">
                    <div>
                      <span className="text-gray-400 block font-medium">Nome</span>
                      <span className="font-bold text-gray-900">{selectedCustomer.name}</span>
                    </div>
                    <div>
                      <span className="text-gray-400 block font-medium">CPF</span>
                      <span className="font-mono text-gray-800">
                        {formatCustomerDocument(selectedCustomer.document, 'individual')}
                      </span>
                    </div>
                    {selectedCustomer.phone && (
                      <div>
                        <span className="text-gray-400 block font-medium">Telefone</span>
                        <span className="text-gray-800">{formatPhoneNumber(selectedCustomer.phone)}</span>
                      </div>
                    )}
                    {selectedCustomer.email && (
                      <div>
                        <span className="text-gray-400 block font-medium">E-mail</span>
                        <span className="text-gray-800">{selectedCustomer.email}</span>
                      </div>
                    )}
                    {selectedCustomer.address && (
                      <div className="sm:col-span-2">
                        <span className="text-gray-400 block font-medium">Endereço</span>
                        <span className="text-gray-800">
                          {selectedCustomer.address}
                          {selectedCustomer.addressNumber ? `, nº ${selectedCustomer.addressNumber}` : ''}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    <button
                      type="button"
                      onClick={() => setSelectedCustomer(null)}
                      className="text-xs text-gray-500 hover:text-gray-800 transition"
                    >
                      Consultar outro CPF
                    </button>
                    <button
                      type="button"
                      onClick={() => setStep('confirmation')}
                      className="flex items-center gap-2 rounded-xl bg-purple-600 px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-sm hover:bg-purple-700 transition"
                    >
                      <span>Prosseguir com o Pedido</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* CENÁRIO 2: CPF NÃO CADASTRADO */}
              {cpfNotFound && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-5 space-y-4 animate-fade-in">
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="h-5 w-5 text-amber-600 mt-0.5 shrink-0" />
                    <div>
                      <h4 className="text-sm font-bold text-amber-900">
                        Não encontramos um cadastro com esse CPF.
                      </h4>
                      <p className="mt-1 text-xs text-amber-800 leading-relaxed">
                        Deseja realizar seu cadastro agora para gerar sua Ordem de Compra? O processo leva menos de 1 minuto e mantém os itens do seu carrinho salvos.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => setCpfNotFound(false)}
                      className="text-xs text-gray-500 hover:text-gray-800 px-3 py-2"
                    >
                      Tentar outro CPF
                    </button>
                    <button
                      type="button"
                      onClick={handleStartRegistration}
                      className="flex items-center gap-2 rounded-xl bg-purple-600 px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-sm hover:bg-purple-700 transition"
                    >
                      <span>Cadastrar Novo Cliente</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ======================================================== */}
          {/* ETAPA 2: FORMULÁRIO DE CADASTRO (Reutilizando /customers/new) */}
          {/* ======================================================== */}
          {step === 'register' && (
            <form onSubmit={handleSaveCustomer} className="space-y-4">
              {registerError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>{registerError}</span>
                </div>
              )}

              {/* Tipo de Pessoa */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1.5">
                  Tipo de Cadastro
                </label>
                <div className="flex gap-4">
                  <label className="flex items-center gap-2 text-xs font-semibold text-gray-800 cursor-pointer">
                    <input
                      type="radio"
                      name="personType"
                      checked={personType === 'individual'}
                      onChange={() => setPersonType('individual')}
                      className="text-purple-600 focus:ring-purple-500"
                    />
                    <span>Pessoa Física (CPF)</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs font-semibold text-gray-800 cursor-pointer">
                    <input
                      type="radio"
                      name="personType"
                      checked={personType === 'company'}
                      onChange={() => setPersonType('company')}
                      className="text-purple-600 focus:ring-purple-500"
                    />
                    <span>Pessoa Jurídica (CNPJ)</span>
                  </label>
                </div>
              </div>

              {/* Nome e Documento */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Nome Completo / Razão Social *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ex: João da Silva"
                    className="w-full rounded-xl border border-gray-300 px-3.5 py-2 text-sm text-gray-900 focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500/20"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    CPF / CNPJ *
                  </label>
                  <input
                    type="text"
                    required
                    value={cpfInput}
                    onChange={(e) => handleCpfChange(e.target.value)}
                    placeholder="000.000.000-00"
                    className="w-full rounded-xl border border-gray-300 px-3.5 py-2 text-sm text-gray-900 font-mono focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500/20"
                  />
                </div>
              </div>

              {/* Contatos: Telefone e Email */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Telefone / WhatsApp
                  </label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(formatPhoneNumber(e.target.value))}
                    placeholder="(00) 00000-0000"
                    className="w-full rounded-xl border border-gray-300 px-3.5 py-2 text-sm text-gray-900 focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500/20"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    E-mail
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="exemplo@email.com"
                    className="w-full rounded-xl border border-gray-300 px-3.5 py-2 text-sm text-gray-900 focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500/20"
                  />
                </div>
              </div>

              {/* Endereço: CEP e Número */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    CEP (Busca automática)
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      value={postalCode}
                      onChange={(e) => void handleCepChange(e.target.value)}
                      placeholder="00000-000"
                      maxLength={9}
                      className="w-full rounded-xl border border-gray-300 px-3.5 py-2 text-sm text-gray-900 focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500/20"
                    />
                    {isLookingUpCep && (
                      <Loader2 className="absolute right-3 top-2.5 h-4 w-4 animate-spin text-purple-600" />
                    )}
                  </div>
                  {cepError && <p className="mt-1 text-[11px] text-rose-500">{cepError}</p>}
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Endereço (Rua, Bairro, Cidade)
                  </label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Logradouro, Bairro, Cidade - UF"
                    className="w-full rounded-xl border border-gray-300 px-3.5 py-2 text-sm text-gray-900 focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500/20"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Número / Complemento
                  </label>
                  <input
                    type="text"
                    value={addressNumber}
                    onChange={(e) => setAddressNumber(e.target.value)}
                    placeholder="Ex: 123, Bloco A"
                    className="w-full rounded-xl border border-gray-300 px-3.5 py-2 text-sm text-gray-900 focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500/20"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Observações de Cadastro
                  </label>
                  <input
                    type="text"
                    value={customerNotes}
                    onChange={(e) => setCustomerNotes(e.target.value)}
                    placeholder="Informações adicionais para contato"
                    className="w-full rounded-xl border border-gray-300 px-3.5 py-2 text-sm text-gray-900 focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500/20"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setStep('identification')}
                  className="flex items-center gap-1.5 text-xs font-medium text-gray-500 hover:text-gray-900"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Voltar para consulta
                </button>

                <button
                  type="submit"
                  disabled={isRegistering}
                  className="flex items-center gap-2 rounded-xl bg-purple-600 px-6 py-2.5 text-xs sm:text-sm font-bold text-white shadow-sm hover:bg-purple-700 disabled:opacity-50 transition"
                >
                  {isRegistering ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Salvando cadastro...</span>
                    </>
                  ) : (
                    <>
                      <Check className="h-4 w-4" />
                      <span>Salvar e Prosseguir</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}

          {/* ======================================================== */}
          {/* ETAPA 3: CONFIRMAÇÃO DA ORDEM DE COMPRA */}
          {/* ======================================================== */}
          {step === 'confirmation' && selectedCustomer && (
            <div className="space-y-6">
              {orderError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800 flex items-start gap-2.5">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />
                  <div>
                    <strong className="block font-semibold">Não foi possível concluir o pedido:</strong>
                    <span>{orderError}</span>
                  </div>
                </div>
              )}

              {/* Resumo do Cliente Vinculado */}
              <div className="rounded-2xl border border-gray-200 bg-gray-50/70 p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-gray-500">
                    Cliente Vinculado
                  </span>
                  <button
                    type="button"
                    onClick={() => setStep('identification')}
                    className="text-xs text-purple-600 font-semibold hover:underline"
                  >
                    Alterar
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-gray-400">Nome:</span>{' '}
                    <strong className="text-gray-900">{selectedCustomer.name}</strong>
                  </div>
                  <div>
                    <span className="text-gray-400">CPF:</span>{' '}
                    <span className="font-mono text-gray-900">
                      {formatCustomerDocument(selectedCustomer.document, 'individual')}
                    </span>
                  </div>
                  {selectedCustomer.phone && (
                    <div>
                      <span className="text-gray-400">Contato:</span>{' '}
                      <span className="text-gray-800">{formatPhoneNumber(selectedCustomer.phone)}</span>
                    </div>
                  )}
                  {selectedCustomer.email && (
                    <div>
                      <span className="text-gray-400">E-mail:</span>{' '}
                      <span className="text-gray-800">{selectedCustomer.email}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Tabela de Produtos Solicitados */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">
                  Produtos da Ordem ({cart.length})
                </h4>
                <div className="overflow-hidden rounded-2xl border border-gray-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-gray-50 text-gray-500 border-b border-gray-200">
                      <tr>
                        <th className="py-2.5 px-3 font-semibold">Produto</th>
                        <th className="py-2.5 px-3 font-semibold text-center">Qtd</th>
                        <th className="py-2.5 px-3 font-semibold text-right">Unitário</th>
                        <th className="py-2.5 px-3 font-semibold text-right">Subtotal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {cart.map(({ product, quantity }) => (
                        <tr key={product.id}>
                          <td className="py-2.5 px-3 font-medium text-gray-900">
                            {product.name}
                          </td>
                          <td className="py-2.5 px-3 text-center text-gray-700">
                            {quantity} {product.unit || 'un'}
                          </td>
                          <td className="py-2.5 px-3 text-right text-gray-600">
                            {formatCurrency(Number(product.unitPrice || 0))}
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold text-gray-900">
                            {formatCurrency(quantity * Number(product.unitPrice || 0))}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-purple-50/50 border-t border-gray-200 text-sm">
                      <tr>
                        <td colSpan={3} className="py-3 px-3 font-bold text-gray-800 text-right">
                          Valor Total da Ordem:
                        </td>
                        <td className="py-3 px-3 font-black text-purple-700 text-right">
                          {formatCurrency(total)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>

              {/* Observações da Ordem */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Observações para a empresa (opcional)
                </label>
                <textarea
                  rows={2}
                  value={orderNotes}
                  onChange={(e) => setOrderNotes(e.target.value)}
                  placeholder="Informações adicionais para entrega, horário preferencial, etc."
                  className="w-full rounded-xl border border-gray-300 p-3 text-xs text-gray-900 focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500/20"
                />
              </div>

              {/* Informação sobre o fluxo */}
              <div className="rounded-xl bg-blue-50/80 p-3 text-xs text-blue-900 leading-relaxed border border-blue-100">
                📌 <strong>Status Inicial:</strong> O pedido será registrado no sistema Direct Gest com o status <em>Aguardando análise</em>. A empresa entrará em contato para validação de entrega e pagamento. O estoque não sofrerá baixa definitiva até a conclusão comercial.
              </div>

              {/* Botões de Ação */}
              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep('identification')}
                  disabled={isSubmittingOrder}
                  className="text-xs font-medium text-gray-500 hover:text-gray-900"
                >
                  Voltar
                </button>

                <button
                  type="button"
                  onClick={handleConfirmOrder}
                  disabled={isSubmittingOrder || cart.length === 0}
                  className="flex items-center gap-2 rounded-xl bg-purple-600 px-6 py-3 text-sm font-bold text-white shadow-md shadow-purple-500/20 hover:bg-purple-700 disabled:opacity-50 transition"
                >
                  {isSubmittingOrder ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Validando estoque e gerando ordem...</span>
                    </>
                  ) : (
                    <>
                      <Check className="h-4 w-4" />
                      <span>Confirmar e Gerar Ordem de Compra</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* ======================================================== */}
          {/* ETAPA 4: SUCESSO (Ordem de Compra Gerada) */}
          {/* ======================================================== */}
          {step === 'success' && createdOrder && (
            <div className="text-center space-y-6 py-4 animate-fade-in">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 shadow-md">
                <CheckCircle2 className="h-10 w-10 stroke-[2.5]" />
              </div>

              <div>
                <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                  {createdOrder.statusLabel}
                </span>
                <h3 className="text-2xl font-black text-gray-900 mt-2">
                  Ordem de Compra Registrada!
                </h3>
                <p className="mt-1 text-xs text-gray-500">
                  Identificador da Ordem:{' '}
                  <strong className="font-mono text-purple-700 font-bold">{createdOrder.quoteNumber}</strong>
                </p>
              </div>

              <div className="rounded-2xl border border-gray-200 bg-gray-50 p-5 text-left text-xs space-y-3">
                <div className="flex justify-between border-b border-gray-200 pb-2">
                  <span className="text-gray-500">Cliente Solicitante:</span>
                  <strong className="text-gray-900">{createdOrder.customerName}</strong>
                </div>
                <div className="flex justify-between border-b border-gray-200 pb-2">
                  <span className="text-gray-500">CPF:</span>
                  <span className="font-mono text-gray-800">{formatCustomerDocument(createdOrder.customerDocument, 'individual')}</span>
                </div>
                <div className="flex justify-between border-b border-gray-200 pb-2">
                  <span className="text-gray-500">Data e Horário:</span>
                  <span className="text-gray-800">{new Date(createdOrder.createdAt).toLocaleString('pt-BR')}</span>
                </div>
                <div className="flex justify-between text-sm pt-1">
                  <span className="font-bold text-gray-700">Valor Total da Ordem:</span>
                  <span className="font-black text-purple-700">{formatCurrency(Number(createdOrder.total))}</span>
                </div>
              </div>

              <p className="text-xs text-gray-500 max-w-md mx-auto leading-relaxed">
                Nenhuma cobrança imediata foi efetuada. Nossa equipe já recebeu sua ordem no sistema e fará o processamento comercial em breve.
              </p>

              <button
                type="button"
                onClick={handleFinishSuccess}
                className="w-full rounded-xl bg-purple-600 py-3.5 px-4 text-sm font-bold text-white shadow-md hover:bg-purple-700 transition"
              >
                Voltar à Loja Virtual
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
