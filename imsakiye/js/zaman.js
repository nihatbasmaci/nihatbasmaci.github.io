// Şehrin saatiyle çalışma. Tarihler 'yyyy-mm-dd', vakitler o günün başından dakika (1440'ı aşabilir).

const formatters = new Map()

/** Bilinmeyen saat diliminde RangeError fırlatır. */
function formatter(tz) {
  let format = formatters.get(tz)
  if (!format) {
    format = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23',
      year: 'numeric', month: 'numeric', day: 'numeric',
      hour: 'numeric', minute: 'numeric', second: 'numeric',
    })
    formatters.set(tz, format)
  }
  return format
}

/** Verilen andaki şehir saati, UTC imiş gibi epoch ms (saniye çözünürlüğünde). */
function wallClock(ms, tz) {
  const p = {}
  for (const { type, value } of formatter(tz).formatToParts(ms)) p[type] = Number(value)
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second)
}

const offset = (ms, tz) => wallClock(ms, tz) - Math.floor(ms / 1000) * 1000

const midnightUTC = dateISO => Date.parse(`${dateISO}T00:00:00Z`)

export function instant(dateISO, minutes, tz) {
  const wall = midnightUTC(dateISO) + minutes * 60000
  // Fark önce yaklaşık anda bulunur, sonra bulunan anda düzeltilir (yaz saati geçişleri).
  const guess = wall - offset(wall, tz)
  return wall - offset(guess, tz)
}

const DAY = 86400000
const dateAfter = (dateISO, days) => new Date(midnightUTC(dateISO) + days * DAY).toISOString().slice(0, 10)

const TARGETS = [['imsak', 0], ['aksam', 4]]   // satırdaki sütunlar

export function nextTarget(sheet, nowMs) {
  const { start, tz, rows } = sheet
  const today = Math.floor(wallClock(nowMs, tz) / DAY) * DAY
  const startsInDays = (midnightUTC(start) - today) / DAY
  // Arifede, ilk satırın akşam saati geçince ilk imsaka sayılmaya başlanır.
  if (startsInDays > 0 && nowMs < instant(dateAfter(start, -1), rows[0][4], tz)) return { startsInDays }

  let next = null
  rows.forEach((row, dayIndex) => {
    const date = dateAfter(start, dayIndex)
    for (const [name, column] of TARGETS) {
      const at = instant(date, row[column], tz)
      if (at > nowMs && (!next || at < next.at)) next = { name, at, dayIndex }
    }
  })
  return next
}
