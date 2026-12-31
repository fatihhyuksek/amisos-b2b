// K-90: Admin > Entegrasyonlar (/yonetim/entegrasyonlar). Anahtarlar yalnızca yazılır; sunucu geri göndermez.
import { useState, type FormEvent, type ReactNode } from 'react'
import {
  ApiError,
  disconnectIntegration,
  fetchIntegrations,
  saveBizimhesapToken,
  saveEmailSettings,
  setIntegrationEnabled,
  testEmailSettings,
  type IntegrationKey,
  type Integrations,
  type IntegrationState,
} from '../api'
import { Link } from '../Link'
import { ErrorAlert } from '../ui/catalog'
import { Alert, Badge, Button, Checkbox, Field, Modal, PasswordInput } from '../ui/components'
import { AdminLayout } from './AdminLayout'
import { Panel, SkeletonRows } from './kit'
import { formatDateTime } from './time'
import { useLoad } from './useLoad'

export function IntegrationsPage() {
  const { state, reload } = useLoad(fetchIntegrations, 'integrations')
  return (
    <AdminLayout title="Entegrasyonlar">
      {state.status === 'loading' && <SkeletonRows rows={5} />}
      {state.status === 'error' && <ErrorAlert onRetry={reload}>Entegrasyonlar alınamadı.</ErrorAlert>}
      {state.status === 'ready' && <Cards initial={state.data} />}
    </AdminLayout>
  )
}

function Cards({ initial }: { initial: Integrations }) {
  const [data, setData] = useState(initial)
  return (
    <div className="adm-stack">
      <p className="muted">
        Dış hizmet bağlantılarını buradan yönetin. Girdiğiniz anahtarlar şifreli saklanır ve bir daha gösterilmez.
      </p>
      <BizimhesapCard state={data.bizimhesap} onChange={setData} />
      <EmailCard state={data.email} onChange={setData} />
    </div>
  )
}

/** Kaydet/dene/aç-kapa işlemlerinin ortak durumu. */
function useAction(onChange: (next: Integrations) => void) {
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<string | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  async function run(work: () => Promise<Integrations>, message: string): Promise<boolean> {
    setBusy(true)
    setDone(null)
    setErrors({})
    try {
      onChange(await work())
      setDone(message)
      return true
    } catch (e) {
      setErrors(
        e instanceof ApiError && e.fields ? e.fields : { _: 'İşlem tamamlanamadı. Lütfen tekrar deneyin.' },
      )
      // Başarısız deneme de kaydedilir; rozet güncellensin.
      await fetchIntegrations().then(onChange, () => {})
      return false
    } finally {
      setBusy(false)
    }
  }
  return { busy, done, errors, run }
}
type Action = ReturnType<typeof useAction>

function StateBadge({ state }: { state: IntegrationState }) {
  if (state.needsReentry) return <Badge tone="danger">Anahtar yeniden girilmeli</Badge>
  if (!state.source) return <Badge>Bağlı değil</Badge>
  if (!state.enabled) return <Badge tone="warning">Kapalı</Badge>
  if (state.lastRun && !state.lastRun.ok) return <Badge tone="danger">Son işlem başarısız</Badge>
  return state.lastRun ? <Badge tone="success">Çalışıyor</Badge> : <Badge tone="info">Denenmedi</Badge>
}

function Card({
  name,
  title,
  description,
  offWarning,
  state,
  action,
  children,
}: {
  name: IntegrationKey
  title: string
  description: string
  offWarning: string
  state: IntegrationState
  action: Action
  children: ReactNode
}) {
  const { busy, done, errors, run } = action
  const [confirm, setConfirm] = useState<'off' | 'remove' | null>(null)
  const toggle = (enabled: boolean) =>
    run(() => setIntegrationEnabled(name, enabled), enabled ? 'Bağlantı açıldı.' : 'Bağlantı kapatıldı.')
  return (
    <Panel title={title} action={<StateBadge state={state} />}>
      <p>{description}</p>
      {done && <Alert>{done}</Alert>}
      {errors._ && <Alert tone="danger">{errors._}</Alert>}
      {state.source === 'env' && (
        <p className="muted">Şu an sunucu (Render) ayarı kullanılıyor. Buradan kaydederseniz bu sayfadaki geçerli olur.</p>
      )}
      {state.lastRun && (
        <p className="muted">
          Son işlem: {formatDateTime(state.lastRun.at)}. {state.lastRun.message}
        </p>
      )}
      {(state.source || !state.enabled) && (
        <Checkbox
          id={`int-${name}-on`}
          checked={state.enabled}
          onChange={(on) => {
            if (busy) return
            if (on) void toggle(true)
            else setConfirm('off')
          }}
        >
          Bağlantı açık
        </Checkbox>
      )}
      {children}
      {(state.source === 'panel' || state.needsReentry) && (
        <Button variant="ghost" size="sm" icon="trash" disabled={busy} onClick={() => setConfirm('remove')}>
          Kayıtlı anahtarı sil
        </Button>
      )}
      {confirm && (
        <Modal
          onClose={() => setConfirm(null)}
          title={confirm === 'off' ? `${title} kapatılsın mı?` : 'Kayıtlı anahtar silinsin mi?'}
        >
          <p>{offWarning}</p>
          <div className="ui-modal__actions">
            <Button variant="secondary" onClick={() => setConfirm(null)}>
              Vazgeç
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                const kind = confirm
                setConfirm(null)
                if (kind === 'off') void toggle(false)
                else void run(() => disconnectIntegration(name), 'Kayıtlı anahtar silindi.')
              }}
            >
              {confirm === 'off' ? 'Kapat' : 'Sil'}
            </Button>
          </div>
        </Modal>
      )}
    </Panel>
  )
}

