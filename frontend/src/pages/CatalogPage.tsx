// GR-URN-003, GR-URN-002, GR-FIY-001, GR-FIY-003, K-40, K-18, K-10, K-11, K-66, K-72, K-74: Ürün kataloğu (kategori sayfası).
// Süzgeçler adres satırında (?q=, ?grup=, ?sirala=yeni): geri tuşu ve paylaşılan bağlantı aynı sonucu verir.
// ?stok=var: yalnızca stokta olanlar (backend `stock=in_stock` süzgeci; istemcide süzülmez; yalnız bayi oturumunda).
// ?yeni=1: son 30 günde eklenenler, ?one-cikan=1: öne çıkanlar (K-74).
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { ApiError, fetchCatalogProducts, type CatalogGroup, type CatalogProduct } from '../api'
import { useAuth } from '../auth/useAuth'
import { Link } from '../Link'
import { navigate, replace, useRoute } from '../router'
import { trackSearch } from '../shop/analytics'
import { catalogHref } from '../shop/catalogHref'
import { useShopMode } from '../shop/mode'
import { usePageTitle } from '../shop/pageTitle'
import { PriceListButton } from '../shop/PriceListButton'
import { loginHref } from '../shop/returnTo'
import { useAddToCart } from '../shop/useAddToCart'
import { useCatalogGroups } from '../shop/useCatalogGroups'
import { Button, EmptyState } from '../ui/components'
import { ErrorAlert, GroupThumb, ProductCard, ProductCardSkeleton } from '../ui/catalog'
import { formatInt } from '../ui/format'
import { Icon } from '../ui/Icon'
import { artKind } from '../ui/artKind'
import { ShopLayout } from './ShopLayout'

const PAGE_SIZE = 24
type Sort = 'name' | 'newest' | 'popular'
type Cols = '3' | '4'

const SORTS: { id: Sort; label: string }[] = [
  { id: 'name', label: 'Ada göre (A-Z)' },
  { id: 'newest', label: 'En yeni' },
  { id: 'popular', label: 'En çok satanlar' },
]

interface Result {
  key: string
  items: CatalogProduct[]
  total: number
  page: number
  failed: boolean
}

interface Flags {
  stock: boolean
  isNew: boolean
  featured: boolean
}

type GroupRef = { id: string; slug?: string | null } | null

function hrefWith(p: { q: string; grup: GroupRef; sort: Sort } & Flags): string {
  const base = catalogHref({ q: p.q, grup: p.grup?.id, slug: p.grup?.slug })
  const extra = [
    p.sort === 'newest' ? 'sirala=yeni' : p.sort === 'popular' ? 'sirala=cok-satan' : '',
    p.stock ? 'stok=var' : '',
    p.isNew ? 'yeni=1' : '',
    p.featured ? 'one-cikan=1' : '',
  ].filter(Boolean)
  if (extra.length === 0) return base
  return `${base}${base.includes('?') ? '&' : '?'}${extra.join('&')}`
}

function readCols(): Cols {
  try {
    return localStorage.getItem('katalog-gorunum') === '3' ? '3' : '4'
  } catch {
    return '4'
  }
}

// ---------- Grup süzgeci (arama kutulu liste, sayılarla) ----------
function GroupFilter({
  groups,
  active,
  q,
  sort,
  flags,
}: {
  groups: CatalogGroup[]
  active: string
  q: string
  sort: Sort
  flags: Flags
}) {
  const [term, setTerm] = useState('')
  const id = useId()
  const t = term.trim().toLocaleLowerCase('tr')
  const shown = t ? groups.filter((g) => g.name.toLocaleLowerCase('tr').includes(t)) : groups
  return (
    <div className="ui-filter__body">
      {groups.length > 6 && (
        <div className="ui-filter__search">
          <Icon name="search" />
          <label htmlFor={id} className="visually-hidden">
            Kategori ara
          </label>
          <input
            id={id}
            type="search"
            placeholder="Kategori ara"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
          />
        </div>
      )}
      <ul className="ui-filter__list">
        {!t && (
          <li>
            <Link
              to={hrefWith({ q, grup: null, sort, ...flags })}
              className="ui-filter__option"
              aria-current={active === '' ? 'page' : undefined}
            >
              <span className="ui-filter__radio" aria-hidden="true" />
              <span className="ui-popover__grow">Tümü</span>
            </Link>
          </li>
        )}
        {shown.map((g) => (
          <li key={g.id}>
            <Link
              to={hrefWith({ q, grup: g, sort, ...flags })}
              className="ui-filter__option"
              aria-current={active === g.id ? 'page' : undefined}
            >
              <span className="ui-filter__radio" aria-hidden="true" />
              <span className="ui-popover__grow">{g.name}</span>
              <span className="ui-filter__count num">{g.productCount}</span>
            </Link>
          </li>
        ))}
        {shown.length === 0 && <li className="muted ui-filter__none">Eşleşen kategori yok</li>}
      </ul>
    </div>
  )
}

