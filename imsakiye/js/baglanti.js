// Paylaşılan imsakiye bağlantısının çözücüsü. Üretici: NamazEzan/Services/ScheduleLink.swift.
//
// '1' + tür + yymmdd + gün sayısı + dil(2) + kaynak + biçim + vakitler + '~' + şehir + '~' + saat dilimi

import { instant } from './zaman.js'

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
const LANGUAGES = ['ar', 'bn', 'de', 'en', 'fr', 'id', 'ms', 'ru', 'tr', 'ur']
const HEADER = /^1([ra])(\d\d)(\d\d)(\d\d)([A-Za-z0-9_-])([^~]{2})([dhk])([fm])([A-Za-z0-9_-]*)$/
const MAX_DAYS = 31
const MINUTE_LIMIT = 2880
// En uzun gerçek bağlantı (31 mutlak gün, 80 emojilik şehir) yaklaşık 1400 karakter.
const MAX_LENGTH = 4096
const MAX_CITY = 80   // kod noktası
// Denetim, yön değiştirme ve atanmamış karakterler. ZWNJ ile ZWJ kalır: Farsça, Urduca ve emoji için gerekli.
const UNWANTED = /(?![\u200C\u200D])\p{C}/gu

/** İki karakterlik dakikalar. */
const pairs = values => {
  const out = []
  for (let i = 0; i < values.length; i += 2) out.push(values[i] * 64 + values[i + 1])
  return out
}

/** Vakit vakit, her vakitte gün gün dizilmiş dakikalar; veri bozuksa null. */
function minutes(format, data, days) {
  const values = Array.from(data, c => ALPHABET.indexOf(c))
  if (format === 'm') return values.length === days * 12 ? pairs(values) : null

  // 'f': altı vaktin ilk günü, sonra her karakterde iki fark
  if (values.length !== 12 + 3 * (days - 1)) return null
  const first = pairs(values.slice(0, 12))
  const diffs = values.slice(12).flatMap(v => [(v >> 3) - 4, (v & 7) - 4])
  const out = []
  let next = 0
  for (let value of first) {
    out.push(value)
    for (let day = 1; day < days; day++) out.push(value += diffs[next++])
  }
  return out
}

function isRealDate(iso) {
  const ms = Date.parse(`${iso}T00:00:00Z`)
  return !Number.isNaN(ms) && new Date(ms).toISOString().startsWith(iso)
}

/** Mesaj uygulamalarının sona eklediklerini atar; dilim tanınmıyorsa null. */
function timeZone(text) {
  // Bir IANA adı harf ya da rakamla biter. Harfle başlamayan ('+03:00') ad değildir.
  const name = decodeURIComponent(text).replace(/[^A-Za-z0-9]+$/, '')
  if (!/^[A-Za-z]/.test(name)) return null
  instant('2000-01-01', 0, name)   // bilinmeyen dilimde fırlatır
  return name
}

/** Dize yineleyicisi kod noktası verir: emoji ortadan bölünmez. */
const cityName = text =>
  Array.from(decodeURIComponent(text).replace(UNWANTED, '')).slice(0, MAX_CITY).join('')

function parse(hash) {
  // Her şeyden önce: sondaki temizleme ifadesi uzun girdide karesel çalışır.
  if (hash.length > MAX_LENGTH) return null
  const [head, cityText, ...rest] = hash.replace(/^#/, '').split('~')
  const match = HEADER.exec(head)
  if (!match || rest.length === 0) return null
  const [, kind, yy, mm, dd, count, lang, source, format, data] = match

  const start = `20${yy}-${mm}-${dd}`
  const days = ALPHABET.indexOf(count)
  if (!isRealDate(start) || days < 1 || days > MAX_DAYS) return null

  const values = minutes(format, data, days)
  if (!values || values.some(v => v < 0 || v >= MINUTE_LIMIT)) return null

  const tz = timeZone(rest.join('~'))
  if (!tz) return null

  return {
    kind, start,
    lang: LANGUAGES.includes(lang) ? lang : 'en',
    source,
    city: cityName(cityText),
    tz,
    rows: Array.from({ length: days }, (_, day) =>
      Array.from({ length: 6 }, (_, prayer) => values[prayer * days + day])),
  }
}

export function decode(hash) {
  try {
    return parse(hash)
  } catch {
    // dize olmayan girdi, bozuk yüzde kodlaması, bilinmeyen saat dilimi
    return null
  }
}
