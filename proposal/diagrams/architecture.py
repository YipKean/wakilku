"""Run python3 proposal/diagrams/architecture.py to rebuild the HTML and SVG maps."""
from html import escape
from pathlib import Path
from textwrap import wrap

OUT = Path(__file__).resolve().parent
# Each edge is (evidence state, origin, action, destination).
STATES = {
    "local": ("Running locally", "Implemented paths exercised on loopback. Services run on demand.", "#206347", ""),
    "test": ("Offline-tested", "Prototype or component path exercised with fixtures or injected adapters.", "#285d78", "8 3"),
    "gap": ("Unconnected", "Existing component still needs a caller, adapter or venue rehearsal.", "#885026", "2 4"),
    "plan": ("Proposed", "Planned application path with an owner and a contract under review.", "#68537c", "8 4 2 4"),
}
CURRENT = [
    ("Buyer demo", "T3 · Public reads", "Node serves Streamable HTTP at 127.0.0.1:8787/mcp. The default reads fictional fixtures or rehearsal JSON. WAKILKU_CATALOGUE_FILE selects a reviewed export. WAKILKU_CATALOGUE_MODE=postgres selects T1 current reads scoped by WAKILKU_BUSINESS_ID. A presentation dot needs a reachable HTTPS endpoint or tunnel, plugin registration and a successful workspace invocation.", [
        ("gap", "Presentation dot", "Invoke through workspace", "T3 MCP endpoint"),
        ("local", "Local MCP client", "Discover and invoke tools", "T3 MCP endpoint"),
        ("local", "T3 MCP endpoint", "Read on every call", "Local JSON catalogue"),
        ("local", "Published shop + product", "Search, compare, read terms", "Buyer card or text"),
        ("local", "Explicit buyer request", "Match channel and recheck", "Simulated contact link"),
    ], ["packages/buyer-agent/README.md", "packages/buyer-agent/mcp.json", "packages/buyer-agent/integration/postgres.mjs", "proposal/decisions/0003-dot-demo.md"]),
    ("Seller inputs", "T1 import · T2 screening", "The importer produces sourced candidates and missing fields. Its separate SQLite sample preserves an approved RM28 box of ten beside a private RM30 proposal. Screening uses injected scores in offline tests.", [
        ("test", "Seller review specimen", "Confirm on screen only", "Local browser state"),
        ("test", "Static HTML fixture", "Extract sourced fields", "Private candidate draft"),
        ("gap", "Private candidate draft", "Review in signed-in PWA", "T1 catalogue draft"),
        ("test", "Minimised text fixture", "Route by two predicates", "Continue, hold or block"),
        ("gap", "Channel input", "Screen before agent", "T2 server input gate"),
    ], ["packages/ui/README.md", "primitives/link-import/README.md", "primitives/link-import/sample-db/README.md", "proposal/decisions/0002-input-screen.md"]),
    ("Durable publication", "T1 · Trusted server and private database", "Local Node commands supply mock identity. PostgreSQL checks membership, product and draft revisions, content and replay. Only successful writes have durable audit evidence. Compose binds PostgreSQL 17 to 127.0.0.1:55439 with a named volume.", [
        ("test", "Mock seller context", "Prepare exact review", "Bound approval challenge"),
        ("local", "Catalogue.confirm", "Commit in one transaction", "PostgreSQL catalogue"),
        ("test", "Transaction client", "Consume once on same client", "Test ApprovalPort"),
        ("local", "Publication transaction", "Persist together", "Product, audit, retry, outbox"),
        ("local", "Catalogue.readPublished", "Filter shop and product", "Public field projection"),
        ("test", "Public field projection", "Pass result in test", "T3 search and details"),
        ("local", "T3 PostgreSQL mode", "Query as view-only role", "Catalogue.readPublished"),
        ("gap", "Stored outbox events", "Dispatch per consumer", "T2 marketing / T3 discovery"),
    ], ["packages/business/README.md", "packages/business/compose.yaml", "packages/business/EVIDENCE.md", "proposal/decisions/0006-postgres-catalogue-candidate.md"]),
]
TARGET = [
    ("Seller setup and approval", "Authenticated PWA → private catalogue", "T1 authenticates the seller and scopes the shop. Import requires source authority. Hold or block stops processing. The seller reviews exact changes before publication or withdrawal.", [
        ("plan", "Seller PWA", "Verify session and scope", "T1 authenticated API"),
        ("plan", "Permitted public source", "Bound fetch and minimise", "T1 import service"),
        ("plan", "Source or seller text", "Screen before processing", "T2 input gate"),
        ("plan", "Continued external text", "Extract without tools", "Private field candidates"),
        ("plan", "Scoped seller tools", "Save draft for review", "T1 private catalogue"),
        ("plan", "Seller review card", "Confirm bound revision", "T1 publication service"),
        ("gap", "Publication transaction", "Consume on same client", "T2 production approval"),
    ], ["proposal/PROTOCOLS.md", "proposal/decisions/0002-input-screen.md", "proposal/decisions/0006-postgres-catalogue-candidate.md"]),
    ("Publication and discovery", "Private writes → public projection", "The worker retries each consumer independently. Each consumer deduplicates event IDs and checks revisions. Withdrawal hides public records immediately and invalidates stale index and campaign work.", [
        ("local", "T1 publication service", "Commit approval and writes", "Product, audit, retry, outbox"),
        ("plan", "T1 outbox worker", "Deliver by revision", "T2 campaign draft"),
        ("plan", "T1 outbox worker", "Update or remove entry", "T3 discovery index"),
        ("plan", "T3 index candidates", "Recheck current visibility", "T1 public projection"),
        ("local", "T3 MCP PostgreSQL mode", "Recheck on each tool call", "T1 public projection"),
        ("plan", "Public PWA profile", "Read allowed shop fields", "T1 public projection"),
    ], ["proposal/PROTOCOLS.md", "proposal/lanes/T3.md", "packages/business/EVIDENCE.md"]),
    ("Telegram commerce and contact", "T2 transport · T3 buyer · T1 commerce", "T2 binds a verified update to a chat, sender and shop. T1 prices in sen and checks ownership, expiry and stock. A payment claim alone leaves payment state unchanged.", [
        ("plan", "Telegram buyer or seller", "Verify and deduplicate", "T2 bot transport"),
        ("plan", "Final text or transcript", "Screen then allow tools", "Role-scoped runner"),
        ("plan", "T3 buyer handlers", "Bargain, quote, checkout", "T1 private commerce"),
        ("plan", "Seller callback", "Verify scoped exception", "T1 commerce decision"),
        ("plan", "Explicit buyer request", "Recheck at tool and render", "Requested public link"),
        ("plan", "Observed link activation", "Record anonymous referral", "T3 referral record"),
        ("plan", "Separate buyer consent", "Permit identity sharing", "Revocable T3 lead"),
    ], ["proposal/decisions/0001-channels.md", "proposal/PROTOCOLS.md", "proposal/lanes/T3.md"]),
    ("Live and campaign execution", "T2 gateway and marketing · T1 integrations", "The PWA requests microphone or camera permission and can fall back to text. An interrupted turn loses tool authority. Campaign edits and source changes require fresh review.", [
        ("plan", "PWA Live client", "Exchange one-use ticket", "T2 WSS gateway"),
        ("plan", "Final transcript or OCR", "Screen current turn", "Shared role-scoped runner"),
        ("plan", "Live review card", "Confirm via scoped REST", "T1 authenticated API"),
        ("plan", "T2 campaign draft", "Approve content and channel", "Reviewed campaign"),
        ("plan", "Reviewed campaign", "Export for manual use", "Seller download"),
        ("plan", "Approved campaign job", "Check scope and revision", "T1 eligible connector"),
        ("plan", "Provider confirmation", "Record verified outcome", "Campaign post status"),
    ], ["proposal/PROTOCOLS.md", "proposal/lanes/T1.md", "proposal/lanes/T2.md"]),
]

