"""Build the offline swimlanes. Run python3 proposal/diagrams/user-flows.py."""
from html import escape
from pathlib import Path

base = Path(__file__).resolve().parent
source = (base / 'user-flows.md').read_text()
sections = source.split('\n## ')[1:]
css = """
*{box-sizing:border-box}html{scroll-behavior:auto}body{margin:0;background:#faf7ef;color:#153f39;font:16px/1.5 system-ui,sans-serif}
main{max-width:1640px;margin:auto;padding:36px clamp(16px,4vw,68px)}
h1,h2{font-family:Georgia,serif;font-weight:normal;line-height:1.1;margin:0}h1{font-size:clamp(40px,6vw,78px)}h2{font-size:clamp(28px,3vw,46px)}
header{border-top:5px solid #153f39;padding-top:22px}header p,section>p{max-width:900px;color:#50645e}nav{display:flex;gap:.6em 1.6em;flex-wrap:wrap;margin:18px 0}a{color:#19584d;text-underline-offset:4px}a:focus-visible{outline:3px solid #a35316;outline-offset:3px}
section{margin:50px 0}table{width:100%;border-collapse:collapse;table-layout:fixed}thead th{background:#153f39;color:white;text-align:left;font-size:.85em;padding:10px}
td,tbody th{border:1px solid #c4cec5;padding:11px;vertical-align:top;overflow-wrap:anywhere}td{background:#fffdf8}td:empty{background:#f1f1e9}tbody th{text-align:left;background:#e5ece1}small{display:block;color:#50645e;font-size:.76em;letter-spacing:.035em;font-weight:600}td span{display:none}footer{border-top:1px solid #abbbae;padding-top:18px;color:#50645e}
@media screen and (max-width:980px){table,tbody,tr,td,tbody th{display:block}thead{position:absolute;clip-path:inset(100%);width:1px;height:1px;overflow:hidden}tbody tr{margin:14px 0;border:1px solid #bac8bc}td,tbody th{border:0;padding:8px 14px}td:empty{display:none}td span{display:block;font-weight:bold;color:#50645e;font-size:.84em}}
@page{size:A3 landscape;margin:13mm}@media print{body{background:white;font-size:11pt}main{padding:0}nav,footer{display:none}header{padding:0;border:0}h1{font-size:25pt}section{margin:0;break-before:page}section:first-of-type{break-before:auto}h2{font-size:20pt}header p{margin:4pt 0 12pt}tr{break-inside:avoid}td,tbody th{padding:6pt}thead th{color:#153f39;border:1px solid}*{print-color-adjust:exact}}
"""
def cells(line):
    return [value.strip() for value in line.strip('|').split('|')]

articles = []
links = []
for section in sections:
    title, intro, *lines = section.splitlines()
    slug = title.lower().replace(' ', '-')
    links.append(f'<a href="#{slug}">{escape(title)}</a>')
    grid = [cells(line) for line in lines if line.startswith('|')]
    headers = grid[0]
    headings = ''.join(f'<th scope="col">{escape(h)}</th>' for h in headers)
    rows = []
    for step, row in enumerate(grid[2:], 1):
        assert len(row) == len(headers), (title, row)
        status, action = row[0].split(' · ')
        body = ''.join(f'<td><span>{escape(h)}</span>{escape(v)}</td>' if v else '<td></td>'
                       for h, v in zip(headers[1:], row[1:]))
        rows.append(f'<tr><th scope="row"><small>{step:02} / {escape(status)}</small>{escape(action)}</th>{body}</tr>')
    articles.append(f'<section id="{slug}"><h2>{escape(title)}</h2><p>{escape(intro)}</p><table aria-label="{escape(title)}"><thead><tr>{headings}</tr></thead><tbody>{"".join(rows)}</tbody></table></section>')
page = f"""<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>WakilKu user flows</title><style>{css}</style><main><header><h1>WakilKu user flows</h1>
<p>Follow each handoff down the page. Columns show who acts, what the client displays and what the service stores. All examples are fictional.</p>
<p><b>Implemented</b> runs locally. <b>Prototype</b> runs in isolation. <b>Simulated</b> uses a fictional destination or rehearsal action. <b>Planned</b> describes the intended application.</p>
<nav aria-label="Jump to a flow">{''.join(links)}</nav></header>{''.join(articles)}
<footer>Open this file directly in a browser. To export, choose Print → Save as PDF, A3 landscape. Edit user-flows.md and run python3 proposal/diagrams/user-flows.py from the repository root to rebuild.
<p>Repository references: <a href="../ACCEPTANCE.md">H01–H08</a> · <a href="../PROTOCOLS.md">Hybrid protocols</a> · <a href="../decisions/0003-dot-demo.md">Dot demo decision</a> · <a href="../../packages/buyer-agent/README.md">Buyer rehearsal</a> · <a href="../decisions/0006-postgres-catalogue-candidate.md">Catalogue decision</a>.</p></footer></main></html>"""
(base / 'user-flows.html').write_text(page + '\n')
