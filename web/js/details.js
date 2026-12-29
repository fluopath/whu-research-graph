'use strict'
function detail() {
  const n = M.get(active),
    edges = rel(active),
    s = $('#detail')
  const versions = (n.versions || [])
    .map(
      (v) =>
        '<div class="links">' +
        (/^10\./.test(v)
          ? link('https://doi.org/' + v, v) + ' ' + cite(v, true)
          : esc(v)) +
        '</div>',
    )
    .join('')
  s.innerHTML =
    '<div class="kv"><span class="tag">' +
    esc([n.k, n.source, n.year].filter(Boolean).join('　·　')) +
    '</span>' +
    (root !== active ? actions(active, '以此为中心展开 →') : '') +
    '</div><h2>' +
    esc(n.t) +
    '</h2><p>' +
    esc([n.unit, n.topic, n.desc].filter(Boolean).join(' · ')) +
    '</p>' +
    (n.records
      ? '<p>同步 ' +
        n.records +
        ' 条论文记录 · 同题同年合并显示。合作仅代表共同论文，不推断团队成员身份。</p>'
      : '') +
    (n.reported != null && n.records !== n.reported
      ? '<p class="conflict">检索接口汇总 ' +
        n.reported +
        ' 条，展开接口返回 ' +
        n.records +
        ' 条。当前显示展开明细，统计口径待核。</p>'
      : '') +
    (n.authors ? '<p>登记作者　' + esc(n.authors.join('、')) + '</p>' : '') +
    (n.access ? '<p>获取条件　' + esc(n.access) + '</p>' : '') +
    '<div class="links">' +
    (n.url ? link(n.url, n.doi || '原始来源') : '') +
    (n.rights || []).map((u) => link(u, '许可说明')).join('') +
    (n.doi
      ? cite(
          n.doi,
          ['数据集', '版本与子集'].includes(n.k) && n.source !== '扩展目录',
        )
      : '') +
    (n.k === '数据集' ? '<button id="bib">导出 BibTeX</button>' : '') +
    (!active.startsWith('live:')
      ? '<button id="copy">复制节点链接</button>'
      : '') +
    '</div>' +
    (versions
      ? '<details><summary>版本与子集（' +
        n.versions.length +
        '）</summary>' +
        versions +
        '</details>'
      : '') +
    '<div class="kv"><h3>直接关系 · ' +
    edges.length +
    '</h3><select id="kind" aria-label="关系类型"><option value="">所有关系</option>' +
    [...new Set(edges.map((e) => e.r))]
      .map(
        (r) =>
          '<option value="' +
          r +
          '">' +
          r +
          ' (' +
          edges.filter((x) => x.r === r).length +
          ')</option>',
      )
      .join('') +
    '</select></div>' +
    (edges.length > 8
      ? '<input id="within" placeholder="在关联项中查找…" aria-label="在关联项中查找">'
      : '') +
    '<div id="rows"></div>'
  if (n.k === '团队') {
    const datasets = edges.filter((e) => M.get(e.id).k === '数据集')
    const related = datasets
      .flatMap((e) => rel(e.id))
      .filter((e) => M.get(e.id).k === '论文')
    const pubs = related.filter((e) => ['基准论文', '来源论文'].includes(e.r)),
      used = related.filter((e) => e.r === '实验使用')
    const group = (title, x) =>
      '<details class="teamset"><summary>' +
      title +
      ' · ' +
      x.length +
      '</summary>' +
      x.map((e) => actions(e.id, name(e.id))).join('') +
      '</details>'
    const members = edges.filter((e) => M.get(e.id).k === '学者')
    s.querySelector('.links').insertAdjacentHTML(
      'beforebegin',
      '<div class="links">' +
        members
          .map(
            (e) =>
              actions(e.id, e.r + ' · ' + name(e.id)) + link(e.note, '依据'),
          )
          .join('') +
        '</div>' +
        group('资源页关联论文', pubs) +
        group('后续实验使用', used),
    )
  }
  $('#kind').value = filter
  rows()
  s.scrollTop = 0
}
function rows() {
  const edges = rel(active).filter(
    (e) =>
      (!filter || e.r === filter) &&
      (!query || token(name(e.id)).includes(token(query))),
  )
  $('#rows').innerHTML =
    edges
      .slice(0, cap)
      .map((e) => {
        const n = M.get(e.id)
        return (
          '<button class="rel" data-go="' +
          esc(e.id) +
          '"><span>' +
          (e.from === active ? '→ ' : '← ') +
          esc(e.r) +
          '</span><div>' +
          esc(n.t) +
          '<small>' +
          esc([n.year, n.unit, n.k].filter(Boolean).join(' · ')) +
          (e.note ? '　' + esc(e.note) : '') +
          '</small></div></button>'
        )
      })
      .join('') +
    (edges.length > cap
      ? '<button id="more">继续显示（余 ' +
        (edges.length - cap) +
        ' 条）</button>'
      : '') +
    (!edges.length ? '<p>没有对应关系记录。</p>' : '')
}