function Switch({ on, onChange, label }: { on: boolean; onChange: (on: boolean) => void; label: string }) {
  const id = useId()
  return (
    <label className="ui-check ui-switch" htmlFor={id}>
      <input
        id={id}
        type="checkbox"
        role="switch"
        checked={on}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>{label}</span>
    </label>
  )
}

function SortRadios({ value, onChange, name }: { value: Sort; onChange: (s: Sort) => void; name: string }) {
  return (
    <fieldset className="ui-sortradios">
      <legend className="visually-hidden">Sıralama</legend>
      {SORTS.map((s) => (
        <label key={s.id} className="ui-filter__option">
          <input type="radio" name={name} checked={value === s.id} onChange={() => onChange(s.id)} />
          <span className="ui-popover__grow">{s.label}</span>
        </label>
      ))}
    </fieldset>
  )
}

// ---------- Telefonda alttan açılan panel ----------
function Sheet({
  mode,
  onClose,
  total,
  children,
}: {
  mode: 'filter' | 'sort'
  onClose: () => void
  total: number | null
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const d = ref.current
    const opener = document.activeElement as HTMLElement | null
    if (d && !d.open) d.showModal()
    return () => {
      d?.close()
      opener?.focus()
    }
  }, [])
  return (
    <dialog
      ref={ref}
      className="ui-sheet"
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose()
      }}
    >
      <div className="ui-sheet__panel">
        <div className="ui-sheet__head">
          <h2 id={titleId}>{mode === 'filter' ? 'Filtrele' : 'Sırala'}</h2>
          <button type="button" className="ui-iconbtn" aria-label="Kapat" onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
        <div className="ui-sheet__body">{children}</div>
        <div className="ui-sheet__foot">
          <Button block onClick={onClose}>
            {total === null ? 'Sonuçları göster' : `${formatInt(total)} ürünü göster`}
          </Button>
        </div>
      </div>
    </dialog>
  )
}

