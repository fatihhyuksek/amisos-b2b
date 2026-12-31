// Katalog ve görsel yönetimi için ortak bileşenler (K-40, K-62).
import { useState, type ReactNode } from 'react'
import type { CatalogProduct } from '../api'
import { productHref } from '../shop/catalogHref'
import { Link } from '../Link'
import { AskPriceButton } from '../shop/PriceOnRequest'
import { FavoriteButton } from '../shop/FavoriteButton'
import { useShopMode } from '../shop/mode'
import { loginHref } from '../shop/returnTo'
import { LineArt } from './Art'
import { artKind, type ArtKind } from './artKind'
import { Price } from './components'
import { formatPercent } from './format'
import { Icon } from './Icon'

/**
 * Sabit oranlı ürün görseli (yerleşim kayması olmaz). Görsel yoksa veya yüklenemezse yer tutucu ikon.
 * `alt` ürün adıdır; yer tutucu dekoratiftir.
 */
export function ProductImage({
  src,
  alt,
  ratio = '4 / 3',
  fit = 'cover',
  art,
}: {
  src?: string
  alt: string
  ratio?: string
  fit?: 'cover' | 'contain'
  /** Görsel yokken monogram yerine çizilecek ürün türü. */
  art?: ArtKind
}) {
  const [failed, setFailed] = useState<string | null>(null)
  const ok = src && failed !== src
  return (
    <div className={ok ? 'ui-img' : 'ui-img ui-img--empty'} style={{ aspectRatio: ratio }}>
      {ok ? (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          decoding="async"
          style={{ objectFit: fit }}
          onError={() => setFailed(src)}
        />
      ) : art ? (
        <LineArt kind={art} />
      ) : (
        // Görseli olmayan ürün: soluk monogram (zarif yer tutucu, dekoratif).
        <img className="ui-img__ph" src="/brand/logo-64.webp" alt="" width={64} height={64} />
      )}
    </div>
  )
}

export function LoadingCard({ rows = 4 }: { rows?: number }) {
  return (
    <div className="ui-card ui-card__body ui-stack" aria-busy="true">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="ui-skeleton" style={{ height: '2.5rem' }} />
      ))}
      <span className="visually-hidden" role="status">
        Yükleniyor…
      </span>
    </div>
  )
}

export function ErrorAlert({ children, onRetry }: { children: ReactNode; onRetry?: () => void }) {
  return (
    <div className="ui-alert ui-alert--danger" role="alert">
      <Icon name="warning" />
      <div>
        {children}{' '}
        {onRetry && (
          <button type="button" className="ui-linklike" onClick={onRetry}>
            Tekrar dene
          </button>
        )}
      </div>
    </div>
  )
}

// ---------- Ürün kartı (GR-URN-003, GR-URN-002, GR-FIY-003, K-10, K-18, K-66, K-70, K-74) ----------
/**
 * Dikey görsel, koli içi çipi, ad (2 satır), barkod, fiyat ve altta tam genişlik eylem çubuğu. Oturumsuzda fiyat
 * null gelir; çubuk girişe götürür (K-66). Fiyatı girilmemiş üründe çubuk "Fiyat sor" olur (K-79).
 * Kartın tamamı ürün detayına tıklanabilir.
 */
