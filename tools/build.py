"""Assemble a graph from public metadata only."""

import collections
import html
import json
import re
import unicodedata
from pathlib import Path
from urllib.parse import urlsplit

fields = set(
    "id name team category task summary keywords source access papers versions visibility".split()
)


def publish(rows):
    out = []
    ids = set()
    for row in rows:
        if row.get("visibility") != "public-index":
            continue
        if set(row) != fields or any(
            not isinstance(row[k], str) for k in fields - {"papers", "versions"}
        ):
            raise ValueError("Unexpected metadata")
        if not re.fullmatch("[a-z0-9-]+", row["id"]) or row["id"] in ids:
            raise ValueError("Bad identifier")
        ids.add(row["id"])
        u = urlsplit(row["source"])
        if (
            u.scheme != "https"
            or u.netloc
            not in {
                "gpcv.whu.edu.cn",
                "rsidea.whu.edu.cn",
                "captain-whu.github.io",
                "doi.org",
            }
            or u.query
            or u.fragment
        ):
            raise ValueError("Unreviewed source")
        if u.netloc == "doi.org" and not re.fullmatch(
            r"/10\.\d+/[a-zA-Z0-9._-]+", u.path
        ):
            raise ValueError("Bad DOI link")
        if not isinstance(row["versions"], list) or not all(
            isinstance(x, str) for x in row["versions"]
        ):
            raise ValueError("Bad versions")
        for title, doi in row["papers"]:
            if (
                not isinstance(title, str)
                or not isinstance(doi, str)
                or (doi and not re.fullmatch(r"10\.\d+/[a-zA-Z0-9._-]+", doi))
            ):
                raise ValueError("Bad reference")
        out.append(row)
    return out


root = Path(__file__).resolve().parents[1]
base = root / "data"
read = lambda p: json.loads(Path(p).read_bytes())


def clean(t):
    return re.sub(
        r"\s+",
        " ",
        html.unescape(re.sub(r"</?(?:sup|sub|i|b)>", "", str(t), flags=re.I)),
    ).strip()


def norm(t):
    return re.sub(r"[\W_]+", "", unicodedata.normalize("NFKC", clean(t)).casefold())


