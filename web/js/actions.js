'use strict'
function download() {
  const n = M.get(active),
    safe = (s) =>
      String(s)
        .replace(/[{}\\]/g, '')
        .replace(/([&%#_$])/g, '\\$1')
  const str =
    '@misc{whu' +
    (n.doi || n.id).replace(/\W/g, '') +
    ',\n  title = {{' +
    safe(n.t) +
    '}},\n  url = {' +
    n.url +
    '}' +
    (n.year ? ',\n  year = {' + Number(n.year) + '}' : '') +
    (n.doi ? ',\n  doi = {' + n.doi + '}' : '') +
    '\n}\n'
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([str], { type: 'text/plain' }))
  a.download = 'dataset.bib'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
function reset() {
  historyNodes = []
  mode('home')
  $('#filters').hidden = true
  $('#prev').disabled = true
  historyNodes = []
}
function centerMobile() {
  if (innerWidth <= 820)
    $('#visual').scrollIntoView({ behavior: 'smooth', block: 'start' })
}

document.addEventListener('click', (ev) => {
  const b = ev.target.closest('button,a')
  if (!b || !root) return
  const d = b.dataset
  if (d.view) mode(d.view)
  if (d.tab || d.kind) {
    if (view !== 'home') {
      mode('home', false)
      filtersReset()
    }
    tab = d.tab || d.kind
    page = 0
    results(false)
    if (list.length) select(list[0].id)
  }
  if (d.page) {
    page += Number(d.page)
    drawList()
    $('#items').scrollTop = 0
    $('#results').scrollIntoView({ block: 'start' })
  }
  if (d.pick) {
    filtersReset()
    if (view === 'campus') mode('home', false)
    tab = M.get(d.pick).k
    results()
    select(d.pick)
    centerMobile()
  }
  if (d.row || d.go) {
    select(d.row || d.go)
    if (innerWidth > 820 && $('#visual').getBoundingClientRect().top < 0)
      $('#visual').scrollIntoView({ block: 'start', behavior: 'smooth' })
    centerMobile()
  }
  if (d.unit) lookup(d.unit)
  if (d.live) {
    mode('campus')
    $('#liveName').focus()
  }
  if (d.action === 'reset') reset()
  switch (b.id) {
    case 'brand':
      ev.preventDefault()
      reset()
      break
    case 'read':
      $('#detail').scrollIntoView({ block: 'nearest', behavior: 'smooth' })
      break
    case 'prev':
      if (historyNodes.length) select(historyNodes.pop(), false)
      break
    case 'reset':
      reset()
      break
    case 'clear':
      filtersReset()
      results(true)
      break
    case 'advanced':
      $('#filters').hidden = !$('#filters').hidden
      break
    case 'expand':
      mode(view === 'graph' ? 'home' : 'graph', false)
      break
    case 'origin':
      $('dialog').showModal()
      break
    case 'close':
      $('dialog').close()
      break
    case 'plus':
    case 'minus':
      cy.zoom({
        level: cy.zoom() * (b.id === 'plus' ? 1.22 : 0.82),
        renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 },
      })
      break
    case 'fit':
      graph()
      break
    case 'more':
      cap += 30
      rows()
      break
    case 'bib':
      download()
      break
    case 'lookup':
      lookup()
      break
    case 'copy':
      navigator.clipboard
        .writeText(
          location.origin +
            location.pathname +
            '#id=' +
            encodeURIComponent(active),
        )
        .then(() => (b.textContent = '已复制'))
        .catch(() => (b.textContent = '请复制地址栏链接'))
      break
  }
})
document.addEventListener('change', (e) => {
  switch (e.target.id) {
    case 'scope':
    case 'year':
    case 'relation':
    case 'sort':
      doSearch()
      break
    case 'depth':
      graph()
      break
    case 'kind':
      filter = e.target.value
      cap = 12
      rows()
      break
  }
})
let typing, resize
$('#q').oninput = () => {
  clearTimeout(typing)
  typing = setTimeout(doSearch, 280)
}
$('#search').onsubmit = (e) => {
  e.preventDefault()
  clearTimeout(typing)
  doSearch()
}
document.oninput = (e) => {
  if (e.target.id === 'within') {
    query = e.target.value
    cap = 12
    rows()
  }
}
window.onresize = () => {
  clearTimeout(resize)
  resize = setTimeout(graph, 160)
}
$('dialog').onclick = (e) => {
  if (
    e.target === $('dialog') &&
    e.clientX < $('dialog').getBoundingClientRect().left
  )
    $('dialog').close()
}
mode('home', false)
load().catch((e) => {
  $('#status').textContent = '目录载入失败，请刷新重试'
  console.error(e)
})
