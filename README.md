# 武汉大学科研数据图谱 · SCIDAS

[打开在线工作台](https://datagov.whu.edu.cn/scidas/) · [获取 ZIP](https://github.com/fluopath/whu-research-graph/archive/refs/heads/main.zip)

从一个数据集出发，查看发布团队、来源论文、使用它的研究和不同版本。也可以按学者、题名或 DOI 检索，再沿图中的关系回到原始证据。

![公开示例中的 WHU Building Dataset 与关联成果](docs/workbench.png)

## 本地运行

使用 Python 3.10 或更高版本。前端和示例目录已包含在仓库中，无需安装 Node.js、申请密钥或登录。

```sh
git clone https://github.com/fluopath/whu-research-graph.git
cd whu-research-graph
python -m http.server 8000 --bind 127.0.0.1 --directory web
```

打开 [本地工作台](http://127.0.0.1:8000/)。如果系统使用 `python3` 命令，将下文的 `python` 换成 `python3` 即可。页面通过 HTTP 加载目录，直接双击 HTML 会受浏览器限制。

- **建筑物提取**　点击图中的论文节点，查看“实验使用”的证据和原文链接。
- **GPCV**　从团队查看公开成员及收录的数据集，切换直接关系和二度关系。
- **WHU-OHS**　展开数据版本，查看 DOI、导出 BibTeX 或跳转到武大 TeX 文献库。

## 两种公开目录

默认示例含 25 条数据集、21 篇论文、3 个团队和 3 位公开学者，共 45 条关系。示例保留了图谱交互，适合离线演示和二次开发。

在仓库根目录运行以下命令，可下载线上 R2 公开索引并替换本地的 `web/catalog.json`。脚本在替换前校验 SHA-256，下载失败或上游版本变化时会保留原文件。完成后刷新页面。

```sh
python tools/fetch_catalog.py
```

R2 索引含 8,423 条数据集，覆盖精选、武大署名及外部扩展目录。目录只含元数据，数据文件的下载和使用条件请查各自来源页。机构署名不能证明所有权。论文线索、补充材料和相近数据分别标注，只有具备实验依据的关系才标为“实验使用”。

运行 `python tools/build.py` 可从仓库自带的公开记录和证据重建示例，覆盖当前本地目录。提交代码前请确认没有混入额外的数据文件。

## 校内查询

“校内多模库”使用 DataGov 同源鉴权接口。单独运行本仓库只提供公开目录。授权用户请在[在线工作台](https://datagov.whu.edu.cn/scidas/)登录后按姓名和院系查询。仓库不包含校内服务端、账户凭据或内部人员快照。浏览器测试使用模拟接口。

## 代码与验证

| 路径 | 用途 |
| --- | --- |
| `web/js/catalog.js` | 目录加载、检索、排序和筛选 |
| `web/js/graph.js`、`web/js/details.js` | 图布局、节点详情和关系证据 |
| `web/js/actions.js`、`web/js/campus.js` | 交互、引用导出和授权查询 |
| `data/`、`tools/` | 公开记录、论文证据、索引构建和下载工具 |
| `tests/browser.py` | 桌面与手机布局、节点导航、授权及拒绝访问测试 |

```sh
python -m pip install playwright
python -m playwright install chromium
python tests/browser.py
```

测试会临时启动仅监听本机的 HTTP 服务。图谱渲染使用 [Cytoscape.js](https://js.cytoscape.org/)，随仓库保留[原许可](web/vendor/cytoscape.LICENSE)。
