// Fotoğraf yokken kullanılan çizimlerin seçimi: ürün/grup adından çizim türü.
export type ArtKind =
  | 'mirror' | 'soap' | 'vase' | 'candle' | 'utensils' | 'jar' | 'cup' | 'flower' | 'shelf' | 'box'

const RULES: [RegExp, ArtKind][] = [
  [/kavanoz|sakla|erzak|baharat/, 'jar'],
  [/ayna|çerçeve|duvar|tablo/, 'mirror'],
  [/çiçek|yaprak|bitki|saksı/, 'flower'],
  [/vazo|dekor|biblo|obje/, 'vase'],
  [/mum|koku|şamdan|tütsü/, 'candle'],
  [/banyo|sabun|havlu/, 'soap'],
  [/fincan|bardak|kupa|tabak|kase|sunum|servis|çerezlik|tepsi/, 'cup'],
  [/mutfak|gereç|kaşık|bıçak|tencere|tava/, 'utensils'],
  [/düzen|raf|sepet|organizer|askı/, 'shelf'],
]

/** İlk eşleşen ad kazanır (önce ürün adı, sonra grup adı verilir). */
export function artKind(...names: (string | null | undefined)[]): ArtKind {
  for (const n of names) {
    const t = n?.toLocaleLowerCase('tr')
    const hit = t && RULES.find(([re]) => re.test(t))
    if (hit) return hit[1]
  }
  return 'box'
}
