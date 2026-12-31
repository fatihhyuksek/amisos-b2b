// K-89: Admin > BizimHesap (/yonetim/bizimhesap). Bağlantıyı sınar, stokları günceller. BizimHesap'a veri göndermez.
import { useState } from 'react'
import {
  ApiError,
  checkBizimhesap,
  fetchBizimhesap,
  saveBizimhesap,
  syncBizimhesap,
  type BizimhesapCheck,
  type BizimhesapStatus,
} from '../api'
import { ErrorAlert } from '../ui/catalog'
import { Alert, Button, Checkbox } from '../ui/components'
import { AdminLayout } from './AdminLayout'
import { Panel, SkeletonRows } from './kit'
import { formatDateTime } from './time'
import { useLoad } from './useLoad'

const messageOf = (e: unknown) =>
  (e instanceof ApiError && e.fields?._) || 'İşlem tamamlanamadı. Lütfen tekrar deneyin.'

export function BizimhesapPage() {
  const { state, reload } = useLoad(fetchBizimhesap, 'bizimhesap')
  return (
    <AdminLayout title="BizimHesap">
      {state.status === 'loading' && <SkeletonRows rows={4} />}
      {state.status === 'error' && <ErrorAlert onRetry={reload}>BizimHesap durumu alınamadı.</ErrorAlert>}
      {state.status === 'ready' &&
        (state.data.configured ? <Connection initial={state.data} /> : <NotConfigured />)}
    </AdminLayout>
  )
}

function NotConfigured() {
  return (
    <div className="adm-stack">
      <Alert tone="warning">BizimHesap bağlantısı kapalı: anahtar girilmemiş.</Alert>
      <Panel title="Nasıl bağlanır?">
        <ol>
          <li>BizimHesap’tan hesabınıza ait API anahtarını (token) alın.</li>
          <li>
            Render’da siteyi açıp <strong>Environment</strong> bölümüne <code>BIZIMHESAP_TOKEN</code> adıyla ekleyin
            ve kaydedin.
          </li>
          <li>Site yeniden açılınca bu sayfaya dönüp bağlantıyı sınayın.</li>
        </ol>
        <p className="muted">Anahtarı kimseyle paylaşmayın. Bu sayfada hiçbir zaman gösterilmez.</p>
      </Panel>
    </div>
  )
}