def index():
    nodes = {}
    edges = {}

    def add(key, k, title, **kw):
        if key not in nodes:
            nodes[key] = dict(id=key, k=k, t=clean(title), **kw)
        return key

    def edge(a, b, r, m=""):
        if a != b and a in nodes and b in nodes:
            edges.setdefault((a, b, r), str(m))

    def paper(title, doi, year=None, source="公开论文"):
        return add(
            "p:" + doi.lower(),
            "论文",
            title,
            doi=doi,
            year=year,
            source=source,
            url="https://doi.org/" + doi,
        )

    teams = {
        "GPCV": "摄影测量与计算机视觉研究组",
        "RSIDEA": "高光谱遥感与农业监测",
        "CAPTAIN-WHU": "DOTA 项目主页 · 合作归属待核",
    }
    sources = {
        "GPCV": "https://gpcv.whu.edu.cn/data/building_dataset.html",
        "RSIDEA": "https://rsidea.whu.edu.cn/resource_WHUHi_sharing.htm",
        "CAPTAIN-WHU": "https://captain-whu.github.io/DOTA/",
    }
    for t, b in teams.items():
        add(
            "t:" + t,
            "团队",
            t,
            desc=b,
            url=sources[t],
            source="项目站点" if t == "CAPTAIN-WHU" else "团队资源页",
        )
    refs = read(base / "paper-evidence.json")
    titles = {}
    doiMap = {}
    curated = publish(read(base / "public-records.json"))
    for d in curated:
        doi = (
            d["source"].removeprefix("https://doi.org/")
            if d["source"].startswith("https://doi.org/")
            else ""
        )
        i = add(
            "d:" + d["id"],
            "数据集",
            d["name"],
            source="精选",
            unit=d["team"],
            topic=d["category"],
            desc=d["summary"],
            search=d["keywords"] + " " + d["task"],
            access=d["access"],
            url=d["source"],
            versions=d["versions"],
            doi=doi,
        )
        for code in [doi, *d["versions"]]:
            if code.startswith("10."):
                doiMap[code.lower()] = i
        edge(
            "t:" + d["team"],
            i,
            "项目收录" if d["team"] == "CAPTAIN-WHU" else "团队收录",
            d["source"],
        )
        for title, _ in d["papers"]:
            v = refs[title]
            assert v["source"] == d["source"] and v["dataset"] == d["id"]
            p = paper(title, v["doi"], v["year"])
            for t in [title, v["crossref_title"]]:
                titles[norm(t)] = p
            edge(i, p, "来源论文", d["source"])
    h = "WHU-Hi: UAV-borne hyperspectral with high spatial resolution (H2) benchmark datasets and classifier for precise crop identification based on deep convolutional neural network with CRF"
    p = paper(h, "10.1016/j.rse.2020.112012", 2020)
    edge(
        "d:whu-hi",
        p,
        "基准论文",
        "https://www.sciencedirect.com/science/article/abs/pii/S0034425720303825",
    )
    titles[norm(h)] = p
    for dataset, title, doi, year, note in [
        (
            "building",
            "Boundary-Assisted Learning for Building Extraction from Optical Remote Sensing Imagery",
            "10.3390/rs13040760",
            2021,
            "实验部分对比 WHU 航空建筑数据集上的模型训练时间。",
        ),
        (
            "building",
            "A Boundary-Assisted Multi-Scale Transformer for Object-Level Building Extraction from Satellite Remote Sensing Imagery",
            "10.3390/electronics15061301",
            2026,
            "数据来源部分直接指向 GPCV 建筑数据集并说明提取实验。",
        ),
        (
            "whu-hi",
            "Spectral Swin Transformer Network for Hyperspectral Image Classification",
            "10.3390/rs15153721",
            2023,
            "实验包含龙口、汉川和洪湖三个高光谱场景。",
        ),
    ]:
        edge("d:" + dataset, paper(title, doi, year), "实验使用", note)
    rights = {
        r["doi"].lower(): r.get("rights")
        for f in base.glob("ror-page-*.json")
        for r in read(f)["records"]
    }
    related = read(base / "relation-evidence.json")
    targets = read(base / "targets.json")
    groups = (
        read(base / "ror-index.json") if (base / "ror-index.json").is_file() else []
    )
    for v in groups:
        code = v["doi"].lower()
        family = [x["doi"].lower() for x in v["versions"]]
        i = next((doiMap[k] for k in [code, *family] if k in doiMap), None)
        if not i:
            rs = rights.get(code) or []
            i = add(
                "doi:" + code,
                "数据集",
                v["title"],
                doi=code,
                year=v["year"],
                source="武大署名",
                unit=v["provider"],
                url="https://doi.org/" + code,
                versions=family,
                desc="DataCite 武大机构标识命中。署名不等于由学校发布。",
                access="登记许可请核对来源页。",
                rights=[
                    s for s in rs if isinstance(s, str) and s.startswith("https://")
                ][:3],
            )
        for k in [code, *family]:
            doiMap[k] = i
            for x in related.get(k, []):
                u = x["doi"]
                if x["relation"] == "IsSupplementTo" and targets.get(u, {}).get(
                    "title"
                ):
                    edge(
                        i,
                        paper(targets[u]["title"], u),
                        "补充材料",
                        k + " · IsSupplementTo，不据此判定实际使用。",
                    )
    advisor = add(
        "advisor:RSIDEA",
        "学者",
        "张良培",
        source="团队公开信息",
        url="https://rsidea.whu.edu.cn/",
    )
    edge("t:RSIDEA", advisor, "学术指导", "https://rsidea.whu.edu.cn/")
    earth = doiMap.get("10.5281/zenodo.17231107")
    edge("t:RSIDEA", earth, "团队收录", "https://rsidea.whu.edu.cn/EarthMiss.html")
    if earth:
        nodes[earth]["search"] = "光学 SAR 雷达 土地覆盖 多模态 遥感"
    raw = (
        read(base / "graph.json")
        if (base / "graph.json").is_file()
        else {"nodes": [], "edges": []}
    )
    archive = {}
    for d in raw["nodes"]:
        doi = d["doi"].lower()
        if not doi:
            continue
        i = doiMap.get(doi)
        if not i:
            i = add(
                "doi:" + doi,
                "数据集",
                d["name"] or doi,
                source="扩展目录",
                year=d["year"],
                unit=d["publisher"] or d["source"],
                doi=doi,
                url="https://doi.org/" + doi,
                desc="公开元数据索引 · "
                + d["source"]
                + "，具体归属与许可请查原始登记。",
            )
            doiMap[doi] = i
        archive[d["id"]] = i
        if d["authors"]:
            nodes[i].setdefault("authors", d["authors"][:20])
        for rawid in d["papers"]:
            m = re.fullmatch(r"(?:https?://)?openalex.org/(w\d+)", rawid, re.I)
            if not m:
                if re.fullmatch(r"10\.\d{4,9}/[\w./():;-]+", rawid):
                    code = rawid.lower()
                    x = (
                        "p:" + code
                        if "p:" + code in nodes
                        else add(
                            "ref:" + code,
                            "论文线索",
                            rawid,
                            source="DOI 线索",
                            url="https://doi.org/" + rawid,
                            desc="登记关系尚未核验。",
                        )
                    )
                    edge(i, x, "关联线索", "登记关联的 DOI，不能据此认定使用。")
                continue
            identity = m[1].upper()
            x = add(
                "oa:" + identity,
                "论文线索",
                identity,
                source="OpenAlex",
                url="https://openalex.org/" + identity,
                desc="原索引仅提供作品编号，未核验题名和用途。",
            )
            edge(i, x, "关联线索")
    for e in raw["edges"]:
        a, b = archive.get(e["source"]), archive.get(e["target"])
        if a and b and a != b and not e["version_sibling"]:
            signals = [
                c["detail"]
                for c in e["channels"]
                if c["id"] in ("shared_paper", "co_author", "keyword_subject")
            ]
            if signals:
                edge(a, b, "相近数据", signals[0][:160])
    return {
        "nodes": list(nodes.values()),
        "edges": [[*k, v] for k, v in edges.items()],
        "asof": None,
        "overview": {},
    }


