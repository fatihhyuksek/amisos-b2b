// K-91: BizimHesap'ta olup sitede olmayan ürünler. Seçilenler pasif ve fiyatsız eklenir.
import { useState } from 'react'
import {
  ApiError,
  fetchBizimhesapMissing,
  fetchProductGroups,
  importBizimhesap,
  type BizimhesapMissing,
  type ProductGroup,
} from '../api'
import { Link } from '../Link'
import { Alert, Button, Checkbox, Field } from '../ui/components'
import { Panel } from './kit'

const SHOWN = 100
const MAX_SELECTED = 500

export function MissingProducts() {
  const [data, setData] = useState<{ remoteCount: number; items: BizimhesapMissing[] } | null>(null)
  const [groups, setGroups] = useState<ProductGroup[]>([])
  const [groupId, setGroupId] = useState('')
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const [query, setQuery] = useState('')
  const [onlyStock, setOnlyStock] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)

  async function run(work: () => Promise<void>) {
    setBusy(true)
    setError(null)
    setDone(null)
    try {
      await work()
    } catch (e) {
      const fields = e instanceof ApiError ? Object.values(e.fields ?? {}) : []
      setError(fields[0] ?? 'İşlem tamamlanamadı. Lütfen tekrar deneyin.')
    } finally {
      setBusy(false)
    }
  }
  const load = async () => {
    const [missing, list] = await Promise.all([fetchBizimhesapMissing(), fetchProductGroups()])
    setData(missing)
    setGroups(list)
    setSelected(new Set())
  }
  const add = () =>
    run(async () => {
      const r = await importBizimhesap([...selected], groupId)
      await load()
      setDone(`${r.created} ürün pasif olarak eklendi.${r.skipped ? ` ${r.skipped} ürün atlandı.` : ''}`)
    })

  const q = query.trim().toLocaleLowerCase('tr')
  const found = (data?.items ?? []).filter(
    (m) =>
      (!onlyStock || (m.quantity ?? 0) > 0) &&
      (!q || m.name.toLocaleLowerCase('tr').includes(q) || (m.barcode ?? '').toLocaleLowerCase('tr').includes(q)),
  )
  const shown = found.slice(0, SHOWN)
  const shownKeys = shown.flatMap((m) => (m.key ? [m.key] : []))
  const allShown = shownKeys.length > 0 && shownKeys.every((k) => selected.has(k))
  const mark = (keys: string[], on: boolean) => {
    const next = new Set(selected)
    for (const k of keys) {
      if (on) next.add(k)
      else next.delete(k)
    }
    setSelected(next)
  }

  return (
    <Panel
      title="Sitede olmayan ürünler"
      action={
        <Button variant="secondary" size="sm" disabled={busy} onClick={() => run(load)}>
          {busy ? 'Bekleyin…' : data ? 'Yenile' : 'Listele'}
        </Button>
      }
    >
      <p className="muted">
        BizimHesap’ta olup sitede bulunmayan ürünleri gösterir. Seçtikleriniz pasif ve fiyatsız eklenir; fiyatını girip
        yayına alana kadar bayiler görmez.
      </p>
      {error && <Alert tone="danger">{error}</Alert>}
      {done && (
        <Alert>
          {done} <Link to="/yonetim/urunler?aktif=false">Pasif ürünlere git</Link>
        </Alert>
      )}
      {data && data.items.length === 0 && (
        <p>BizimHesap’taki {data.remoteCount} ürünün hepsi sitede var.</p>
      )}
      {data && data.items.length > 0 && (
        <div className="adm-stack">
          <p>
            BizimHesap’ta {data.remoteCount} ürün var, <strong>{data.items.length} tanesi sitede yok</strong>.
          </p>
          <div className="int-grid">
            <Field label="Ara" htmlFor="bh-ara">
              <input
                id="bh-ara"
                className="ui-input"
                type="search"
                placeholder="Ürün adı veya barkod"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </Field>
            <Field label="Eklenecek ürün grubu" htmlFor="bh-grup">
              <select id="bh-grup" className="ui-input" value={groupId} onChange={(e) => setGroupId(e.target.value)}>
                <option value="">Seçin</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Checkbox id="bh-stoklu" checked={onlyStock} onChange={setOnlyStock}>
            Yalnızca stoğu olanlar
          </Checkbox>
          <Checkbox id="bh-hepsi" checked={allShown} onChange={(on) => mark(shownKeys, on)}>
            Görünenlerin hepsini seç ({shownKeys.length})
          </Checkbox>
          <div className="ui-table-wrap bh-missing">
            <table className="ui-table">
              <thead>
                <tr>
                  <th>Ürün</th>
                  <th>Barkod</th>
                  <th>Adet</th>
                  <th>Fiyat alanları</th>
                  <th>Not</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((m, i) => (
                  <tr key={m.key ?? `x${i}`}>
                    <td>
                      <label className="bh-missing__pick">
                        <input
                          type="checkbox"
                          disabled={!m.key}
                          checked={m.key !== null && selected.has(m.key)}
                          onChange={(e) => m.key && mark([m.key], e.target.checked)}
                        />
                        <span>{m.name}</span>
                      </label>
                    </td>
                    <td className="num">{m.temporaryBarcode ? '—' : m.barcode}</td>
                    <td className="num">{m.quantity ?? '—'}</td>
                    <td>
                      {Object.entries(m.prices)
                        .map(([k, v]) => `${k}: ${v}`)
                        .join(', ') || '—'}
                    </td>
                    <td>{m.key ? m.note : `Eklenemez: ${m.note}`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {found.length > SHOWN && (
            <p className="muted">
              {found.length} üründen ilk {SHOWN} tanesi görünüyor. Diğerleri için arama yapın.
            </p>
          )}
          {found.length === 0 && <p className="muted">Bu aramaya uyan ürün yok.</p>}
          {selected.size > MAX_SELECTED && (
            <Alert tone="warning">Bir seferde en fazla {MAX_SELECTED} ürün eklenebilir.</Alert>
          )}
          <div className="int-actions">
            <Button disabled={busy || selected.size === 0 || selected.size > MAX_SELECTED || !groupId} onClick={add}>
              Seçilenleri ekle ({selected.size})
            </Button>
            {selected.size > 0 && !groupId && <span className="muted">Önce ürün grubunu seçin.</span>}
          </div>
        </div>
      )}
    </Panel>
  )
}
