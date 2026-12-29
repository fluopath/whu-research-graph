'use strict'
function short(n) {
  const s = n.t.replace(/^(A |An |The )/i, '')
  if (n.id === 'd:building') return 'WHU Building\nDataset'
  const max = /[\u4e00-\u9fa5]/.test(s) ? 9 : 17
  if (s.length <= max) return s
  let br = s.lastIndexOf(' ', max)
  if (br < max * 0.42) br = max
  return (
    s.slice(0, br) +
    '\n' +
    s.slice(br, br + max).trim() +
    (s.length > br + max ? '…' : '')
  )
}
function graph() {
  if (!root || $('#visual').hidden) return
  cy?.destroy()
  const box = $('#graph'),
    W = box.clientWidth,
    H = box.clientHeight,
    compact = W < 540
  const shown = new Map([[root, 0]]),
    es = [],
    depth = +$('#depth').value
  const max = compact ? 4 : view === 'graph' && W > 810 ? 10 : 6
  const seenKinds = new Set()
  const branches = rel(root).filter(
    (e) => !seenKinds.has(e.r) && seenKinds.add(e.r),
  )
  const pick = [...new Set([...branches, ...rel(root)])]
  function take(e, level) {
    if (shown.has(e.id)) return false
    shown.set(e.id, level)
    es.push(e)
    return true
  }
  for (const e of pick) {
    if (
      shown.size - 1 >=
      max -
        (depth === 2 &&
        max >= 6 &&
        pick.some((v) =>
          rel(v.id).some(
            (z) => z.id !== root && !['相近数据', '关联线索'].includes(z.r),
          ),
        )
          ? 2
          : 0)
    )
      break
    take(e, 1)
  }
  function entriesDuplicate(i) {
    return (
      M.get(i).k === '学者' &&
      [...shown.keys()].some((k) => name(k) === name(i))
    )
  }
  if (depth === 2) {
    for (const id of [...shown.keys()]
      .slice(1)
      .sort(
        (a, b) =>
          (M.get(a).k === '论文' ? 0 : 1) - (M.get(b).k === '论文' ? 0 : 1),
      )) {
      if (shown.size >= max + 1) break
      const edge = rel(id).find(
        (x) =>
          !shown.has(x.id) &&
          !['相近数据', '关联线索'].includes(x.r) &&
          !entriesDuplicate(x.id),
      )
      if (edge) take(edge, 2)
    }
  }
  for (const id of shown.keys())
    for (const e of rel(id)) {
      if (
        !shown.has(e.id) ||
        e.from !== id ||
        es.some((v) => v.from === e.from && v.to === e.to) ||
        e.r === '相近数据'
      )
        continue
      if (
        (['题名匹配', '共同论文'].includes(e.r) &&
          shown.get(id) === 1 &&
          shown.get(e.id) === 1) ||
        (root === 'd:building' && e.r === '公开成员')
      )
        es.push(e)
    }
  const entries = [...shown.keys()],
    pos = new Map([[root, { x: W / 2, y: H / 2 }]]),
    r1 = entries.filter((i) => shown.get(i) === 1),
    r2 = entries.filter((i) => shown.get(i) === 2)
  const slots = compact
    ? [
        [0.25, 0.17],
        [0.75, 0.17],
        [0.23, 0.8],
        [0.77, 0.8],
      ]
    : max > 6
      ? [
          [0.2, 0.14],
          [0.5, 0.115],
          [0.8, 0.14],
          [0.89, 0.355],
          [0.89, 0.63],
          [0.78, 0.83],
          [0.5, 0.85],
          [0.22, 0.83],
          [0.11, 0.63],
          [0.11, 0.355],
        ]
      : [
          [0.21, 0.19],
          [0.5, 0.135],
          [0.79, 0.19],
          [0.79, 0.76],
          [0.5, 0.815],
          [0.21, 0.76],
        ]
  const panes = slots.slice()
  function put(id, idx) {
    const [x, y] = panes.splice(idx, 1)[0]
    pos.set(id, { x: x * W, y: y * H })
  }
  r1.forEach((id, i) => {
    const target =
      slots[
        slots.length === 6 && r1.length === 4
          ? [0, 2, 3, 5][i]
          : Math.floor((i * slots.length) / r1.length)
      ]
    put(id, panes.indexOf(target))
  })
  for (const id of r2) {
    const edge = es.find((e) => e.id === id),
      p = pos.get(edge.from === id ? edge.to : edge.from)
    const distance = ([x, y]) => Math.hypot(x * W - p.x, y * H - p.y)
    put(
      id,
      panes.indexOf([...panes].sort((a, b) => distance(a) - distance(b))[0]),
    )
  }
  if (root === 'd:building' && !compact && depth === 2) {
    const xy = [
      [0.5, 0.46],
      [0.17, 0.2],
      [0.68, 0.14],
      [0.68, 0.76],
      [0.17, 0.73],
    ]
    r1.forEach((id, i) => {
      const [x, y] = xy[i + 1]
      pos.set(id, { x: x * W, y: y * H })
    })
    r2.forEach((id, i) => {
      const [x, y] = M.get(id).k === '学者' ? [0.885, 0.44] : [0.42, 0.805]
      pos.set(id, { x: x * W, y: y * H })
    })
  }
  const ids = new Map(entries.map((k, i) => [k, 'n' + i]))
  const nodes = entries.map((id) => ({
    data: {
      id: ids.get(id),
      raw: id,
      label: short(M.get(id)),
      color: colors[M.get(id).k],
      size: id === root ? 44 : shown.get(id) === 1 ? 29 : 20,
    },
    position: pos.get(id),
  }))
  const edges = es.map((e, i) => ({
    data: {
      id: 'e' + i,
      source: ids.get(e.from),
      target: ids.get(e.to),
      label: e.r,
      ix: i,
    },
  }))
  cy = cytoscape({
    container: box,
    elements: [...nodes, ...edges],
    layout: { name: 'preset', fit: false },
    minZoom: 0.35,
    maxZoom: 3,
    wheelSensitivity: 0.24,
    boxSelectionEnabled: false,
    style: [
      {
        selector: 'node',
        style: {
          'background-color': 'data(color)',
          width: 'data(size)',
          height: 'data(size)',
          label: 'data(label)',
          'font-family': 'Microsoft YaHei, sans-serif',
          'font-size': compact ? 11 : 13,
          'font-weight': 550,
          color: '#183634',
          'text-wrap': 'wrap',
          'text-valign': 'bottom',
          'text-margin-y': 5,
          'text-background-color': '#fbfdfc',
          'text-background-opacity': 0.94,
          'text-background-padding': 2,
          'border-width': 2,
          'border-color': '#fff',
          'overlay-opacity': 0,
        },
      },
      {
        selector: '#n0',
        style: {
          'border-color': '#cfede2',
          'border-width': 5,
          'font-weight': 700,
          'font-size': compact ? 11 : 14,
        },
      },
      {
        selector: 'edge',
        style: {
          width: 1.45,
          'line-color': '#9ab7ae',
          'target-arrow-shape': 'triangle',
          'target-arrow-color': '#83a89b',
          'curve-style': 'bezier',
          label: 'data(label)',
          'font-size': compact ? 10 : 12,
          'font-family': 'Microsoft YaHei, sans-serif',
          color: '#49675e',
          'text-background-color': '#fbfdfc',
          'text-background-opacity': 1,
          'text-background-padding': 3,
          'overlay-opacity': 0,
        },
      },
      {
        selector:
          'edge[label="题名匹配"],edge[label="相近数据"],edge[label="关联线索"]',
        style: { 'line-style': 'dashed' },
      },
      {
        selector: ':selected',
        style: {
          'border-color': '#d99940',
          'border-width': 4,
          'line-color': '#008560',
          color: '#006648',
        },
      },
    ],
  })
  $('#empty').hidden = entries.length > 1
  $('#empty').textContent = '此条目暂无核验关系，可查看下方原始来源。'
  $('#tip').textContent =
    '显示 ' +
    (entries.length - 1) +
    ' 个邻居 · 单击查看，双击展开，拖动排布，滚轮缩放'
  cy.on('tap', 'node', (e) => inspect(e.target.data('raw')))
  cy.on('dbltap', 'node', (e) => select(e.target.data('raw')))
  cy.on('tap', 'edge', (e) => {
    const v = es[e.target.data('ix')]
    inspect(v.id)
    $('#tip').textContent =
      v.r + ' · ' + (v.note || '原始索引仅提供作品标识，未核实用途。')
  })
  cy.on('mouseover', 'node', (e) => {
    $('#tip').textContent = name(e.target.data('raw'))
    box.style.cursor = 'pointer'
  })
  cy.on('mouseout', 'node', () => {
    box.style.cursor = 'default'
    $('#tip').textContent = '单击节点看详情，双击展开，点击连线看依据。'
  })
}
function inspect(id) {
  active = id
  filter = query = ''
  cap = 12
  detail()
  const n = M.get(id),
    hint = $('#peek')
  hint.hidden = id === root
  hint.innerHTML =
    '<div class="grow"><small>' +
    esc(n.k + ' · ' + n.source + ' · ' + n.score + ' 条关联') +
    '</small><b>' +
    esc(n.t) +
    '</b></div>' +
    actions(id, '展开节点 →') +
    '<button id="read">详情</button>'
}