a = index()
for key, who, unit, homepage, team, role, doi in [
    (
        "ji",
        "季顺平",
        "遥感信息工程学院",
        "https://gpcv.whu.edu.cn/members.html",
        "GPCV",
        "公开成员",
        "10.1109/tgrs.2018.2858817",
    ),
    (
        "zhong",
        "钟燕飞",
        "RSIDEA",
        "https://rsidea.whu.edu.cn/",
        "RSIDEA",
        "课题组负责人",
        "10.1016/j.rse.2020.112012",
    ),
]:
    i = "public:" + key
    a["nodes"].append(
        dict(id=i, k="学者", t=who, unit=unit, url=homepage, source="团队公开信息")
    )
    a["edges"] += [
        ["t:" + team, i, role, homepage],
        [i, "p:" + doi, "论文作者", "https://doi.org/" + doi],
    ]
a["edges"].append(
    [
        "advisor:RSIDEA",
        "p:10.1016/j.rse.2020.112012",
        "论文作者",
        "https://doi.org/10.1016/j.rse.2020.112012",
    ]
)
ids = {n["id"] for n in a["nodes"]}
assert len(ids) == len(a["nodes"])
assert all(x in ids and y in ids for x, y, _, _ in a["edges"])
assert not any(
    n.get("records") or n["id"].startswith(("s:", "partner:", "local:", "live:"))
    for n in a["nodes"]
)
assert all(
    n["source"]
    in [
        "团队公开信息",
        "公开论文",
        "团队资源页",
        "项目站点",
        "精选",
        "武大署名",
        "扩展目录",
        "OpenAlex",
        "DOI 线索",
    ]
    for n in a["nodes"]
)

dest = root / "web" / "catalog.json"
dest.write_text(
    json.dumps(a, ensure_ascii=False, separators=(",", ":")), encoding="utf8"
)
print(collections.Counter(n["k"] for n in a["nodes"]), len(a["edges"]), "edges")
