(() => {
  const form = document.querySelector('#calculator')
  const get = key => form.querySelector('#drawer-' + key)
  const tr = document.documentElement.lang === 'tr'
  const fields = [...form.querySelectorAll('input')]
  const format = tr
    ? /^(?:\d{1,9}|\d{1,3}(?:\.\d{3}){1,2})(?:,\d{1,2})?$/
    : /^(?:\d{1,9}|\d{1,3}(?:,\d{3}){1,2})(?:\.\d{1,2})?$/

  // Validate before removing thousands separators. Keep the arithmetic in minor units.
  function read(field) {
    const raw = field.value.trim() || (field.required ? '' : '0')
    const valid = format.test(raw)
    field.setAttribute('aria-invalid', String(!valid))
    if (!valid) return NaN
    const [whole, fraction = ''] = raw.replaceAll(tr ? '.' : ',', '').split(tr ? ',' : '.')
    return Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  }

  function update() {
    const amounts = Object.fromEntries(fields.map(field => [field.id.replace('drawer-', ''), read(field)]))
    const valid = Object.values(amounts).every(Number.isFinite)
    get('error').hidden = valid
    get('print').disabled = !valid
    if (!valid) {
      for (const key of ['sales', 'expected', 'delta']) get(key).textContent = '—'
      return
    }

    const {opening, counted, cash, card, expense, collection, out} = amounts
    const expected = opening + cash + collection - expense - out
    const delta = counted - expected
    const formatter = new Intl.NumberFormat(tr ? 'tr-TR' : 'en', {
      style: 'currency', currency: get('currency').value, currencyDisplay: 'narrowSymbol'
    })
    const money = cents => formatter.format(cents / 100)
    get('sales').textContent = money(cash + card)
    get('expected').textContent = money(expected)
    const state = Math.sign(delta) + 1
    const label = tr ? ['eksik', 'denk', 'fazla'] : ['short', 'balanced', 'over']
    get('delta').textContent = money(Math.abs(delta)) + ' ' + label[state]
  }

  form.addEventListener('input', update)
  form.addEventListener('submit', event => event.preventDefault())
  // The browser restores default values after dispatching the reset event.
  form.addEventListener('reset', () => setTimeout(update, 0))
  get('print').addEventListener('click', () => window.print())
  update()
  form.hidden = false
})()
