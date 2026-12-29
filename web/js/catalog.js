'use strict'
const $ = (s) => document.querySelector(s),
  esc = (s) =>
    String(s ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;')
const token = (s) =>
  String(s ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s\p{P}]+/gu, '')
const types = ['数据集', '论文', '团队', '学者', '论文线索'],
  colors = {
    学者: '#B26434',
    数据集: '#00755D',
    论文: '#3469B0',
    团队: '#7753AB',
    论文线索: '#687688',
    版本与子集: '#00889D',
  }
const weight = [
  '公开成员',
  '课题组负责人',
  '学术指导',
  '实验使用',
  '基准论文',
  '来源论文',
  '题名匹配',
  '团队收录',
  '项目收录',
  '共同论文',
  '补充材料',
  '目录论文',
  '关联版本',
  '包含子集',
  '关联线索',
  '相近数据',
]
let data,
  all,
  cy,
  view = 'home',
  tab = '数据集',
  page = 0,
  root,
  active,
  historyNodes = [],
  list = [],
  cap = 12,
  filter = '',
  query = '',
  liveId = 0
const M = new Map(),
  adj = new Map(),
  rel = (i) => adj.get(i) || [],
  name = (i) => M.get(i)?.t || '',
  stat = (n) => n.toLocaleString('zh-CN')
const actions = (id, label) =>
  '<button data-go="' + esc(id) + '">' + esc(label) + '</button>'
function link(url, t) {
  return /^https:\/\//.test(url)
    ? '<a target="_blank" rel="noreferrer" href="' +
        esc(url) +
        '">' +
        esc(t) +
        ' ↗</a>'
    : ''
}
const cite = (doi, dc) =>
  link(
    'https://tex.whu.edu.cn/library#doi=' +
      encodeURIComponent(doi) +
      (dc ? '&registry=datacite' : ''),
    '在 TeX 引用',
  )
