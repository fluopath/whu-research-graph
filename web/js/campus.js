'use strict'
function campus() {
  $('#camp').innerHTML =
    '<div class="kv"><strong>校内多模库 · 按学者查询</strong><a href="https://datagov.whu.edu.cn/scidas/" target="_blank" rel="noopener">前往 DataGov ↗</a></div><p>本地演示请前往 DataGov 在线版查询，需有校内多模库权限。输入全名并核对院系，查看论文与合著关系。下方保留公开目录。</p><div class="links"><input id="liveName" autocomplete="off" placeholder="学者全名" maxlength="40"><button id="lookup">查询院系</button><button id="forget">清除本次查询</button></div><div id="liveOut" role="status"></div>'
  $('#liveName').onkeydown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      lookup()
    }
  }
  $('#liveName').oninput = () => {
    liveId++
    $('#liveOut').textContent = ''
  }
  $('#forget').onclick = () =>
    location.replace(location.pathname + '?clear=' + Date.now())
}
async function authorized(path, body) {
  const r = await fetch('/bigdipper/api/' + path, {
    credentials: 'same-origin',
    cache: 'no-store',
    redirect: 'manual',
    signal: AbortSignal.timeout(26000),
    ...(body
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }
      : {}),
  })
  if (
    r.type === 'opaqueredirect' ||
    [401, 403, 302].includes(r.status) ||
    r.headers.get('content-type')?.includes('text/html')
  )
    throw Error('auth')
  if (!r.ok) throw Error('upstream')
  return r.json()
}
async function lookup(unit) {
  const input = $('#liveName'),
    out = $('#liveOut'),
    q = input.value.trim(),
    serial = ++liveId
  if (q.length < 2 || /^\d+$/.test(q)) {
    out.textContent = '请输入学者全名。'
    return
  }
  out.textContent = '正在核验校内目录…'
  try {
    const matches = (
      await authorized('staff/search?q=' + encodeURIComponent(q))
    ).items.filter((x) => x.displayName === q && x.primaryUnitName)
    if (serial !== liveId) return
    if (!unit) {
      out.innerHTML =
        matches
          .map(
            (x) =>
              '<button data-unit="' +
              esc(x.primaryUnitName) +
              '">' +
              esc(x.primaryUnitName) +
              ' · ' +
              Number(x.counts?.paper || 0) +
              ' 条论文</button>',
          )
          .join('') || '未找到同名记录。请核对姓名。'
      return
    }
    const subset = matches.filter((x) => x.primaryUnitName === unit)
    if (subset.length !== 1) {
      out.textContent = '无法按姓名和院系唯一识别，已停止查询。'
      return
    }
    const staffId = subset[0].staffId
    if (!staffId) throw Error('subject')
    const seed = async (perspective) => {
      const a = await authorized(
        'whu/graphs/seed?' +
          new URLSearchParams({ staffId, perspective, limit: 40 }),
      )
      if (a.staffId !== staffId) throw Error('subject')
      return a
    }
    const [overview, g] = await Promise.all([
      seed('overview'),
      seed('collaboration'),
    ])
    const papers = [],
      partners = []
    const agg = overview.nodes.find(
      (n) => n.nodeType === 'paper' && n.data?.kind === 'aggregate',
    )
    if (agg) {
      const meta = await authorized(
        'whu/graphs/nodes/' +
          encodeURIComponent(agg.id) +
          '/expansions?' +
          new URLSearchParams({ staffId }),
      )
      if (!meta.items.some((x) => x.relationType === 'HAS_ACTIVITY'))
        throw Error('schema')
      for (let offset = 0; offset < 1600; ) {
        if (serial !== liveId) return
        const page = await authorized('whu/graphs/expand', {
          staffId,
          nodeId: agg.id,
          relationType: 'HAS_ACTIVITY',
          limit: 40,
          offset,
        })
        if (
          page.sourceNodeId !== agg.id ||
          page.offset !== offset ||
          !Number.isInteger(page.limit) ||
          page.limit < 1
        )
          throw Error('subject')
        for (const n of page.nodes)
          if (
            n.nodeType === 'paper' &&
            n.data?.kind === 'activity' &&
            n.data.staffId === staffId &&
            n.data.title
          )
            papers.push({ title: n.data.title, year: n.data.year })
        if (!page.hasMore) break
        offset += page.limit
        out.textContent = '已读取 ' + papers.length + ' 条论文记录…'
      }
    }
    const people = new Map(
      g.nodes.filter((n) => n.nodeType === 'person').map((n) => [n.id, n]),
    )
    for (const e of g.edges) {
      if (e.relationType !== 'COAUTHORED_WITH') continue
      let a = people.get(e.source),
        b = people.get(e.target)
      if (b?.data?.root) [a, b] = [b, a]
      if (a?.data?.root && b?.label && !/^\d+$/.test(b.label))
        partners.push({ name: b.label, count: Number(e.weight) })
    }
    if (serial !== liveId) return
    const a = {
      name: q,
      unit,
      papers,
      partners,
      reported: subset[0].counts?.paper,
    }
    const id = serial
    presentLive(id, a)
    out.textContent =
      '已载入 ' +
      papers.length +
      ' 条论文记录、' +
      partners.length +
      ' 条合著关系。仅在本次页面显示。'
  } catch (e) {
    if (serial === liveId)
      out.textContent =
        e.message === 'auth'
          ? '请先登录 DataGov 并确认有校内多模库权限，再回到本页查询。'
          : '未能核验校内记录，请稍后重试。'
  }
}
function presentLive(id, a) {
  const key = 'live:' + id,
    changed = [key]
  register({
    id: key,
    k: '学者',
    t: a.name,
    source: '校内多模库',
    unit: a.unit,
    records: a.papers.length,
    reported: a.reported,
  })
  for (const [i, row] of a.papers.entries()) {
    const uid = key + 'p' + i
    register({
      id: uid,
      k: '论文',
      t: row.title,
      year: row.year,
      source: '校内多模库',
      unit: a.name,
    })
    connect(key, uid, '目录论文', '本次授权查询')
    changed.push(uid)
  }
  for (const [i, row] of a.partners.entries()) {
    const uid = key + 'a' + i
    register({ id: uid, k: '学者', t: row.name, source: '校内多模库' })
    connect(key, uid, '共同论文', row.count + ' 篇')
    changed.push(uid)
  }
  changed.forEach((i) => enrich(M.get(i)))
  all = [...M.values()]
  results(false)
  select(key)
}
window.addEventListener('pageshow', (e) => {
  if (e.persisted && liveId) location.reload()
})