export function CatalogPage({ groupSlug }: { groupSlug?: string }) {
  const { refresh } = useAuth()
  const { query } = useRoute()
  const q = (query.get('q') ?? '').trim()
  const legacyGroupId = query.get('grup') ?? ''
  const sortParam = query.get('sirala')
  const sort: Sort = sortParam === 'yeni' ? 'newest' : sortParam === 'cok-satan' ? 'popular' : 'name'
  const mode = useShopMode()
  const dealer = mode === 'dealer'
  const stock = dealer && query.get('stok') === 'var'
  const isNew = query.get('yeni') === '1'
  const featured = query.get('one-cikan') === '1'
  const flags: Flags = { stock, isNew, featured }
  const addToCart = useAddToCart()
  const groups = useCatalogGroups()
  const groupList = groups.state.status === 'ready' ? groups.state.data : []
  const groupsReady = groups.state.status === 'ready'
  const group = groupSlug
    ? groupList.find((g) => g.slug === groupSlug)
    : groupList.find((g) => g.id === legacyGroupId)
  // Slug bilinmiyorsa (grup yok / yüklenmedi) süzgeç uygulanmaz; yüklenince çözülür.
  const groupId = group?.id ?? (groupSlug ? '' : legacyGroupId)
  const groupMissing = groupsReady && ((groupSlug && !group) || (!groupSlug && legacyGroupId && !group))
  const waitingGroup = Boolean(groupSlug) && !groupsReady && groups.state.status === 'loading'
  const curGroup: GroupRef = group ?? (groupId ? { id: groupId } : null)
  // Eski "?grup=<id>" adresi, grubun slug'ı bilinince "/katalog/<slug>" adresine taşınır (K-82).
  useEffect(() => {
    if (groupSlug || !group?.slug) return
    replace(hrefWith({ q, grup: group, sort, stock, isNew, featured }))
  }, [groupSlug, group, q, sort, stock, isNew, featured])
  const [cols, setColsState] = useState<Cols>(readCols)
  const [sheet, setSheet] = useState<'filter' | 'sort' | null>(null)
  const [filterOpen, setFilterOpen] = useState(true)
  const [tick, setTick] = useState(0)
  const tilesRef = useRef<HTMLUListElement>(null)
  const [more, setMore] = useState(false)
  const key = `${q}|${groupId}|${sort}|${stock}|${isNew}|${featured}|${tick}`
  const [result, setResult] = useState<Result | null>(null)

  function setCols(c: Cols) {
    setColsState(c)
    try {
      localStorage.setItem('katalog-gorunum', c)
    } catch {
      /* depolama kapalı olabilir */
    }
  }
  const setSort = (s: Sort) => navigate(hrefWith({ q, grup: curGroup, sort: s, ...flags }))
  const setFlag = (patch: Partial<Flags>) =>
    navigate(hrefWith({ q, grup: curGroup, sort, ...flags, ...patch }))

  // Seçili alt kategori kutucuğunu yatay şeritte görünür alana getirir (sayfayı kaydırmadan).
  useEffect(() => {
    const list = tilesRef.current
    const tile = list?.querySelector<HTMLElement>('[aria-current="page"]')
    if (!list || !tile || list.scrollWidth <= list.clientWidth) return
    list.scrollLeft += tile.getBoundingClientRect().left - list.getBoundingClientRect().left - 16
  }, [groupId, groupList.length])

  // Süzgeç değişince ilk sayfadan başlar; sonuç anahtarı eşleşmiyorsa "yükleniyor" sayılır.
  useEffect(() => {
    if (waitingGroup || groupMissing) return
    const c = new AbortController()
    fetchCatalogProducts(
      {
        q,
        groupId,
        sort: sort === 'name' ? undefined : sort,
        stock: stock ? 'in_stock' : undefined,
        featured,
        isNew,
        page: 1,
        pageSize: PAGE_SIZE,
      },
      c.signal,
    )
      .then((r) => setResult({ key, items: r.items, total: r.total, page: r.page, failed: false }))
      .catch((err: unknown) => {
        if (c.signal.aborted) return
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) void refresh()
        setResult({ key, items: [], total: 0, page: 0, failed: true })
      })
    return () => c.abort()
  }, [q, groupId, sort, stock, isNew, featured, key, refresh, waitingGroup, groupMissing])

  const current = result && result.key === key ? result : null
  const list = {
    status: current ? (current.failed ? ('error' as const) : ('ready' as const)) : ('loading' as const),
    items: current?.items ?? [],
    total: current?.total ?? 0,
    page: current?.page ?? 0,
    loadMoreFailed: current?.items.length ? current.failed : false,
  }

  const loadMore = useCallback(async () => {
    setMore(true)
    try {
      const r = await fetchCatalogProducts({
        q,
        groupId,
        sort: sort === 'name' ? undefined : sort,
        stock: stock ? 'in_stock' : undefined,
        featured,
        isNew,
        page: list.page + 1,
        pageSize: PAGE_SIZE,
      })
      setResult((cur) =>
        cur && cur.key === key
          ? {
              ...cur,
              items: [...cur.items, ...r.items.filter((n) => !cur.items.some((o) => o.id === n.id))],
              total: r.total,
              page: r.page,
              failed: false,
            }
          : cur,
      )
    } catch {
      setResult((cur) => (cur && cur.key === key ? { ...cur, failed: true } : cur))
    } finally {
      setMore(false)
    }
  }, [q, groupId, sort, stock, isNew, featured, key, list.page])

  // K-84: arama izleme (sonuç sayısıyla); aynı sorgu için bir kez, sorgu temizlenince sıfırlanır.
  const searchedRef = useRef('')
  useEffect(() => {
    if (!q) searchedRef.current = ''
    else if (current && !current.failed && searchedRef.current !== q) {
      searchedRef.current = q
      trackSearch(q, current.total)
    }
  }, [q, current])

  const title = q ? `“${q}” için sonuçlar` : (group?.name ?? 'Tüm ürünler')
  usePageTitle(title)
  const activeCount = (groupId ? 1 : 0) + (stock ? 1 : 0) + (isNew ? 1 : 0) + (featured ? 1 : 0)
  const filterPanel = <GroupFilter groups={groupList} active={groupId} q={q} sort={sort} flags={flags} />
  const extraFilters = (
    <>
      <Switch on={featured} onChange={(on) => setFlag({ featured: on })} label="Yalnızca öne çıkanlar" />
      <Switch on={isNew} onChange={(on) => setFlag({ isNew: on })} label="Yalnızca yeni ürünler" />
      {dealer && (
        <Switch on={stock} onChange={(on) => setFlag({ stock: on })} label="Yalnızca stokta olanlar" />
      )}
    </>
  )

  return (
    <ShopLayout>
      <nav className="ui-crumbs" aria-label="Konum">
        <ol>
          <li>
            <Link to="/" className="ui-crumbs__home">
              <Icon name="home" />
              Ana sayfa
            </Link>
          </li>
          <li>
            {q || group ? <Link to="/katalog">Katalog</Link> : <span aria-current="page">Katalog</span>}
          </li>
          {(q || group) && (
            <li>
              <span aria-current="page">{q ? 'Arama' : group?.name}</span>
            </li>
          )}
        </ol>
      </nav>

      <header className="ui-cathead">
        <h1>{title}</h1>
        {!q && group?.description && <p className="ui-cathead__desc">{group.description}</p>}
        <p className="muted" aria-live="polite">
          {list.status === 'ready' ? `${formatInt(list.total)} ürün · ` : ''}
          {dealer ? (
            'Fiyatlar KDV hariçtir'
          ) : (
            <>
              Fiyat ve stok için <Link to={loginHref()}>giriş yapın</Link>
            </>
          )}
        </p>
        {dealer && <PriceListButton size="sm" />}
        {q && (
          <Link
            to={hrefWith({ q: '', grup: curGroup, sort, ...flags })}
            className="ui-button ui-button--secondary ui-button--sm"
          >
            <Icon name="close" />
            Aramayı temizle
          </Link>
        )}
      </header>

      {groupList.length > 0 && (
        <nav aria-label="Alt kategoriler">
          <ul className="ui-subcats" ref={tilesRef}>
            <li>
              <Link
                to={hrefWith({ q, grup: null, sort, ...flags })}
                className="ui-subcat"
                aria-current={groupId === '' ? 'page' : undefined}
              >
                <span className="ui-subcat__img ui-subcat__img--all">
                  <img src="/brand/logo-128.webp" alt="" width={64} height={64} />
                </span>
                <span className="ui-subcat__name">Tümü</span>
              </Link>
            </li>
            {groupList.map((g) => (
              <li key={g.id}>
                <Link
                  to={hrefWith({ q, grup: g, sort, ...flags })}
                  className="ui-subcat"
                  aria-current={groupId === g.id ? 'page' : undefined}
                >
                  <span className="ui-subcat__img">
                    <GroupThumb src={g.thumbUrl} art={artKind(g.name)} />
                  </span>
                  <span className="ui-subcat__name">{g.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}

      <div className="ui-catalog" data-filter={filterOpen ? 'open' : 'closed'}>
        {groupList.length > 0 && (
          <aside className="ui-filters" aria-label="Filtreler">
            <section className="ui-filter">
              <h2 className="ui-filter__title">
                <button
                  type="button"
                  className="ui-filter__toggle"
                  aria-expanded={filterOpen}
                  aria-controls="filter-groups"
                  onClick={() => setFilterOpen((o) => !o)}
                >
                  Kategoriler
                  <Icon name="chevronDown" />
                </button>
              </h2>
              <div id="filter-groups" hidden={!filterOpen}>
                {filterPanel}
              </div>
            </section>
            <section className="ui-filter" aria-label="Süzgeçler">
              {extraFilters}
            </section>
          </aside>
        )}

        <div className="ui-catalog__main">
          <div className="ui-listbar">
            <div className="ui-listbar__mobile">
              <Button variant="secondary" icon="filter" onClick={() => setSheet('filter')}>
                Filtrele{activeCount > 0 ? ` (${activeCount})` : ''}
              </Button>
              <Button variant="secondary" icon="sort" onClick={() => setSheet('sort')}>
                Sırala
              </Button>
            </div>
            <label className="ui-listbar__sort">
              <span>Sıralama:</span>
              <select className="ui-select" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                {SORTS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="ui-listbar__view" role="group" aria-label="Görünüm">
              <span aria-hidden="true">Görünüm</span>
              {(['3', '4'] as Cols[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  className="ui-viewbtn"
                  aria-pressed={cols === c}
                  aria-label={`${c} sütun`}
                  onClick={() => setCols(c)}
                >
                  <span className={`ui-viewbtn__dots ui-viewbtn__dots--${c}`} aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>

          {groupMissing && (
            <div className="ui-card">
              <EmptyState
                title="Kategori bulunamadı"
                action={
                  <Link to="/katalog" className="ui-button ui-button--secondary">
                    Tüm ürünlere dön
                  </Link>
                }
              >
                Bu adreste bir kategori yok. Tüm ürünlere göz atabilirsiniz.
              </EmptyState>
            </div>
          )}
          {!groupMissing && list.status === 'loading' && (
            <>
              <ul className="ui-pgrid ui-pgrid--catalog" data-cols={cols} aria-hidden="true">
                {Array.from({ length: 8 }, (_, i) => (
                  <ProductCardSkeleton key={i} />
                ))}
              </ul>
              <span className="visually-hidden" role="status">
                Yükleniyor…
              </span>
            </>
          )}
          {!groupMissing && list.status === 'error' && list.items.length === 0 && (
            <ErrorAlert onRetry={() => setTick((t) => t + 1)}>Ürünler alınamadı.</ErrorAlert>
          )}
          {!groupMissing && list.status === 'ready' && list.items.length === 0 && (
            <div className="ui-card">
              <EmptyState
                title="Ürün bulunamadı"
                action={
                  <Link to="/katalog" className="ui-button ui-button--secondary">
                    Tüm ürünlere dön
                  </Link>
                }
              >
                {q
                  ? 'Başka bir ad, barkod veya kod deneyin.'
                  : stock
                    ? 'Bu seçimde stokta ürün yok.'
                    : isNew || featured
                      ? 'Bu süzgeçle eşleşen ürün yok. Süzgeci kapatıp tekrar deneyin.'
                      : 'Bu kategoride şu an ürün yok.'}
              </EmptyState>
            </div>
          )}
          {list.items.length > 0 && (
            <>
              <ul className="ui-pgrid ui-pgrid--catalog" data-cols={cols}>
                {list.items.map((p) => (
                  <ProductCard key={p.id} product={p} onAdd={(prod) => void addToCart(prod)} />
                ))}
              </ul>
              {list.loadMoreFailed && <ErrorAlert onRetry={loadMore}>Daha fazla ürün alınamadı.</ErrorAlert>}
              {list.items.length < list.total && (
                <div className="ui-more">
                  <span className="muted">
                    {formatInt(list.items.length)} / {formatInt(list.total)} ürün gösteriliyor
                  </span>
                  <Button variant="secondary" onClick={loadMore} disabled={more}>
                    {more ? 'Yükleniyor…' : 'Daha fazla göster'}
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {sheet && (
        <Sheet
          mode={sheet}
          onClose={() => setSheet(null)}
          total={list.status === 'ready' ? list.total : null}
        >
          {sheet === 'filter' ? (
            <section aria-label="Kategoriler">
              <h3 className="ui-sheet__sub">Kategoriler</h3>
              {filterPanel}
              <h3 className="ui-sheet__sub">Süzgeçler</h3>
              {extraFilters}
            </section>
          ) : (
            <SortRadios value={sort} onChange={setSort} name="sheet-sort" />
          )}
        </Sheet>
      )}
    </ShopLayout>
  )
}