function connect(a, b, r, note) {
  if (!M.has(a) || !M.has(b)) return
  adj.get(a).push({ id: b, r, note, from: a, to: b })
  adj.get(b).push({ id: a, r, note, from: a, to: b })
}
function register(n) {
  M.set(n.id, n)
  adj.set(n.id, [])
}
function enrich(n) {
  const edges = rel(n.id)
  edges.sort((a, b) => weight.indexOf(a.r) - weight.indexOf(b.r))
  n.peers = edges
    .filter((e) => !['关联线索', '相近数据'].includes(e.r))
    .map((e) => name(e.id))
    .join(' ')
  n.str = token(
    [
      n.t,
      n.search,
      n.unit,
      n.doi,
      n.desc,
      n.topic,
      n.authors?.join(' '),
      n.year,
      n.versions?.join(' '),
    ].join(' '),
  )
  n.extra = token(n.peers)
  n.score = edges.length
}
async function load() {
  const res = await fetch('catalog.json')
  if (!res.ok) throw Error()
  data = await res.json()
  data.nodes.forEach(register)
  for (const e of data.edges) connect(...e)
  all = [...M.values()]
  for (const n of all) {
    if (n.k !== '数据集') continue
    for (const v of n.versions || []) {
      if (!v || v === n.doi) continue
      const id = 'version:' + n.id + ':' + v
      if (M.has(id)) continue
      const code = v.startsWith('10.') ? v : ''
      register({
        id,
        k: '版本与子集',
        t: v,
        source: n.source,
        doi: code,
        url: code ? 'https://doi.org/' + v : n.url,
        unit: n.t,
        desc: '该项归属于数据集条目，获取条件以来源页为准。',
      })
      connect(
        n.id,
        id,
        code ? '关联版本' : '包含子集',
        '见数据集来源页或 DOI 版本记录。',
      )
    }
  }
  M.forEach(enrich)
  $('#metrics').innerHTML = types
    .slice(0, 4)
    .map(
      (k) =>
        '<button data-kind="' +
        k +
        '"><b>' +
        stat(all.filter((n) => n.k === k).length) +
        '</b><small>' +
        ({ 学者: '学者及合作线索', 团队: '团队入口' }[k] || k) +
        '</small></button>',
    )
    .join('')
  for (const v of weight) $('#relation').add(new Option(v, v))
  for (const v of [
    ...new Set(
      all
        .map((n) => +n.year)
        .filter((y) => y >= 1900 && y <= new Date().getFullYear()),
    ),
  ].sort((a, b) => b - a))
    $('#year').add(new Option(v, v))
  $('#sources').innerHTML =
    '<h3>公开目录</h3><p>公开页面只包含数据集、公开论文、公开团队与公开成员信息。数据集、论文、团队和学者条目均可回到原始来源核对；机构署名不等于数据所有权，获取与许可条件以原始来源为准。</p><h3>校内多模库</h3><p>校内查询按需连接受 DataGov 登录权限保护的 BigDipper 接口。查询结果只在当前页面使用，点击“清除本次查询”或刷新页面即移除；公开数据包不包含校内师生记录。</p><h3>关系如何判读</h3><p>来源论文指资源页列出的文献；实验使用必须有可回到论文正文的证据。题名匹配和相近数据只是关联线索，不等于引用或使用。图中仅显示部分邻居，完整关系可在详情中翻阅。</p>'
  $('#legend').innerHTML = Object.keys(colors)
    .map((k) => '<span style="--c:' + colors[k] + '">' + k + '</span>')
    .join('')
  const id = new URLSearchParams(location.hash.slice(1)).get('id')
  select(M.has(id) ? id : 'd:building', false)
  results()
}
function filtersReset() {
  $('#scope').value =
    $('#year').value =
    $('#relation').value =
    $('#q').value =
      ''
  $('#sort').selectedIndex = 0
  page = 0
}
function doSearch() {
  if (view !== 'home') mode('home', false)
  page = 0
  results(true)
}
function results(move = false) {
  const words = $('#q').value.trim().split(/\s+/).map(token).filter(Boolean),
    scope = $('#scope').value,
    y = $('#year').value,
    r = $('#relation').value
  const hits = all.filter(
    (n) =>
      (view !== 'campus' || n.records) &&
      (!scope ||
        scope === n.source ||
        (scope === '校内多模库' &&
          rel(n.id).some((x) => ['共同论文', '题名匹配'].includes(x.r)))) &&
      (!y || String(n.year) === y) &&
      (!r || rel(n.id).some((e) => e.r === r)) &&
      words.every((w) => n.str.includes(w) || n.extra.includes(w)),
  )
  const totals = Object.fromEntries(types.map((t) => [t, 0]))
  for (const n of hits) totals[n.k]++
  if (move && words.length) {
    const exact = hits.find(
      (n) => token(n.t) === words.join('') || token(n.doi) === words.join(''),
    )
    if (exact) tab = exact.k
  }
  if (
    move &&
    words.length &&
    totals[tab] &&
    !hits.some((n) => n.k === tab && words.every((w) => n.str.includes(w)))
  ) {
    const direct = hits.find((n) => words.every((w) => n.str.includes(w)))
    if (direct) tab = direct.k
  }
  if (move && !totals[tab]) tab = types.find((k) => totals[k]) || tab
  $('#tabs').innerHTML = types
    .map(
      (k) =>
        '<button data-tab="' +
        k +
        '" class="' +
        (tab === k ? 'on' : '') +
        '">' +
        k +
        (words.length ? ' ' + totals[k] : '') +
        '</button>',
    )
    .join('')
  list = hits.filter((n) => n.k === tab)
  const priority = (n) =>
    words.length
      ? token(n.t) === words.join('') || token(n.doi) === words.join('')
        ? 0
        : words.every((w) => n.str.includes(w))
          ? 1
          : 3
      : 0
  if ($('#sort').selectedIndex === 1)
    list.sort((a, b) => (b.year || 0) - (a.year || 0))
  else if ($('#sort').selectedIndex === 2)
    list.sort((a, b) => b.score - a.score)
  else if (words.length) list.sort((a, b) => priority(a) - priority(b))
  else if (tab === '数据集')
    list.sort(
      (a, b) => Number(b.id === 'd:building') - Number(a.id === 'd:building'),
    )
  page = Math.min(page, Math.max(0, Math.ceil(list.length / 8) - 1))
  drawList()
  if (move && list.length) select(list[0].id)
  if (!list.length && view !== 'graph') {
    $('#visual').hidden = $('#detail').hidden = true
  } else $('#visual').hidden = $('#detail').hidden = false
}
function drawList() {
  $('#status').textContent = stat(list.length) + ' 条' + tab
  $('#items').innerHTML =
    list
      .slice(page * 8, page * 8 + 8)
      .map((n) => {
        const lines = [n.unit, n.topic, n.year, n.source].filter(Boolean)
        const tags = n.records
          ? n.records + ' 条目录记录'
          : n.k === '团队'
            ? rel(n.id).filter((e) => M.get(e.id).k === '数据集').length +
              ' 个关联数据集'
            : n.score + ' 条直接关系'
        return (
          '<button data-row="' +
          esc(n.id) +
          '" class="item ' +
          (n.id === root ? 'active' : '') +
          '"><b>' +
          esc(n.t) +
          '</b><span>' +
          esc(lines.join(' · ')) +
          '</span><small>' +
          tags +
          (rel(n.id).some((e) => e.r === '实验使用') ? '　有使用证据' : '') +
          '</small></button>'
        )
      })
      .join('') ||
    '<div class="blank"><p>没有匹配结果。试试其他类型或清除筛选。</p><button data-action="reset">查看精选目录</button></div>'
  $('#pages').innerHTML =
    '<button data-page="-1" ' +
    (!page ? 'disabled' : '') +
    '>← 上一页</button><small>' +
    (list.length ? page + 1 : 0) +
    ' / ' +
    Math.ceil(list.length / 8) +
    '</small><button data-page="1" ' +
    ((page + 1) * 8 >= list.length ? 'disabled' : '') +
    '>下一页 →</button>'
}
function select(id, remember = true) {
  if (!M.has(id)) return
  if (remember && root && root !== id) historyNodes.push(root)
  $('#peek').hidden = true
  root = active = id
  filter = query = ''
  cap = 12
  $('#visual').hidden = $('#detail').hidden = false
  history.replaceState(null, '', '#id=' + encodeURIComponent(id))
  $('#subject').textContent = name(id)
  $('#subject').title = name(id)
  $('#prev').disabled = !historyNodes.length
  $('#crumb').textContent =
    '成果关系图　/　' + M.get(id).k + '　·　' + rel(id).length + ' 条直接关系'
  for (const a of document.querySelectorAll('[data-row]'))
    a.classList.toggle('active', a.dataset.row === id)
  graph()
  detail()
}
function mode(v, choose = true) {
  view = v
  document.body.classList.toggle('graphmode', v === 'graph')
  $('#camp').hidden = v !== 'campus'
  for (const a of document.querySelectorAll('[data-view]'))
    a.classList.toggle('on', a.dataset.view === v)
  $('#expand').textContent = v === 'graph' ? '返回列表' : '放大图谱'
  if (v === 'campus') campus()
  if (choose && v !== 'graph') {
    filtersReset()
    tab = v === 'campus' ? '学者' : '数据集'
    if (v === 'campus') $('#scope').value = '校内多模库'
    results(true)
  }
  if (root) {
    $('#visual').hidden = $('#detail').hidden = false
    graph()
  }
}
