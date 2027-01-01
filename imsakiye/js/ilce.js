// İlçe imsakiyesi (/imsakiye/ilceler/). Üstte saf kısım (node'da sınanır), altta ince DOM katmanı.

import { clocksDiffer, copier, esc, plainText, tableHTML, ticker, todayIndex } from './cizelge.js'
import { METIN } from './metin.js'
import { CalculationMethod, Coordinates, HighLatitudeRule, Madhab, PrayerTimes } from './vendor/adhan.js'

const START = '2027-02-08'
const TZ = 'Europe/Istanbul'
const DAYS = 29
const SERVICE = 'https://ezanvakti.emushaf.net/vakitler/'
const KURUL = 'https://kurul.diyanet.gov.tr/tr/imsakiye'
const FIELDS = ['Imsak', 'Gunes', 'Ogle', 'Ikindi', 'Aksam', 'Yatsi']
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/
const VARIES = 'Diyanet’inkinden bir iki dakika farklı olabilir.'
const DIFFERS = `Hesaplanan saatler ${VARIES}`
/** Ramazan'ın son gününün (8 Mart 2027, Türkiye saati) bittiği an. */
const RAMADAN_END = Date.parse('2027-03-09T00:00:00+03:00')
const FIRST_DAY_BELOW = '8 Şubat’ın resmî imsak ve iftar saatleri aşağıdaki 81 il tablosunda.'
/** Hemen altında Kurul'un o yerdeki sayfasının bağlantısı durur. */
const ALL_AT_KURUL = 'Bütün günlerin resmî saatleri Din İşleri Yüksek Kurulu’nun sayfasında.'
const NO_LIST = 'İlçe listesi yüklenemedi. Sayfayı yenileyin.'

const wall = new Intl.DateTimeFormat('en-US', { timeZone: TZ, hourCycle: 'h23', hour: 'numeric', minute: 'numeric' })

function minutesOf(date) {
  const p = {}
  for (const { type, value } of wall.formatToParts(date)) p[type] = Number(value)
  return p.hour * 60 + p.minute
}

/** 8 Şubat – 8 Mart 2027: her gün için altı vakit, gece yarısından dakika. */
export function computed(lat, lon) {
  const place = new Coordinates(lat, lon)
  const params = CalculationMethod.Turkey()
  params.madhab = Madhab.Shafi
  params.highLatitudeRule = HighLatitudeRule.recommended(place)
  return Array.from({ length: DAYS }, (_, i) => {
    const t = new PrayerTimes(place, new Date(2027, 1, 8 + i), params)
    return [t.fajr, t.sunrise, t.dhuhr, t.asr, t.maghrib, t.isha].map(minutesOf)
  })
}

/** Servisin yazdığı biçim: 'dd.MM.yyyy'. */
const serviceDate = index => new Date(Date.UTC(2027, 1, 8 + index)).toISOString().slice(0, 10).split('-').reverse().join('.')

/** Servisten gelen günler hesabın yerine yazılır; eksik ya da bozuk gün hesap kalır. */
export function overlay(rows, apiDays) {
  const byDate = new Map()
  for (const day of apiDays ?? []) {
    if (FIELDS.every(f => typeof day?.[f] === 'string' && TIME.test(day[f]))) byDate.set(day.MiladiTarihKisa, day)
  }
  const official = rows.map((_, i) => byDate.has(serviceDate(i)))
  return {
    official,
    rows: rows.map((row, i) => official[i]
      ? FIELDS.map(f => Number(byDate.get(serviceDate(i))[f].slice(0, 2)) * 60 + Number(byDate.get(serviceDate(i))[f].slice(3)))
      : row),
  }
}