export function ProductCard({
  product: p,
  onAdd,
  onFavoriteChange,
  headingLevel = 3,
}: {
  product: CatalogProduct
  onAdd?: (product: CatalogProduct) => void
  onFavoriteChange?: (favorite: boolean) => void
  headingLevel?: 2 | 3
}) {
  const mode = useShopMode()
  const href = productHref(p)
  const out = p.stock === 'out_of_stock'
  const onRequest = p.priceOnRequest
  const priced = p.price !== null && !onRequest
  const H = headingLevel === 2 ? 'h2' : 'h3'
  const addLabel = `Sepete ekle: ${p.name}`
  const hasBadges = out || p.discountPercent || p.isNew || p.isFeatured || p.isBestSeller
  return (
    <li className="ui-pcard">
      <div className="ui-pcard__media">
        <ProductImage
          src={p.images[0]?.thumbUrl}
          alt=""
          ratio="3 / 4"
          fit="cover"
          art={artKind(p.name, p.groupName)}
        />
        {hasBadges && (
          <div className="ui-pcard__badges">
            {p.isNew && <span className="ui-pill ui-pill--soft">Yeni</span>}
            {p.isFeatured && <span className="ui-pill ui-pill--soft">Öne çıkan</span>}
            {p.isBestSeller && <span className="ui-pill ui-pill--soft">Çok satan</span>}
            {out && <span className="ui-pill ui-pill--warning">Stokta yok</span>}
          </div>
        )}
        {mode === 'dealer' && (
          <div className="ui-pcard__fav">
            <FavoriteButton productId={p.id} name={p.name} initial={p.isFavorite} onChange={onFavoriteChange} />
          </div>
        )}
      </div>
      <div className="ui-pcard__body">
        <p className="ui-pcard__chip num">
          <Icon name="boxes" />
          Koli içi {p.caseQuantity} adet
        </p>
        <H className="ui-pcard__name">
          <Link to={href} className="ui-pcard__link">
            {p.name}
          </Link>
        </H>
        <p className="ui-pcard__barcode num">
          <span className="visually-hidden">Barkod: </span>
          {p.barcode}
        </p>
        <div className="ui-pcard__foot">
          {priced ? (
            <Price
              value={p.price as string}
              listValue={p.discountPercent && p.listPrice ? p.listPrice : undefined}
              discountPercent={p.discountPercent ?? undefined}
              hideDiscount
            />
          ) : (
            <p className="ui-pcard__noprice">{onRequest ? 'Fiyat için bize ulaşın' : 'Fiyat bayiye özel'}</p>
          )}
          {p.discountPercent && (
            <span className="ui-pill ui-pill--accent">{formatPercent(p.discountPercent)} iskonto</span>
          )}
        </div>
      </div>
      {onRequest && mode !== 'admin' ? (
        <AskPriceButton product={p} variant="primary" className="ui-pcard__add" />
      ) : mode === 'guest' ? (
        <Link to={loginHref()} className="ui-pcard__add" aria-label={`Fiyatı görmek için giriş yapın: ${p.name}`}>
          <Icon name="lock" />
          Fiyatı gör
        </Link>
      ) : mode === 'dealer' && onAdd ? (
        <button type="button" className="ui-pcard__add" aria-label={addLabel} onClick={() => onAdd(p)}>
          <Icon name="bagPlus" />
          Sepete ekle
        </button>
      ) : (
        <Link to={href} className="ui-pcard__add" aria-label={mode === 'dealer' ? addLabel : `İncele: ${p.name}`}>
          <Icon name={mode === 'dealer' ? 'bagPlus' : 'eye'} />
          {mode === 'dealer' ? 'Sepete ekle' : 'İncele'}
        </Link>
      )}
    </li>
  )
}

export function ProductCardSkeleton() {
  return (
    <li className="ui-pcard ui-pcard--skeleton" aria-hidden="true">
      <div className="ui-pcard__media">
        <div className="ui-skeleton" style={{ aspectRatio: '3 / 4' }} />
      </div>
      <div className="ui-pcard__body">
        <div className="ui-skeleton" style={{ height: '0.75rem', width: '45%' }} />
        <div className="ui-skeleton" style={{ height: '2.5rem' }} />
        <div className="ui-skeleton" style={{ height: '1.5rem', width: '60%' }} />
      </div>
    </li>
  )
}

/** Grup küçük resmi (yoksa ikon); sabit boyut, yerleşim kayması yok. */
export function GroupThumb({ src, art }: { src?: string | null; art?: ArtKind }) {
  const [failed, setFailed] = useState(false)
  return (
    <span className={`ui-groupthumb${art && (!src || failed) ? ' ui-groupthumb--art' : ''}`} aria-hidden="true">
      {src && !failed ? (
        <img src={src} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} />
      ) : art ? (
        <LineArt kind={art} />
      ) : (
        <Icon name="boxes" />
      )}
    </span>
  )
}
