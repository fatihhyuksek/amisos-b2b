// Koyu kayan şerit: yönetilen duyurular (K-73, K-87) + portalın kısa bilgileri.
import { useState } from 'react'
import { Link } from '../Link'
import { PauseButton } from './PauseButton'
import { useSite } from './site'

const FACTS = ['Fiyatlar KDV hariçtir', 'Koli bazlı sipariş', 'Bayiye özel iskonto', 'Telefon ve WhatsApp desteği']

export function Marquee() {
  const site = useSite()
  const [paused, setPaused] = useState(false)
  const managed = site.announcements?.items?.filter((a) => a.text.trim()) ?? null
  const lead: { text: string; link?: string }[] =
    managed !== null ? managed : site.announcement ? [{ text: site.announcement }] : []
  const items = [...lead, ...FACTS.map((text) => ({ text, link: undefined }))]
  const list = (copy: boolean) => (
    <ul className="ui-marquee__list" aria-hidden={copy || undefined} inert={copy}>
      {items.map((m, i) => (
        <li key={i}>
          {m.link && /^\/(?!\/)/.test(m.link) ? (
            <Link to={m.link}>{m.text}</Link>
          ) : m.link && /^https:\/\/\S+$/.test(m.link) ? (
            <a href={m.link} target="_blank" rel="noopener noreferrer">
              {m.text}
              <span className="visually-hidden"> (yeni sekmede açılır)</span>
            </a>
          ) : (
            m.text
          )}
        </li>
      ))}
    </ul>
  )
  return (
    <section className="ui-marquee" aria-label="Duyurular" data-paused={paused}>
      <div className="ui-marquee__track">
        {list(false)}
        {list(true)}
      </div>
      <PauseButton paused={paused} onToggle={() => setPaused((p) => !p)} what="duyuruları" />
    </section>
  )
}