function BizimhesapCard({ state, onChange }: { state: IntegrationState; onChange: (n: Integrations) => void }) {
  const action = useAction(onChange)
  const [token, setToken] = useState('')
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (await action.run(() => saveBizimhesapToken(token), 'Anahtar kaydedildi. Şimdi bağlantıyı sınayın.')) setToken('')
  }
  return (
    <Card
      name="bizimhesap"
      title="BizimHesap"
      description="Ürünlerin stok durumunu BizimHesap’tan okur. Sipariş veya fatura göndermez."
      offWarning="Stoklar BizimHesap’tan güncellenmez; ürünlerdeki son durum olduğu gibi kalır."
      state={state}
      action={action}
    >
      <form className="adm-stack" onSubmit={submit} noValidate>
        <Field
          label={state.source === 'panel' ? 'Yeni API anahtarı' : 'API anahtarı (token)'}
          htmlFor="bh-token"
          help="BizimHesap hesabınıza ait anahtar. Bulamazsanız BizimHesap desteğinden isteyin."
          error={action.errors.token}
        >
          <PasswordInput
            id="bh-token"
            autoComplete="off"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            invalid={Boolean(action.errors.token)}
          />
        </Field>
        <div className="int-actions">
          <Button type="submit" disabled={action.busy || !token.trim()}>
            Anahtarı kaydet
          </Button>
          {state.source && state.enabled && <Link to="/yonetim/bizimhesap">Bağlantıyı sına ve stokları güncelle</Link>}
        </div>
      </form>
    </Card>
  )
}

function EmailCard({ state, onChange }: { state: Integrations['email']; onChange: (n: Integrations) => void }) {
  const action = useAction(onChange)
  const [form, setForm] = useState({ ...state.config, port: String(state.config.port) })
  const [pass, setPass] = useState('')
  const { errors, busy } = action
  const input = (key: 'host' | 'user' | 'fromEmail', type = 'text') => ({
    id: `mail-${key}`,
    className: 'ui-input',
    type,
    autoComplete: 'off',
    value: form[key],
    onChange: (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value }),
    'aria-invalid': errors[key] ? true : undefined,
  })
  async function submit(e: FormEvent) {
    e.preventDefault()
    const body = { ...form, port: Number(form.port), ...(pass.trim() ? { pass } : {}) }
    if (await action.run(() => saveEmailSettings(body), 'E-posta ayarları kaydedildi. Şimdi deneme e-postası gönderin.'))
      setPass('')
  }
  return (
    <Card
      name="email"
      title="E-posta (Brevo)"
      description="Bayi davetleri, şifre sıfırlama ve sipariş bildirimleri bu hesaptan gider."
      offWarning="Davet, şifre sıfırlama ve sipariş e-postaları gitmez. Yeni bayiler hesabını açamaz."
      state={state}
      action={action}
    >
      <form className="adm-stack" onSubmit={submit} noValidate>
        <div className="int-grid">
          <Field
            label="Gönderen e-posta"
            htmlFor="mail-fromEmail"
            help="Brevo’da Senders bölümünde doğrulanmış olmalı."
            error={errors.fromEmail}
          >
            <input {...input('fromEmail', 'email')} />
          </Field>
          <Field label="SMTP kullanıcı adı" htmlFor="mail-user" help="Brevo’da SMTP & API bölümündeki login." error={errors.user}>
            <input {...input('user')} />
          </Field>
          <Field
            label="SMTP anahtarı"
            htmlFor="mail-pass"
            help={state.source === 'panel' ? 'Kayıtlı. Değiştirmeyecekseniz boş bırakın.' : 'Brevo’da SMTP & API bölümünden alınır.'}
            error={errors.pass}
          >
            <PasswordInput
              id="mail-pass"
              autoComplete="new-password"
              value={pass}
              onChange={(e) => setPass(e.target.value)}
              invalid={Boolean(errors.pass)}
            />
          </Field>
          <Field label="Sunucu" htmlFor="mail-host" error={errors.host}>
            <input {...input('host')} />
          </Field>
          <Field label="Port" htmlFor="mail-port" help="Ücretsiz Render planında yalnızca 2525 çalışır." error={errors.port}>
            <select
              id="mail-port"
              className="ui-input"
              value={form.port}
              onChange={(e) => setForm({ ...form, port: e.target.value })}
            >
              {['2525', '587', '465'].map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </Field>
        </div>
        <div className="int-actions">
          <Button type="submit" disabled={busy}>
            Kaydet
          </Button>
          <Button
            variant="secondary"
            disabled={busy || !state.source || !state.enabled}
            onClick={() => action.run(testEmailSettings, 'Deneme e-postası yönetici adresinize gönderildi.')}
          >
            {busy ? 'Bekleyin…' : 'Bana deneme e-postası gönder'}
          </Button>
        </div>
      </form>
    </Card>
  )
}
