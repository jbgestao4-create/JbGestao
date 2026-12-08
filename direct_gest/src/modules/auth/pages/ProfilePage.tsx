import { useState, useEffect, useRef, type SyntheticEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Check, X, CheckCircle2, Trash2 } from 'lucide-react'
import { useAuth } from '@modules/auth/context/AuthContext'
import { authService } from '../services/auth.service'
import { termsAcceptanceService } from '@shared/services/terms-acceptance.service'
import { Card, CardContent, CardHeader } from '@shared/components/ui/Card'
import { Button } from '@shared/components/ui/Button'
import { Input } from '@shared/components/ui/Input'
import type { FontSizePreference } from '../context/AuthContext'
import { validatePasswordStrength } from '@shared/utils/password-validator'

function PasswordRequirementsChecklist({ password }: { password: string }) {
  const result = validatePasswordStrength(password)
  const items = [
    { label: 'Mínimo de 8 caracteres', ok: result.hasMinLength },
    { label: 'Pelo menos uma letra maiúscula (A-Z)', ok: result.hasUpperCase },
    { label: 'Pelo menos uma letra minúscula (a-z)', ok: result.hasLowerCase },
    { label: 'Pelo menos um número (0-9)', ok: result.hasNumber },
    { label: 'Pelo menos um caractere especial (!@#$%...)', ok: result.hasSpecialChar },
  ]

  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 p-3 text-xs space-y-1.5">
      <p className="font-semibold text-slate-700 dark:text-slate-300">A senha deve conter:</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[11px]">
        {items.map((it, idx) => (
          <div
            key={idx}
            className={`flex items-center gap-1.5 ${
              it.ok ? 'text-emerald-600 dark:text-emerald-400 font-medium' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {it.ok ? (
              <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <X className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            )}
            <span>{it.label}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

const FONT_SIZE_OPTIONS: { value: FontSizePreference; label: string; sample: string }[] = [
  { value: 'small', label: 'Pequena', sample: 'A' },
  { value: 'medium', label: 'Padrão', sample: 'A' },
  { value: 'large', label: 'Grande', sample: 'A' },
]

export function ProfilePage() {
  const navigate = useNavigate()
  const {
    user,
    profile,
    mustChangePassword,
    fontSizePreference,
    setFontSizePreference,
    refreshProfile,
    refreshUser,
  } = useAuth()
  const avatarInputRef = useRef<HTMLInputElement>(null)
  const [avatarFile, setAvatarFile] = useState<File | null>(null)
  const [avatarMessage, setAvatarMessage] = useState('')
  const [avatarError, setAvatarError] = useState('')
  const [isAvatarLoading, setIsAvatarLoading] = useState(false)
  const [isRemovingAvatar, setIsRemovingAvatar] = useState(false)
  const [isSuccessForcedChange, setIsSuccessForcedChange] = useState(false)
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [acceptedFirstAccessTerms, setAcceptedFirstAccessTerms] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(false)

  // Estados para edição dos dados da conta (Nome, E-mail, Telefone)
  const [accountDisplayName, setAccountDisplayName] = useState(profile?.displayName || '')
  const [accountEmail, setAccountEmail] = useState(user?.email || '')
  const [accountPhone, setAccountPhone] = useState(profile?.phone || '')
  const [isSavingAccount, setIsSavingAccount] = useState(false)
  const [accountMessage, setAccountMessage] = useState('')
  const [accountError, setAccountError] = useState('')

  useEffect(() => {
    if (profile?.displayName) {
      setAccountDisplayName(profile.displayName)
    }
  }, [profile?.displayName])

  useEffect(() => {
    if (user?.email) {
      setAccountEmail(user.email)
    }
  }, [user?.email])

  useEffect(() => {
    if (profile?.phone) {
      setAccountPhone(profile.phone)
    }
  }, [profile?.phone])

  const handleUpdateAccount = async (e: SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!user) return

    setAccountError('')
    setAccountMessage('')
    setIsSavingAccount(true)

    const result = await authService.updateAccountData({
      userId: user.id,
      displayName: accountDisplayName,
      email: accountEmail,
      phone: accountPhone,
    })

    if (result.success) {
      setAccountMessage('Dados da conta atualizados com sucesso!')
      await refreshProfile()
      await refreshUser()
    } else {
      setAccountError(result.error)
    }

    setIsSavingAccount(false)
  }

  const handleUpdateAvatar = async () => {
    if (!user || !avatarFile) return

    setAvatarError('')
    setAvatarMessage('')
    setIsAvatarLoading(true)

    const result = await authService.updateAvatar(user.id, avatarFile)
    if (result.success) {
      await refreshProfile()
      setAvatarFile(null)
      if (avatarInputRef.current) {
        avatarInputRef.current.value = ''
      }
      setAvatarMessage('Foto do perfil atualizada com sucesso.')
    } else {
      setAvatarError(result.error)
    }

    setIsAvatarLoading(false)
  }

  const handleRemoveAvatar = async () => {
    if (!user) return

    setAvatarError('')
    setAvatarMessage('')
    setIsRemovingAvatar(true)

    const result = await authService.removeAvatar(user.id)
    if (result.success) {
      await refreshProfile()
      setAvatarFile(null)
      if (avatarInputRef.current) {
        avatarInputRef.current.value = ''
      }
      setAvatarMessage('Foto do perfil removida. A logo padrão do Direct Gest foi restaurada.')
    } else {
      setAvatarError(result.error)
    }

    setIsRemovingAvatar(false)
  }

  const handleUpdatePassword = async (e: SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault()
    setError('')
    setMessage('')

    const strength = validatePasswordStrength(newPassword)
    if (!strength.isValid) {
      setError(
        'A senha deve ter no mínimo 8 caracteres, contendo pelo menos uma letra maiúscula, uma minúscula, um número e um caractere especial.'
      )
      return
    }

    if (mustChangePassword && (newPassword === '12345678' || newPassword === '00000000')) {
      setError('A nova senha não pode ser igual à senha temporária inicial.')
      return
    }

    if (newPassword !== confirmPassword) {
      setError('As senhas não coincidem.')
      return
    }

    if (mustChangePassword && !acceptedFirstAccessTerms) {
      setError('Você precisa marcar que leu e concorda com os Termos de Uso e a Política de Privacidade para concluir o primeiro acesso.')
      return
    }

    setIsLoading(true)
    const res = mustChangePassword
      ? await authService.completeForcedPasswordChange(newPassword)
      : await authService.updatePassword(newPassword)

    if (res.success) {
      if (mustChangePassword) {
        await termsAcceptanceService.recordAcceptance(user?.email, true)
        // Desloga o usuário e exibe tela de sucesso para que efetue um novo login limpo
        setIsSuccessForcedChange(true)
        setIsLoading(false)
        try {
          await authService.signOut()
        } catch {
          // Ignora
        }
        return
      }
      setMessage('Senha atualizada com sucesso!')
      setNewPassword('')
      setConfirmPassword('')
    } else {
      setError(res.error)
    }

    setIsLoading(false)
  }

  if (isSuccessForcedChange) {
    return (
      <div className="mx-auto flex min-h-[70vh] max-w-lg items-center px-4">
        <Card className="w-full border-emerald-300 bg-white shadow-xl text-center p-6 sm:p-8 space-y-4">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 shadow-xs">
            <CheckCircle2 className="h-9 w-9" />
          </div>
          <h2 className="text-2xl font-bold text-gray-900 tracking-tight">
            Senha alterada com sucesso!
          </h2>
          <p className="text-sm text-gray-600 leading-relaxed max-w-md mx-auto">
            Sua nova senha foi registrada com segurança. Por favor, acesse o sistema utilizando o seu e-mail e a nova senha que você acabou de cadastrar.
          </p>
          <div className="pt-3">
            <Button
              type="button"
              onClick={() => navigate('/login', { replace: true })}
              className="w-full h-11 bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
            >
              Ir para a Tela de Login
            </Button>
          </div>
        </Card>
      </div>
    )
  }

  if (mustChangePassword) {
    return (
      <div className="mx-auto flex min-h-[70vh] max-w-lg items-center">
        <Card className="w-full border-amber-300">
          <CardHeader>
            <div className="min-w-0 flex-1 space-y-2">
              <h1 className="text-xl font-bold text-gray-900">Crie uma nova senha</h1>
              <p className="text-sm text-gray-600">
                Sua senha foi redefinida. Para continuar usando o sistema, substitua a senha
                temporária por uma senha pessoal com pelo menos 8 caracteres.
              </p>
            </div>
          </CardHeader>
          <CardContent>
            {error && (
              <div role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-xs text-red-700">
                {error}
              </div>
            )}
            <form
              onSubmit={(event) => {
                void handleUpdatePassword(event)
              }}
              className="space-y-4"
            >
              <Input
                label="Nova senha"
                type="password"
                placeholder="Ex: SenhaForte@2026"
                autoComplete="new-password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.currentTarget.value)}
                required
              />
              <PasswordRequirementsChecklist password={newPassword} />
              <Input
                label="Confirmar nova senha"
                type="password"
                placeholder="Digite novamente a nova senha"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.currentTarget.value)}
                required
              />
              <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={acceptedFirstAccessTerms}
                  onChange={(e) => setAcceptedFirstAccessTerms(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 accent-blue-600"
                  required
                />
                <span className="leading-relaxed">
                  Li e concordo com os{' '}
                  <Link
                    to="/politica-de-privacidade?tab=terms"
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold text-blue-600 hover:underline"
                  >
                    Termos de Uso
                  </Link>{' '}
                  e a{' '}
                  <Link
                    to="/politica-de-privacidade"
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold text-blue-600 hover:underline"
                  >
                    Política de Privacidade
                  </Link>{' '}
                  (confirmação ativa de primeiro acesso com registro de data, hora e IP).
                </span>
              </label>
              <Button type="submit" isLoading={isLoading} className="w-full">
                Salvar nova senha e continuar
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Meu Perfil</h1>
        <p className="text-sm text-gray-500">Gerencie suas informações de acesso e credenciais</p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-gray-900">Dados da Conta</h2>
              <p className="text-xs text-gray-500">
                Altere seu nome de exibição, e-mail de acesso e telefone de contato.
              </p>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {accountError && (
            <div role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-xs text-red-700">
              {accountError}
            </div>
          )}
          {accountMessage && (
            <div role="status" className="mb-4 rounded-lg bg-emerald-50 p-3 text-xs text-emerald-700">
              {accountMessage}
            </div>
          )}
          <form onSubmit={handleUpdateAccount} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Nome de Exibição"
                type="text"
                placeholder="Ex: Administrador"
                value={accountDisplayName}
                onChange={(e) => setAccountDisplayName(e.currentTarget.value)}
                required
              />
              <Input
                label="E-mail de Acesso"
                type="email"
                placeholder="Ex: adm@adm.com"
                value={accountEmail}
                onChange={(e) => setAccountEmail(e.currentTarget.value)}
                required
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Telefone / WhatsApp (opcional)"
                type="tel"
                placeholder="Ex: (11) 99999-9999"
                value={accountPhone}
                onChange={(e) => setAccountPhone(e.currentTarget.value)}
              />
            </div>
            <div className="flex justify-end pt-2">
              <Button type="submit" isLoading={isSavingAccount}>
                Salvar alterações da conta
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <h2 className="text-sm font-semibold text-gray-900">Foto do Perfil</h2>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <span className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-white shadow-2xs">
              {profile?.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt={`Foto de ${profile.displayName || 'perfil'}`}
                  className="h-full w-full object-cover"
                />
              ) : (
                <img
                  src="/directgest-mark.png"
                  alt="Direct Gest"
                  className="h-full w-full object-contain p-2"
                />
              )}
            </span>
            <div className="space-y-3">
              <p className="text-sm text-gray-600">
                Escolha uma imagem JPG, PNG ou WEBP de até 5 MB. Ela será exibida no avatar do seu
                perfil.
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <Input
                  ref={avatarInputRef}
                  label="Selecionar foto"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="h-auto max-w-xs cursor-pointer file:mr-3 file:rounded-md file:border-0 file:bg-blue-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-blue-700"
                  onChange={(event) => {
                    setAvatarFile(event.currentTarget.files?.[0] ?? null)
                    setAvatarError('')
                    setAvatarMessage('')
                  }}
                />
                <Button
                  type="button"
                  onClick={() => {
                    void handleUpdateAvatar()
                  }}
                  disabled={!avatarFile || isRemovingAvatar}
                  isLoading={isAvatarLoading}
                >
                  Salvar foto
                </Button>
                {profile?.avatarUrl && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      void handleRemoveAvatar()
                    }}
                    disabled={isAvatarLoading}
                    isLoading={isRemovingAvatar}
                    className="border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700 dark:border-red-900/50 dark:text-red-400 dark:hover:bg-red-950/40"
                  >
                    <Trash2 className="h-4 w-4" />
                    Remover foto
                  </Button>
                )}
              </div>
              {avatarError && (
                <p role="alert" className="text-sm text-red-600">
                  {avatarError}
                </p>
              )}
              {avatarMessage && (
                <p role="status" className="text-sm text-green-700">
                  {avatarMessage}
                </p>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <h2 className="text-sm font-semibold text-gray-900">Preferências de Exibição</h2>
        </CardHeader>
        <CardContent>
          <fieldset>
            <legend className="text-sm font-medium text-gray-800">Tamanho da fonte</legend>
            <p className="mt-1 text-xs text-gray-500">
              Ajuste o tamanho dos textos da plataforma. A alteração é aplicada imediatamente.
            </p>
            <div className="mt-4 grid grid-cols-3 gap-2" role="group" aria-label="Tamanho da fonte">
              {FONT_SIZE_OPTIONS.map((option) => {
                const isSelected = fontSizePreference === option.value

                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => {
                      setFontSizePreference(option.value)
                    }}
                    className={`flex min-h-12 items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50 text-blue-800'
                        : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={
                        option.value === 'small'
                          ? 'text-xs'
                          : option.value === 'large'
                            ? 'text-lg'
                            : 'text-base'
                      }
                    >
                      {option.sample}
                    </span>
                    {option.label}
                  </button>
                )
              })}
            </div>
          </fieldset>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <h2 className="text-sm font-semibold text-gray-900">Alterar Senha</h2>
        </CardHeader>
        <CardContent>
          {error && (
            <div className="mb-4 p-3 bg-red-50 text-red-700 text-xs rounded-lg">{error}</div>
          )}
          {message && (
            <div className="mb-4 p-3 bg-green-50 text-green-700 text-xs rounded-lg">{message}</div>
          )}

          <form
            onSubmit={(e) => {
              void handleUpdatePassword(e)
            }}
            className="space-y-4"
          >
            <Input
              label="Nova Senha"
              type="password"
              placeholder="Ex: SenhaForte@2026"
              value={newPassword}
              onChange={(e) => {
                setNewPassword(e.target.value)
              }}
              required
            />
            <PasswordRequirementsChecklist password={newPassword} />
            <Input
              label="Confirmar Nova Senha"
              type="password"
              placeholder="Repita a nova senha"
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value)
              }}
              required
            />
            <Button type="submit" isLoading={isLoading}>
              Salvar Nova Senha
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
