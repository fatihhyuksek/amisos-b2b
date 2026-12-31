// Ana sayfa vitrini (K-65): solda başlık, metin ve numaralı sekmeler; sağda görsel. Kampanya görseli
// yoksa portalı anlatan üç hazır tanıtım gösterilir. Otomatik geçiş durdurulabilir (WCAG 2.2.2).
import { useEffect, useState } from 'react'
import { Link } from '../Link'
import { Scene } from '../ui/Art'
import { Icon } from '../ui/Icon'
import { useMediaQuery } from './useMediaQuery'
import type { ShopMode } from './mode'
import { PauseButton } from './PauseButton'
import type { Banner } from './useBanners'

const SLIDE_MS = 6000

interface Slide {
  key: string
  tab: string
  title: string
  text?: string | null
  cta: string
  to: string | null
  image?: string
}

function defaultSlides(mode: ShopMode, total: number): Slide[] {
  const guest = mode === 'guest'
  return [
    {
      key: 'katalog',
      tab: 'Toptan katalog',
      title: 'Rafınız dolsun.',
      text: `${total > 0 ? `${total} ürün` : 'Mutfaktan dekorasyona ürünler'}, koli bazlı sipariş. Mağazanızın bir sonraki rafı burada.`,
      cta: 'Kataloğu gör',
      to: '/katalog',
    },
    {
      key: 'bayi',
      tab: guest ? 'Bayi fiyatı' : 'Hızlı sipariş',
      title: guest ? 'Fiyatlar bayiye özel.' : 'Barkodu yazın, ekleyin.',
      text: guest
        ? 'Başvurun, onaylanın; size özel iskontolu fiyatlarla sipariş verin.'
        : 'Ürünleri barkod ya da kodla hızlıca sepete ekleyin.',
      cta: guest ? 'Bayi ol' : 'Hızlı sipariş ver',
      to: guest ? '/basvuru' : mode === 'dealer' ? '/hizli-siparis' : '/katalog',
    },
    {
      key: 'siparis',
      tab: 'Ön sipariş',
      title: 'Siz seçin, biz arayalım.',
      text: 'Sepetinizi gönderin. Ödeme ve teslimatı ekibimizle görüşerek netleştirin.',
      cta: 'Nasıl çalışır?',
      to: '/teslimat',
    },
  ]
}

export function Hero({ banners, mode, total }: { banners: Banner[]; mode: ShopMode; total: number }) {
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)')
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const [held, setHeld] = useState(false)
  const slides: Slide[] =
    banners.length > 0
      ? banners.map((b) => ({
          key: b.id,
          tab: b.alt,
          title: b.alt,
          text: b.subtitle,
          cta: 'İncele',
          to: b.href ?? null,
          image: b.imageUrl,
        }))
      : defaultSlides(mode, total)
  const count = slides.length
  const current = index % count
  const slide = slides[current]
  const running = count > 1 && !paused && !held && !reduced

  useEffect(() => {
    if (!running) return
    const t = window.setTimeout(() => setIndex((current + 1) % count), SLIDE_MS)
    return () => window.clearTimeout(t)
  }, [running, current, count])

  return (
    <section
      className="ui-hero"
      aria-roledescription="carousel"
      aria-label="Öne çıkanlar"
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      <div className="ui-hero__media">
        {slides.map((s, i) => (
          <div key={s.key} className="ui-hero__pic" data-on={i === current}>
            {s.image ? (
              <img src={s.image} alt="" decoding="async" loading={i === 0 ? 'eager' : 'lazy'} />
            ) : (
              <Scene variant={i} />
            )}
          </div>
        ))}
      </div>
      <div className="ui-hero__text" key={slide.key} aria-live={running ? 'off' : 'polite'}>
        <h2>{slide.title}</h2>
        {slide.text && <p>{slide.text}</p>}
        {slide.to && (
          <Link to={slide.to} className="ui-pillcta">
            {slide.cta}
            <span className="ui-pillcta__dot">
              <Icon name="arrowRight" />
            </span>
          </Link>
        )}
      </div>
      {count > 1 && (
        <div className="ui-hero__nav">
          {slides.map((s, i) => (
            <button
              key={s.key}
              type="button"
              className="ui-hero__tab"
              aria-label={`${i + 1}. tanıtım: ${s.tab}`}
              aria-current={i === current ? 'true' : undefined}
              onClick={() => setIndex(i)}
            >
              <span className="ui-hero__bar">
                <span
                  key={`${current}-${running}`}
                  data-run={i === current && running}
                  style={{ animationDuration: `${SLIDE_MS}ms` }}
                />
              </span>
              <span className="ui-hero__no num">{String(i + 1).padStart(2, '0')}</span>
              <span className="ui-hero__tabname">{s.tab}</span>
            </button>
          ))}
          {!reduced && <PauseButton paused={paused} onToggle={() => setPaused((p) => !p)} what="tanıtımı" />}
        </div>
      )}
    </section>
  )
}