CSS = """
*{box-sizing:border-box}html{scroll-behavior:auto}body{margin:0;background:#faf7ef;color:#153f39;font:16px/1.5 system-ui,sans-serif}
main{width:min(1100px,100%);padding:24px clamp(16px,4vw,54px) 60px;margin:auto}
header{border-top:5px solid #153f39;padding-top:20px}small,.owner{font-size:.8rem;font-weight:650;letter-spacing:.03em;color:#50645e}
h1,h2,h3{font-family:Georgia,serif;line-height:1.12;font-weight:500;margin:.25em 0}h1{font-size:clamp(2.55rem,6vw,4.25rem)}h2{font-size:2.5rem}h3{font-size:1.65rem}
p{max-width:80ch;margin:.55em 0 1em}nav{display:flex;gap:20px;flex-wrap:wrap}a{color:#185951;text-underline-offset:.2em;overflow-wrap:anywhere}
.legend{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;margin:24px 0}.key{border-top:2px solid var(--color);padding-top:7px;font-size:.87rem}
section{margin-top:42px}article{background:#fffdf8;border:1px solid #d3d9cf;border-radius:10px;padding:clamp(15px,3vw,28px);margin:18px 0}
.route{display:grid;grid-template-columns:1fr 1.1fr 1fr;align-items:center;gap:16px;margin:.48em 0}
.node{background:#edf2e9;border:1px solid #cbd7cb;border-radius:6px;padding:9px 12px;font-weight:600;overflow-wrap:anywhere}
.edge{text-align:center;font-size:.88rem;line-height:1.4}.edge b{color:var(--color);font-size:.77rem}
.line{display:block;height:10px;width:100%}footer{border-top:1px solid #d3d9cf;margin-top:18px;padding-top:8px;font-size:.85rem}footer a{margin-right:12px}
@media(max-width:680px){.legend{grid-template-columns:1fr 1fr}.route{grid-template-columns:1fr;gap:3px;border-left:2px solid #bac9bc;padding-left:12px;margin:16px 0}.edge{text-align:left;padding:2px 8px}.edge:before{content:'↓ ';color:var(--color)}.line{display:none}.node{padding:6px 10px}h2{font-size:2rem}}
"""

