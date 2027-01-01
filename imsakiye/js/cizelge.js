// Paylaşılan imsakiye sayfası. Üstte saf kısım (node'da sınanır), altta ince DOM katmanı.

import { decode } from './baglanti.js'
import { METIN } from './metin.js'
import { instant, nextTarget } from './zaman.js'

export const STORE = 'https://apps.apple.com/app/apple-store/id1508164214?pt=118606458&ct=paylasim&mt=8'

const DAY = 86400000
const RTL = ['ar', 'ur']
const SOURCES = { d: 'sourceD', h: 'sourceH', k: 'sourceK' }
const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

/** Bağlantıdan gelen her metin HTML'e buradan geçerek girer. */
export const esc = text => String(text).replace(/[&<>"']/g, c => ENTITIES[c])

const two = n => String(n).padStart(2, '0')
/** 1440'ı aşan vakit ertesi günün saati olarak yazılır. */
const clock = minutes => `${two(Math.floor(minutes / 60) % 24)}:${two(minutes % 60)}`

const duration = ms => {
  const s = Math.ceil(ms / 1000)
  return `${two(Math.floor(s / 3600))}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`
}

const dir = lang => RTL.includes(lang) ? 'rtl' : 'ltr'

/** Her dilde miladi takvim ve Latin rakam: tablo hizalı kalır. */
const dates = (lang, options) =>
  new Intl.DateTimeFormat(`${lang}-u-ca-gregory-nu-latn`, { ...options, timeZone: 'UTC' })

const dateAt = (start, index) => Date.parse(`${start}T00:00:00Z`) + index * DAY

const cityDate = (ms, tz) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(ms)

/** Şehirdeki bugünün satırı; çizelge bugünü kapsamıyorsa -1. */
export function todayIndex({ start, tz, rows }, nowMs) {
  const index = (Date.parse(`${cityDate(nowMs, tz)}T00:00:00Z`) - dateAt(start, 0)) / DAY
  return index >= 0 && index < rows.length ? index : -1
}

/** null: geri sayım yok. {days}: ilk oruca gün. Aksi halde sıradaki imsak ya da akşam. */
export function countdown(sheet, nowMs) {
  const next = nextTarget(sheet, nowMs)
  if (!next) return null
  if ('startsInDays' in next) return sheet.kind === 'r' ? { days: next.startsInDays } : null
  // Aylık çizelge başlamadan (arife akşamı dahil) geri sayılmaz.
  if (sheet.kind === 'a' && cityDate(nowMs, sheet.tz) < sheet.start) return null
  const column = next.name === 'imsak' ? 0 : 4
  return { name: next.name, time: clock(sheet.rows[next.dayIndex][column]), left: next.at - nowMs, at: next.at }
}

function heading({ kind, start, lang, rows }) {
  if (kind === 'r') return METIN[lang].title.replace('{year}', start.slice(0, 4))
  // Ay sınırını aşan çizelgede iki ay da yazılır.
  return dates(lang, { month: 'long', year: 'numeric' }).formatRange(dateAt(start, 0), dateAt(start, rows.length - 1))
}

/** "Konya · İmsakiye 2027" */
const name = sheet => [sheet.city, heading(sheet)].filter(Boolean).join(' · ')

function table({ kind, start, lang, rows }) {
  const t = METIN[lang]
  const format = dates(lang, { day: 'numeric', month: 'short' })
  return {
    head: [kind === 'r' ? t.day : t.date, ...t.prayers],
    body: rows.map((row, i) => ({
      number: kind === 'r' ? String(i + 1) : '',
      date: format.format(dateAt(start, i)),
      times: row.map(clock),
    })),
  }
}

/** Şehrin saati görüntüleyeninkinden çizelge boyunca ya da bugün ayrılıyor mu. */
export function clocksDiffer({ start, tz, rows }, nowMs, viewerTz) {
  try {
    return [cityDate(nowMs, tz), start, new Date(dateAt(start, rows.length - 1)).toISOString().slice(0, 10)]
      .some(date => instant(date, 720, tz) !== instant(date, 720, viewerTz))
  } catch {
    return true   // görüntüleyenin dilimi bilinmiyor
  }
}

const bar = lang => `<div class="bar"><a class="brand" href="/imsakiye/${lang === 'tr' ? '' : 'en/'}">`
  + `<img src="/imsakiye/img/icon.jpg" width="256" height="256" alt="">${METIN[lang].brand}</a></div>`

/** Geri sayım: vakit ya da gün değişince yalnızca bu blok yenilenir. */
export function countdownBlock(sheet, nowMs) {
  const t = METIN[sheet.lang]
  const c = countdown(sheet, nowMs)
  let html = ''
  if (c && 'days' in c) {
    const rule = new Intl.PluralRules(sheet.lang).select(c.days)
    html = `<p class="cz-kart cz-once">${t.firstFast[rule].replace('{n}', c.days)}</p>`
  } else if (c) {
    // role="timer" canlı bölge değildir: ekran okuyucu her saniye yeni sayı okumaz.
    html = `<div class="cz-kart" role="timer" aria-live="off">`
      + `<span class="cz-etiket">${t[c.name === 'imsak' ? 'imsak' : sheet.kind === 'r' ? 'iftar' : 'maghrib']}</span>`
      + `<b id="cz-kalan" dir="ltr">${duration(c.left)}</b>`
      + `<span class="cz-vakit" dir="ltr">${c.time}</span></div>`
  }
  return html
}

/** note: satırın gün hücresine eklenen düz HTML (ilçe sayfasında vaktin kaynağı). */
export function tableHTML(sheet, today, note = () => '') {
  const { head, body } = table(sheet)
  // Dar sütunda uzun vakit adı hecesinden bölünsün.
  const label = name => name.replace('Sonnenaufgang', 'Sonnen\u00ADaufgang').replace('Chourouk', 'Chou\u00ADrouk')

  return `<table class="cz-tablo" aria-label="${esc(name(sheet))}"><thead><tr>`
    + head.map(column => `<th scope="col">${label(column)}</th>`).join('')
    + '</tr></thead><tbody>'
    + body.map(({ number, date, times }, i) =>
      `<tr ${i === today ? 'class="cz-bugun" aria-current="date"' : ''}><th scope="row">`
      + (number && `<b>${number}</b> `) + `<span>${date}</span>${note(i)}</th>`
      + times.map(time => `<td>${time}</td>`).join('') + '</tr>').join('')
    + '</tbody></table>'
}

/** toolHref: ilçe aracının adresi; araç Türkçedir ve yalnızca Ramazan'ı gösterir, bağlantı da öyle. */
export function render(sheet, nowMs, viewerTz, toolHref) {
  const { lang, tz } = sheet
  const t = METIN[lang]
  const city = sheet.city && `<bdi class="cz-sehir">${esc(sheet.city)}</bdi>`
  const today = todayIndex(sheet, nowMs)
  const last = [
    // Bağlantıyı herkes yazabilir: kaynak "Diyanet" dese de sayfa Diyanet'in değildir.
    sheet.source !== 'h' && t.notDiyanet,
    lang === 'tr' && sheet.kind === 'r' && `<a href="${esc(toolHref)}">${t.tool}</a>`,
  ].filter(Boolean).join(' ')

  return `<div class="cz" lang="${lang}" dir="${dir(lang)}">`
    + `<header class="sky"><div class="in">${bar(lang)}<div class="cz-ust">`
    + `<h1>${city}<span class="cz-baslik">${heading(sheet)}</span></h1>`
    + `<div id="cz-sayac">${countdownBlock(sheet, nowMs)}</div>`
    // Yenilenen bloğun dışında: hedef değişince odak düğmede kalır.
    + `<button type="button" class="cz-bugune"${today < 0 ? ' hidden' : ''}>${t.today}</button>`
    + (clocksDiffer(sheet, nowMs, viewerTz)
      ? `<p class="cz-dilim">${t.timesIn.replace('{city}', () => `<bdi>${esc(sheet.city || tz)}</bdi>`)}</p>`
      : '')
    + `</div></div></header><main class="in cz-ana">`
    + tableHTML(sheet, today)
    + `<div class="cz-dugmeler"><button type="button" class="cz-kopyala">${t.copy}</button>`
    + `<a class="btn cz-magaza" href="${esc(STORE)}">${esc(t.store)}</a></div>`
    + `<p class="cz-durum" role="status"></p>`
    + `<p class="cz-kaynak">${t[SOURCES[sheet.source]]}</p><p class="cz-kaynak">${t.shared}</p>`
    + (last && `<p class="cz-kaynak">${last}</p>`) + `</main></div>`
}

/** mark(i): i. günün satırının sonuna eklenen işaret. */
export function plainText(sheet, source = METIN[sheet.lang][SOURCES[sheet.source]], mark = () => '') {
  const t = METIN[sheet.lang]
  const { head, body } = table(sheet)
  return [
    name(sheet),
    head.join(' | '),
    // WhatsApp "27. " ile başlayan satırı numaralı liste yapar (Almanca aylık): öne görünmez sözcük birleştirici.
    ...body.map(({ number, date, times }, i) =>
      [[number, date].filter(Boolean).join(' · '), ...times].join(' | ').replace(/^(?=\d+\. )/, '\u2060') + mark(i)),
    source,
  ].join('\n')
}

/** Bağlantıda çizelge yoksa. */
export function invalid(lang, toolHref) {
  const t = METIN[lang]
  return `<div class="cz cz-bos" lang="${lang}" dir="${dir(lang)}">`
    + `<header class="sky"><div class="in">${bar(lang)}<div class="cz-ust">`
    + `<h1 class="cz-yok">${t.invalid}</h1>`
    + `<p><a class="btn" href="${esc(toolHref)}">${t.tool}</a></p>`
    + '</div></div></header></div>'
}

// ---- DOM katmanı ----

/** root içindeki geri sayımı, bugünün satırını ve düğmesini saatle birlikte yeniler. */
export function ticker(root) {
  let sheet = null
  let shown = ''
  let timer = 0

  // Bugün ve geri sayımın hedefi: değişince blok ve işaretli satır yenilenir.
  const state = now => {
    const c = countdown(sheet, now)
    return `${cityDate(now, sheet.tz)}|${c?.at ?? c?.days ?? ''}`
  }

  function tick() {
    clearTimeout(timer)
    if (!sheet) return
    const now = Date.now()
    if (state(now) !== shown) {
      shown = state(now)
      root.querySelector('#cz-sayac').innerHTML = countdownBlock(sheet, now)
      const today = todayIndex(sheet, now)
      root.querySelector('.cz-bugune').hidden = today < 0
      root.querySelectorAll('.cz-tablo tbody tr').forEach((row, i) => {
        row.classList.toggle('cz-bugun', i === today)
        if (i === today) row.setAttribute('aria-current', 'date')
        else row.removeAttribute('aria-current')
      })
    } else {
      // Kalan süre her seferinde saatten hesaplanır: uyuyan telefon geride kalmaz.
      const left = root.querySelector('#cz-kalan')
      if (left) left.textContent = duration(countdown(sheet, now).left)
    }
    timer = setTimeout(tick, 1000 - Date.now() % 1000)
  }

  return {
    tick,
    /** drawnAt: sayfanın çizildiği an. Verilmezse sayaç ve bugün hemen yazılır. */
    watch(next, drawnAt) {
      sheet = next
      shown = sheet && drawnAt !== undefined ? state(drawnAt) : ''
      tick()
    },
  }
}

/** Panoya kopyalar; root içinde .cz-durum ve .cz-dugmeler bulunur. */
export function copier(root) {
  let timer = 0
  let restore = () => {}
  const reset = () => {
    clearTimeout(timer)
    restore()
    restore = () => {}
  }

  async function copy(button, text, { lang, label, name }) {
    const t = METIN[lang]
    const status = root.querySelector('.cz-durum')
    const say = (message, visible) => {
      status.textContent = message
      status.classList.toggle('cz-gorunur', visible)
    }
    reset()
    try {
      await navigator.clipboard.writeText(text)
      reset()
      button.textContent = t.copied
      say(t.copied, false)
      restore = () => {
        button.textContent = label
        say('', false)
      }
      timer = setTimeout(reset, 2000)
    } catch {
      // Pano reddedildi: metin seçili gösterilir, elle kopyalanır.
      let area = root.querySelector('.cz-metin')
      if (!area) {
        area = document.createElement('textarea')
        area.className = 'cz-metin'
        area.readOnly = true
        root.querySelector('.cz-dugmeler').after(area)
      }
      area.rows = Math.min(10, text.split('\n').length + 2)
      area.setAttribute('aria-label', name)
      area.value = text
      area.focus()
      area.select()
      button.textContent = label
      say(t.selected, true)
    }
  }

  return { copy, reset }
}

function start(page) {
  const viewerTz = Intl.DateTimeFormat().resolvedOptions().timeZone
  const html = document.documentElement
  // Android'de App Store düğmesi gizlenir; sınıf içerikten önce konur, yerleşim oynamaz.
  html.classList.toggle('android', /Android/i.test(navigator.userAgent))
  let sheet = null
  const clockwork = ticker(page)
  const clipboard = copier(page)

  function show() {
    sheet = decode(location.hash)
    clipboard.reset()
    const own = navigator.language.slice(0, 2)
    const lang = sheet ? sheet.lang : own in METIN ? own : 'tr'
    const now = Date.now()
    html.lang = lang
    html.dir = dir(lang)
    document.title = [sheet?.city, sheet ? heading(sheet) : METIN[lang].invalid, METIN[lang].brand]
      .filter(Boolean).join(' · ')
    page.innerHTML = sheet ? render(sheet, now, viewerTz, page.dataset.ilceler) : invalid(lang, page.dataset.ilceler)
    clockwork.watch(sheet, now)
  }

  page.addEventListener('click', event => {
    const button = event.target.closest('button')
    if (!button) return
    if (button.className === 'cz-kopyala') {
      clipboard.copy(button, plainText(sheet), { lang: sheet.lang, label: METIN[sheet.lang].copy, name: name(sheet) })
    }
    if (button.className === 'cz-bugune') page.querySelector('.cz-bugun')?.scrollIntoView({ block: 'center' })
  })
  addEventListener('hashchange', () => { show(); scrollTo(0, 0) })
  document.addEventListener('visibilitychange', clockwork.tick)
  addEventListener('pageshow', clockwork.tick)
  show()
}

// İlçe sayfası bu modülü yalnızca parçaları için alır; orada #sayfa yoktur.
const page = typeof document !== 'undefined' && document.getElementById('sayfa')
if (page) start(page)
