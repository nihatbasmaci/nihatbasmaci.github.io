(() => {
  const form = document.getElementById('calculator')
  const get = name => document.getElementById('price-' + name)
  const tr = document.documentElement.lang === 'tr'
  const money = new Intl.NumberFormat(tr ? 'tr-TR' : 'en-US', {
    style: 'currency', currency: tr ? 'TRY' : 'USD'
  })

  function read(name) {
    const input = get(name)
    const value = input.value.trim()
    const units = name === 'qty'
    const valid = units ? /^\d{1,5}$/.test(value) && Number(value) > 0
      : (tr ? /^\d{1,7}(,\d{1,2})?$/ : /^\d{1,7}(\.\d{1,2})?$/).test(value)
    input.setAttribute('aria-invalid', String(!valid))
    return !valid ? NaN : units ? Number(value) : Math.round(Number(value.replace(',', '.')) * 100)
  }

  function update() {
    // Keep cents and hundredths of a percent intact. Round only the final asking price up.
    const [cost, qty, ship, pack, fee, margin] = ['cost','qty','ship','pack','fee','margin'].map(read)
    const share = 10000 - fee - margin
    const batch = (cost + pack) * qty + ship
    if (share <= 0) {
      for (const id of ['fee','margin']) get(id).setAttribute('aria-invalid', 'true')
    }
    const ok = Number.isFinite(batch) && share > 0
    get('error').hidden = ok
    get('print').disabled = !ok
    if (!ok) {
      get('unit').textContent = get('result').textContent = '—'
      return
    }
    const divisor = BigInt(qty * share)
    const cents = (BigInt(batch) * 10000n + divisor - 1n) / divisor
    get('unit').textContent = money.format(Math.round(batch / qty) / 100)
    get('result').textContent = money.format(Number(cents) / 100)
  }
  form.addEventListener('input', update)
  form.addEventListener('reset', () => setTimeout(update, 0))
  form.addEventListener('submit', event => event.preventDefault())
  get('print').addEventListener('click', () => window.print())
  update()
  form.hidden = false
})()
