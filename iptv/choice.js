// Optional local picker. The full comparison remains available without scripts.
const picker = document.querySelector('#choose')
const device = picker.querySelector('#device')
const goal = picker.querySelector('#goal')
const answers = picker.querySelectorAll('[data-answer]')
function showAnswer() {
  const key = device.value + '-' + goal.value
  for (const item of answers) item.hidden = item.dataset.answer !== key
}
picker.addEventListener('change', showAnswer)
window.addEventListener('pageshow', showAnswer)
showAnswer()
picker.hidden = false
document.querySelector('.jump').hidden = false