function Connection({ initial }: { initial: BizimhesapStatus }) {
  const [status, setStatus] = useState(initial)
  const [check, setCheck] = useState<BizimhesapCheck | null>(null)
  const [busy, setBusy] = useState<'check' | 'sync' | 'save' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [confirmText, setConfirmText] = useState<string | null>(null)
  const { settings, lastRun } = status

  async function run(kind: 'check' | 'sync' | 'save', work: () => Promise<void>) {
    setBusy(kind)
    setError(null)
    setConfirmText(null)
    try {
      await work()
    } catch (e) {
      if (e instanceof ApiError && e.code === 'CONFIRM_REQUIRED') setConfirmText(messageOf(e))
      else setError(messageOf(e))
    } finally {
      setBusy(null)
    }
  }
  const test = () => run('check', async () => setCheck(await checkBizimhesap()))
  const sync = (confirm: boolean) =>
    run('sync', async () => {
      try {
        await syncBizimhesap(confirm)
        setCheck(null)
      } finally {
        setStatus(await fetchBizimhesap())
      }
    })
  const save = (next: BizimhesapStatus['settings']) =>
    run('save', async () => {
      const depotChanged = next.warehouseIds.join() !== settings.warehouseIds.join()
      setStatus(await saveBizimhesap(next))
      // Sayılar eski depo seçimine göreydi; yeniden sınanır.
      if (depotChanged) setCheck(await checkBizimhesap())
    })
  const toggle = (id: string, on: boolean) =>
    save({
      ...settings,
      warehouseIds: on ? [...settings.warehouseIds, id] : settings.warehouseIds.filter((w) => w !== id),
    })

  return (
    <div className="adm-stack">
      <p className="muted">
        Stok bilgisi BizimHesap’tan okunur ve ürünlerde yalnızca Var / Yok olarak güncellenir. Fiyatlar değişmez,
        BizimHesap’a hiçbir şey gönderilmez.
      </p>
      {error && <Alert tone="danger">{error}</Alert>}
      {confirmText && (
        <Alert tone="warning">
          <p>{confirmText}</p>
          <Button size="sm" disabled={busy !== null} onClick={() => sync(true)}>
            Onayla ve güncelle
          </Button>
        </Alert>
      )}

      <Panel
        title="Bağlantı"
        action={
          <Button variant="secondary" size="sm" disabled={busy !== null} onClick={test}>
            {busy === 'check' ? 'Sınanıyor…' : 'Bağlantıyı sına'}
          </Button>
        }
      >
        {lastRun ? (
          <p>
            <strong>Son güncelleme {lastRun.ok ? 'başarılı' : 'başarısız'}:</strong> {formatDateTime(lastRun.at)}
            {lastRun.auto ? ' (otomatik)' : ''}. {lastRun.message}
          </p>
        ) : (
          <p>Stoklar henüz BizimHesap’tan güncellenmedi. Önce bağlantıyı sınayın; sınama hiçbir şeyi değiştirmez.</p>
        )}
        <Checkbox
          id="bh-auto"
          checked={settings.autoSync}
          onChange={(autoSync) => save({ ...settings, autoSync })}
        >
          Stokları 08.00–20.00 arasında iki saatte bir kendiliğinden güncelle
        </Checkbox>
      </Panel>

      {check && (
        <>
          <Panel
            title="Sınama sonucu"
            action={
              <Button size="sm" disabled={busy !== null || check.withQuantity === 0} onClick={() => sync(false)}>
                {busy === 'sync' ? 'Güncelleniyor…' : 'Stokları güncelle'}
              </Button>
            }
          >
            <ul>
              <li>BizimHesap’ta {check.remoteCount} ürün bulundu.</li>
              <li>
                Sitedeki {check.localCount} üründen {check.matched} tanesi eşleşti, {check.unmatched} tanesi eşleşmedi.
                {check.ambiguous > 0 && ` ${check.ambiguous} ürünün barkodu veya kodu BizimHesap’ta birden çok kez geçiyor.`}
              </li>
              <li>{check.withQuantity} ürünün stok adedi okundu.</li>
              <li>
                Güncellerseniz {check.toInStock} ürün “Var”, {check.toOutOfStock} ürün “Yok” olacak.
              </li>
            </ul>
            <details>
              <summary>Teknik ayrıntı: gelen alanlar</summary>
              <p>Ürün: {check.productFields.join(', ') || '—'}</p>
              <p>Depo stoğu: {check.inventoryFields.join(', ') || '—'}</p>
            </details>
          </Panel>

          <Panel title="Depolar">
            <p className="muted">
              Stok, seçtiğiniz depoların toplamından hesaplanır. Hiçbiri seçilmezse ürün listesindeki adet kullanılır.
            </p>
            {check.warehouses.map((w) => (
              <Checkbox
                key={w.id}
                id={`bh-depo-${w.id}`}
                checked={settings.warehouseIds.includes(w.id)}
                onChange={(on) => busy === null && toggle(w.id, on)}
              >
                {w.name}
              </Checkbox>
            ))}
          </Panel>

          <Panel title="Örnek ürünler" flush>
            <div className="ui-table-wrap">
              <table className="ui-table">
                <thead>
                  <tr>
                    <th>Sitedeki ürün</th>
                    <th>BizimHesap’taki ad</th>
                    <th>Adet</th>
                    <th>Fiyat alanları</th>
                  </tr>
                </thead>
                <tbody>
                  {check.sample.map((s) => (
                    <tr key={s.barcode}>
                      <td>{s.name}</td>
                      <td>{s.remoteName ?? '—'}</td>
                      <td className="num">{s.quantity ?? 'okunamadı'}</td>
                      <td>
                        {Object.entries(s.prices)
                          .map(([k, v]) => `${k}: ${v}`)
                          .join(', ') || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>

          {check.unmatchedSample.length > 0 && (
            <Panel title={`Eşleşmeyen ürünler (${check.unmatched})`}>
              <p className="muted">Bunların stoğu değişmez. Barkodlar iki tarafta aynı olmalı. İlk 20 ürün:</p>
              <ul>
                {check.unmatchedSample.map((p) => (
                  <li key={p.barcode}>
                    {p.name} <span className="muted">({p.barcode})</span>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </>
      )}
    </div>
  )
}