/** Servisten bir istek; 429, 5xx, ağ hatası, zaman aşımı ya da bozuk yanıtta null. Referrer ve kimlik bilgisi gitmez. */
async function ask(id, cache, timeoutMs, fetch) {
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), timeoutMs)
  try {
    const response = await fetch(SERVICE + encodeURIComponent(id), {
      referrerPolicy: 'no-referrer', credentials: 'omit', cache, signal: abort.signal,
    })
    if (!response.ok) return null
    const days = await response.json()
    return Array.isArray(days) && days.length ? days : null
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Gün listesi; alınamazsa null.
 * no-cache: servis beş gün saklamaya izin veriyor, yeni gelen günler o kadar gecikmesin.
 * force-cache: servise ulaşılamazsa tarayıcının önceki ziyaretten sakladığı resmî yanıt. Saklanan yoksa
 * istek yine ağa gider; storedMs bu yüzden kısa. Çevrimdışıyken ve bağlantı kesilince işe yarar, yanıt
 * gecikince yalnızca Safari'de. 429 ve 5xx gelince tarayıcı sakladığını bırakır, sonuç null kalır.
 * İçinde Ramazan günü olmayan eski yanıt "servis henüz vermiyor" demek değildir, alınamadı sayılır.
 */
export async function fetchOfficial(id, { timeoutMs = 6000, storedMs = 1000, fetch = globalThis.fetch } = {}) {
  const fresh = await ask(id, 'no-cache', timeoutMs, fetch)
  if (fresh) return fresh
  const stored = await ask(id, 'force-cache', storedMs, fetch)
  return overlay(Array.from({ length: DAYS }), stored).official.some(Boolean) ? stored : null
}

/** Bir ilçe bir ziyarette bir kez istenir; başarısız istek saklanmaz. */
export function loader(fetcher) {
  const answers = new Map()
  return id => {
    if (!answers.has(id)) {
      answers.set(id, fetcher(id).then(days => {
        if (!days) answers.delete(id)
        return days
      }))
    }
    return answers.get(id)
  }
}

/** Sitemizdeki resmî imsakiye dosyası; yüklenemezse ya da gecikirse null. */
export async function fetchTable(load, { timeoutMs = 6000 } = {}) {
  let timer
  try {
    const late = new Promise(resolve => { timer = setTimeout(resolve, timeoutMs, null) })
    return await Promise.race([load().then(module => module.default), late])
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

/**
 * İl merkezinin 29 günü resmî imsakiyeden gelir, servise istek gitmez. Öteki ilçeler ve dosyası
 * yüklenemeyen merkez servise sorulur; merkez için show({}) önce hesabın çizilmesini ister.
 */
export function source(loadTable, loadService) {
  return async ({ id, centre }, show) => {
    if (centre) {
      const rows = (await loadTable())?.[id]
      if (rows) return { rows }
      // Dosya beklenirken başka yer seçildiyse bırakılan merkez servise sorulmaz.
      if (show({}) === false) return {}
    }
    return { days: await loadService(id) }
  }
}

/** Önce draw(place), yanıt gelince draw(place, answer). Seçim değiştiyse eski yanıt çizilmez. */
export function chooser(load, draw) {
  let latest = 0
  return async place => {
    const mine = ++latest
    if (!place) return
    // false: seçim değişti, bu yer artık çizilmez.
    const show = answer => {
      if (mine !== latest) return false
      draw(place, answer)
      return true
    }
    draw(place)
    show(await load(place, show))
  }
}

const fold = text => text
  .normalize('NFC')
  .replace(/\u0307/g, '')
  .replace(/[ÇĞİIÖŞÜçğıöşü]/g, c => 'cgiiosucgiosu'['ÇĞİIÖŞÜçğıöşü'.indexOf(c)])
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '-')

/** 'konya-selcuklu'; il merkezi yalnızca il adıdır. */
export const slug = (il, ilce) => fold(il === ilce ? il : `${il}-${ilce}`)

/** rows: [il, ilçe, servis numarası, enlem, boylam]. */
export const find = (rows, hash) => {
  const address = folded(hash)
  return rows.find(([il, ilce]) => `#${slug(il, ilce)}` === address) ?? null
}

/** Adres parçası slug gibi katlanır; Safari Türkçe harfleri yüzde kodlu verir. */
function folded(hash) {
  let text = hash.slice(1)
  try {
    text = decodeURIComponent(text)
  } catch {
    // Bozuk yüzde dizisi: olduğu gibi katlanır.
  }
  // Sondaki tire: sohbette bağlantıya yapışan noktalama ya da boşluk.
  return `#${fold(text).replace(/-$/, '')}`
}

/** Listede olmayan bir ilçenin adresinde il merkezi gösterilirken yazan satır. */
export const unlisted = name => `Adresteki ilçe listede yok; ${name} vakitleri gösteriliyor.`

/** Adresteki satır. İli tanınan ama ilçesi listede olmayan adres il merkezini verir (missing). */
export function resolve(rows, hash) {
  const row = find(rows, hash)
  if (row) return { row, missing: false }
  const address = folded(hash)
  // En uzun il adı önce: tireli ya da başka bir adın başlangıcı olan il karışmaz.
  const [centre] = rows.filter(([il, ilce]) => il === ilce && address.startsWith(`#${slug(il, ilce)}-`))
    .sort((a, b) => b[0].length - a[0].length)
  return centre ? { row: centre, missing: true } : null
}

/** Paylaşılan çizelge sayfasının sheet nesnesi; böylece tablo ve geri sayım ortaktır. */
export function sheetFor([il, ilce], { rows, official }) {
  const count = official.filter(Boolean).length
  return {
    kind: 'r', start: START, tz: TZ, lang: 'tr', city: il === ilce ? il : `${ilce}, ${il}`,
    source: count === DAYS ? 'd' : count ? 'k' : 'h', rows, official,
  }
}

/**
 * Seçimin çizilecek hali. answer: {rows} resmî imsakiye; {days} servis yanıtı (null: alınamadı);
 * yok ya da {}: henüz bekleniyor.
 */
export function sheetOf(row, answer) {
  if (answer?.rows) {
    const official = answer.rows.map(() => true)
    return { state: 'done', sheet: { ...sheetFor(row, { rows: answer.rows, official }), kurul: true } }
  }
  const days = answer?.days
  return {
    state: days === undefined ? 'wait' : days ? 'done' : 'fail',
    sheet: sheetFor(row, overlay(computed(row[3], row[4]), days)),
  }
}

/** Din İşleri Yüksek Kurulu'nda yerin sayfası. Site numaraya bakar; adlar slug gibi yazılır. */
export const officialPage = ([il, ilce, id]) => `${KURUL}/${il === ilce ? fold(il) : `${fold(il)}/${fold(ilce)}`}/${id}`

/**
 * Tablonun üstündeki yazı. state: 'wait' | 'fail' | 'done'. Hesaplanan gün varsa resmî saatlerin yerini de
 * söyler; centre: il merkezi, dosyası yüklenemeyip hesaba düştüyse 8 Şubat'ınki aşağıdaki tablodadır.
 */
export function notice(state, official, nowMs, centre = false) {
  const text = [daysNotice(state, official, nowMs)]
  if (!official.every(Boolean)) {
    if (centre) text.push(FIRST_DAY_BELOW)
    if (state !== 'wait' && nowMs < RAMADAN_END) text.push(ALL_AT_KURUL)
  }
  return text.join(' ')
}

function daysNotice(state, official, nowMs) {
  const count = official.filter(Boolean).length
  if (state === 'wait') return 'Saatler şimdilik hesaplandı. Diyanet vakitleri isteniyor…'
  if (count === DAYS) return `${DAYS} günün hepsi Diyanet’ten.`
  if (count) return `${DAYS} günün ${count} günü Diyanet’ten, ${DAYS - count} günü hesaplandı. ${DIFFERS}`
  const all = `${DAYS} günün hepsi hesaplandı. ${DIFFERS}`
  if (state === 'fail') return `Diyanet vakitleri şu an alınamadı. ${all}`
  if (nowMs >= RAMADAN_END) return all
  // Yanıt geldi ama Ramazan'a uzanmıyor: servis yaklaşık 30 günü verir. Kurul'un sayfasında günlerin hepsi var.
  return `Bu sayfanın kullandığı hizmet Ramazan günlerini henüz vermiyor. ${all}`
}

/** Kurul bağlantısı nerede: hesaplanan gün varken tablonun üstündeki yazının altında, yoksa düğmelerin altında. */
const linkAbove = official => !official.every(Boolean)

const officialLink = (row, text, shown) =>
  `<p class="il-resmi"${shown ? '' : ' hidden'}><a href="${esc(officialPage(row))}" referrerpolicy="no-referrer">${text}</a></p>`

export function copyText(sheet, url) {
  const count = sheet.official.filter(Boolean).length
  let source = sheet.kurul ? `${METIN.tr.sourceD}, Din İşleri Yüksek Kurulu` : METIN.tr.sourceD
  let mark = () => ''
  if (!count) source = `Vakitler hesaplandı, Diyanet vakitleri değil. ${VARIES}`
  else if (count < DAYS) {
    // Karışık tabloda hangi günün hesap olduğu satırında görünür. Yıldız olmaz: WhatsApp "* " satırını madde yapar.
    mark = i => sheet.official[i] ? '' : ' (h)'
    source = `(h) Hesaplanan gün. ${VARIES}\n${count} gün Diyanet’ten, ${DAYS - count} gün hesaplandı.`
  }
  return `${plainText(sheet, source, mark)}\n${url}`
}

/** Liste yüklenirse start(satırlar), yüklenemezse fail(söylenecek cümle). */
export async function boot(load, start, fail) {
  let data
  try {
    data = await load()
  } catch {
    fail(NO_LIST)
    return
  }
  start(data.default)
}

// ---- DOM katmanı ----

const LINK = 'Bağlantıyı kopyala'

function heading(row, missing) {
  const city = esc(sheetFor(row, { rows: [], official: [] }).city)
  return `<h2>${city}</h2>${missing ? `<p class="il-ipucu">${esc(unlisted(row[0]))}</p>` : ''}`
}

export function skeleton(sheet, row, missing) {
  const above = linkAbove(sheet.official)
  return `${heading(row, missing)}<div id="cz-sayac"></div>`
    + (clocksDiffer(sheet, Date.now(), Intl.DateTimeFormat().resolvedOptions().timeZone)
      ? '<p class="il-dilim">Saatler Türkiye saatiyle.</p>' : '')
    + `<button type="button" class="cz-bugune" hidden>${METIN.tr.today}</button>`
    + '<p class="il-not" role="status"></p>'
    + officialLink(row, 'Resmî sayfayı açın', above)
    + '<div class="il-cizelge"></div>'
    + `<div class="cz-dugmeler"><button type="button" class="cz-kopyala il-baglanti">${LINK}</button>`
    + `<button type="button" class="cz-kopyala il-metin">${METIN.tr.copy}</button></div>`
    + '<p class="cz-durum" role="status"></p>'
    + officialLink(row, 'Din İşleri Yüksek Kurulu’nun sayfasında görün', !above)
}

function start(form, result, rows) {
  const [province, district] = form.querySelectorAll('select')
  const clockwork = ticker(result)
  const clipboard = copier(result)
  let sheet = null
  let address = ''

  function draw({ row, missing, centre }, answer) {
    if (!answer) {
      clipboard.reset()
      // Merkezde önce hesap gösterilmez: dosya gelince değişecek bir saat okunmasın.
      if (centre) {
        sheet = null
        clockwork.watch(null)
        result.innerHTML = `${heading(row, missing)}<p class="il-not" role="status">Vakitler yükleniyor…</p>`
        result.hidden = false
        return
      }
      result.innerHTML = ''
    }
    const next = sheetOf(row, answer)
    sheet = next.sheet
    if (!result.querySelector('.il-cizelge')) {
      result.innerHTML = skeleton(sheet, row, missing)
      result.hidden = false
    }
    result.querySelector('.il-not').textContent = notice(next.state, sheet.official, Date.now(), centre)
    const [above, below] = result.querySelectorAll('.il-resmi')
    above.hidden = !linkAbove(sheet.official)
    below.hidden = !above.hidden
    // Yalnızca tablo yeniden yazılır: sayfa kaymaz, düğmelerdeki odak kalır.
    result.querySelector('.il-cizelge').innerHTML =
      tableHTML(sheet, todayIndex(sheet, Date.now()), i => `<small>${sheet.official[i] ? 'Diyanet' : 'hesaplandı'}</small>`)
    clockwork.watch(sheet)
  }

  const tables = loader(() => fetchTable(() => import('./ramazan-veri.js')))
  const choose = chooser(source(() => tables('ramazan'), loader(fetchOfficial)), draw)

  function select(row, missing = false) {
    address = row ? slug(row[0], row[1]) : ''
    choose(row && { id: row[2], row, missing, centre: row[0] === row[1] })
    if (row) return
    sheet = null
    clockwork.watch(null)
    result.hidden = true
    result.innerHTML = ''
  }

  const option = (value, text) => new Option(text, value)

  function fillDistricts(il) {
    const own = rows.filter(row => row[0] === il)   // liste build.py'de sıralanır
    district.replaceChildren(...own.map(row => option(row[2], row[1])))
    if (!own.length) district.replaceChildren(option('', 'Önce il seçin'))
    district.disabled = !own.length
  }

  /** Adresteki seçimi uygular; tanınmayan adres boş seçicidir. */
  function fromAddress() {
    const found = resolve(rows, location.hash)
    const row = found?.row
    province.value = row ? row[0] : ''
    fillDistricts(province.value)
    if (row) district.value = row[2]
    select(row, found?.missing)
  }

  /** Geçmişe yeni kayıt eklenmez: geri düğmesi önceki sayfaya döner. */
  function chosen() {
    const row = rows.find(r => r[2] === district.value) ?? null
    select(row)
    history.replaceState(null, '', row ? `#${address}` : location.pathname + location.search)
  }

  province.replaceChildren(option('', 'İl seçin'), ...[...new Set(rows.map(row => row[0]))].map(il => option(il, il)))
  province.addEventListener('change', () => {
    fillDistricts(province.value)
    const centre = rows.find(row => row[0] === province.value && row[1] === province.value)
    if (centre) district.value = centre[2]
    chosen()
  })
  district.addEventListener('change', chosen)

  result.addEventListener('click', event => {
    const button = event.target.closest('button')
    if (!button) return
    const url = `${location.origin}${location.pathname}#${address}`
    if (button.classList.contains('il-baglanti')) {
      clipboard.copy(button, url, { lang: 'tr', label: LINK, name: 'Sayfanın bağlantısı' })
    }
    if (button.classList.contains('il-metin')) {
      clipboard.copy(button, copyText(sheet, url), { lang: 'tr', label: METIN.tr.copy, name: `${sheet.city} imsakiyesi` })
    }
    if (button.classList.contains('cz-bugune')) result.querySelector('.cz-bugun')?.scrollIntoView({ block: 'center' })
  })

  addEventListener('hashchange', fromAddress)
  document.addEventListener('visibilitychange', clockwork.tick)
  addEventListener('pageshow', clockwork.tick)
  fromAddress()
  form.hidden = false
}

const form = typeof document !== 'undefined' && document.getElementById('il-sec')
if (form) {
  // 869 ilçelik liste build.py ile web/data/ilceler.json'dan üretilir.
  boot(() => import('./ilce-veri.js'), rows => start(form, document.getElementById('il-sonuc'), rows), message => {
    const p = Object.assign(document.createElement('p'), { className: 'il-yok', textContent: message })
    p.setAttribute('role', 'alert')
    form.replaceWith(p)
  })
}