VIEWS = [("current", "Current architecture", "Local services and isolated prototypes at main 9c26aeb.", CURRENT),
         ("target", "Target architecture", "T1 owns identity, catalogue and commerce. T2 owns seller tools, transport and marketing. T3 owns buyer discovery, referrals and leads.", TARGET)]


def arrow(x, y, width, state):
    _, _, color, dash = STATES[state]
    end = x + width
    return (f'<path d="M{x} {y}H{end-6}" stroke="{color}" stroke-width="2" stroke-dasharray="{dash or "none"}"/>'
            f'<path d="M{end-8} {y-4}l8 4-8 4z" fill="{color}"/>')


def html_route(route):
    state, source, action, dest = route
    label, _, color, _ = STATES[state]
    return (f'<div class="route"><span class="node">{escape(source)}</span>'
            f'<span class="edge" style="--color:{color}">{escape(action)}<br><b>{label}</b>'
            f'<svg aria-hidden="true" class="line" viewBox="0 0 180 10">{arrow(1,5,178,state)}</svg></span>'
            f'<span class="node">{escape(dest)}</span></div>')


def article(group):
    name, owner, note, routes, sources = group
    links = " ".join(f'<a href="../../{path}">{path}</a>' for path in sources)
    return (f'<article><div class="owner">{owner}</div><h3>{name}</h3><p>{note}</p>'
            + "".join(map(html_route, routes)) + f'<footer>Evidence at 9c26aeb<br>{links}</footer></article>')


def svg_text(x, y, value, size=17, font="sans-serif", anchor="start"):
    return f'<text x="{x}" y="{y}" font-family="{font}" font-size="{size}" text-anchor="{anchor}" fill="#153f39">{escape(value)}</text>'


def render_svg(title, intro, groups):
    drawing = [svg_text(32, 38, "WakilKu   /   5 December 2026   /   main 9c26aeb", 16),
               svg_text(32, 100, title, 47, "Georgia,serif")]
    y = 140
    for line in wrap(intro, 104):
        drawing.append(svg_text(32, y, line))
        y += 25
    for heading, owner, note, routes, sources in groups:
        y += 44
        drawing.extend([svg_text(32, y, owner, 15), svg_text(32, y+40, heading, 32, "Georgia,serif")])
        y += 72
        for line in wrap(note, 106):
            drawing.append(svg_text(32, y, line))
            y += 25
        for state, source, action, dest in routes:
            for x, label in [(32, source), (676, dest)]:
                drawing.append(f'<rect x="{x}" y="{y}" width="302" height="56" rx="7" fill="#edf2e9" stroke="#cbd7cb"/>')
                drawing.append(svg_text(x+12, y+34, label))
            drawing.extend([svg_text(505, y+17, action, 16, anchor="middle"),
                            svg_text(505, y+36, STATES[state][0], 14, anchor="middle"),
                            arrow(350, y+48, 310, state)])
            y += 68
        for path in sources:
            drawing.append(svg_text(32, y+9, path, 14))
            y += 20
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="1010" height="{y+30}" viewBox="0 0 1010 {y+30}" role="img" aria-label="{title}">'
            '<rect width="100%" height="100%" fill="#faf7ef"/>' + "\n".join(drawing) + '</svg>\n')


def build():
    legend = "".join(f'<div class="key" style="--color:{color}"><strong>{label}</strong><br>{note}</div>'
                     for label, note, color, _ in STATES.values())
    sections = []
    for slug, title, intro, groups in VIEWS:
        svg_name = f"architecture-{slug}.svg"
        (OUT / svg_name).write_text(render_svg(title, intro, groups))
        sections.append(f'<section id="{slug}"><h2>{title}</h2><p>{intro}</p><a href="{svg_name}">Standalone diagram (SVG)</a>'
                        + "".join(map(article, groups)) + '</section>')
    (OUT / "architecture.html").write_text(
        '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
        f'<title>WakilKu architecture</title><style>{CSS}</style><main><header><small>WakilKu &nbsp;/&nbsp; Engineering · 5 December 2026</small>'
        '<h1>System architecture</h1><p>Follow a seller’s draft into the catalogue, then trace what a buyer can read. Each arrow names the operation and its implementation status.</p>'
        '<nav aria-label="Architecture views"><a href="#current">Current architecture</a><a href="#target">Target architecture</a></nav>'
        f'</header><div class="legend">{legend}</div>' + "".join(sections) +
        '<footer>T1 · Yi Hong &nbsp; / &nbsp; T2 · Kean &nbsp; / &nbsp; T3 · zhi Heng<br>Contract seed 5b11bee, pending shared review. Deployment evidence covers local processes and Compose. Venue and provider integrations require separate verification.</footer></main></html>\n')


if __name__ == "__main__":
    build()
