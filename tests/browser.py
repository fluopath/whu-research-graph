import json
import os
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright

web = Path(__file__).resolve().parents[1] / "web"
count = sum(
    n["k"] == "数据集" for n in json.loads((web / "catalog.json").read_bytes())["nodes"]
)
server = ThreadingHTTPServer(
    ("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory=str(web))
)
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_port}/"
requests = []


def payload(route):
    target = route.request.url
    requests.append(target)
    if "staff/search" in target:
        return {
            "items": [
                {
                    "displayName": "测试学者",
                    "primaryUnitName": "测试学院",
                    "staffId": "test-staff",
                    "counts": {"paper": 2},
                }
            ]
        }
    if "whu/graphs/seed" in target:
        if "perspective=overview" in target:
            return {
                "staffId": "test-staff",
                "nodes": [
                    {
                        "id": "aggregate-paper",
                        "nodeType": "paper",
                        "data": {"kind": "aggregate", "count": 2},
                    }
                ],
                "edges": [],
            }
        return {
            "staffId": "test-staff",
            "nodes": [
                {"id": "root", "nodeType": "person", "data": {"root": True}},
                {
                    "id": "partner",
                    "nodeType": "person",
                    "label": "合作学者",
                    "data": {},
                },
            ],
            "edges": [
                {
                    "source": "root",
                    "target": "partner",
                    "relationType": "COAUTHORED_WITH",
                    "weight": 1,
                }
            ],
        }
    if "/expansions?" in target:
        return {"items": [{"relationType": "HAS_ACTIVITY"}]}
    if "whu/graphs/expand" in target:
        return {
            "sourceNodeId": "aggregate-paper",
            "offset": 0,
            "limit": 40,
            "hasMore": False,
            "nodes": [
                {
                    "id": "paper1",
                    "nodeType": "paper",
                    "data": {
                        "kind": "activity",
                        "staffId": "test-staff",
                        "title": "公开测试论文一",
                        "year": 2025,
                    },
                },
                {
                    "id": "paper2",
                    "nodeType": "paper",
                    "data": {
                        "kind": "activity",
                        "staffId": "test-staff",
                        "title": "公开测试论文二",
                        "year": 2026,
                    },
                },
            ],
            "edges": [],
        }
    raise AssertionError(target)


def check(page, width):
    requests.clear()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on(
        "console",
        lambda message: (
            errors.append(message.text[:200]) if message.type == "error" else None
        ),
    )
    page.route(
        "**/bigdipper/api/**",
        lambda route: route.fulfill(
            status=200,
            content_type="application/json",
            body=json.dumps(payload(route), ensure_ascii=False),
        ),
    )
    page.goto(url)
    page.locator("#graph canvas").first.wait_for()
    assert page.locator("#subject").inner_text() == "WHU Building Dataset"
    assert page.locator("#status").inner_text() == f"{count:,} 条数据集"
    if width == 1440 and os.environ.get("GRAPH_SCREENSHOT"):
        page.wait_for_timeout(900)
        page.screenshot(path=os.environ["GRAPH_SCREENSHOT"])
    assert not requests, "公开首页不应请求校内接口"
    assert page.evaluate("innerWidth >= document.documentElement.scrollWidth")
    page.locator('[data-pick="t:GPCV"]').click()
    assert "公开成员" in page.locator("#detail").inner_text()
    page.locator('[data-live="lookup"]').click()
    page.locator("#liveName").fill("测试学者")
    page.locator("#lookup").click()
    page.locator('[data-unit="测试学院"]').click()
    page.locator("#subject").filter(has_text="测试学者").wait_for()
    assert "公开测试论文一" in page.locator("#detail").inner_text()
    assert "合作学者" in page.locator("#detail").inner_text()
    assert "2 条论文记录、1 条合著关系" in page.locator("#liveOut").inner_text()
    assert page.locator("#copy").count() == 0
    page.locator("#forget").click()
    page.locator("#graph canvas").first.wait_for()
    assert page.locator("#subject").inner_text() == "WHU Building Dataset"
    page.locator('[data-pick="d:whu-ohs"]').click()
    assert page.locator('#detail a[href*="tex.whu.edu.cn"]').count() >= 1
    page.locator('#rows [data-go^="version:"]').first.click()
    assert "7258035" in page.locator("#subject").inner_text()

    assert not errors, errors
    print(width, "PASS", len(requests), "authorized API calls")


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel=os.environ.get("BROWSER_CHANNEL"))
    for width in [1440, 390]:
        page = browser.new_page(viewport={"width": width, "height": 960})
        check(page, width)
        page.close()
    page = browser.new_page()
    page.route(
        "**/bigdipper/api/staff/search**",
        lambda route: route.fulfill(
            status=403, content_type="application/json", body="{}"
        ),
    )
    page.goto(url)
    page.locator("#graph canvas").first.wait_for()
    page.locator('[data-view="campus"]').click()
    page.locator("#liveName").fill("测试学者")
    page.locator("#lookup").click()
    page.locator("#liveOut").filter(has_text="请先登录 DataGov").wait_for()
    print("AUTH GATE PASS")
    browser.close()


server.shutdown()
