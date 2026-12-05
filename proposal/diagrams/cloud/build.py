"""Rebuild with uv run --with diagrams python proposal/diagrams/cloud/build.py."""
from pathlib import Path
from base64 import b64encode
from html import escape
import diagrams
out=Path(__file__).parent
icons=Path(diagrams.__file__).parent.parent/'resources'/'aws'
parts=[]
def emit(s): parts.append(s)
def rect(x,y,w,h,fill,stroke='none',r=12):
    emit(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}" stroke="{stroke}"/>')
def label(x,y,s,size=16,color='#18364a',weight=500):
    emit(f'<text x="{x}" y="{y}" font-family="Arial,sans-serif" font-size="{size}" font-weight="{weight}" fill="{color}">{escape(s)}</text>')
def arrow(d,color='#346986'):
    emit(f'<path d="{d}" fill="none" stroke="{color}" stroke-width="2.6" stroke-linejoin="round" marker-end="url(#arrow)"/>')
def node(x,y,w,name,sub,icon=None):
    rect(x,y,w,74,'white','#b8cbd1',9)
    if icon:
        data=b64encode((icons/(icon+'.png')).read_bytes()).decode()
        emit(f'<image x="{x+9}" y="{y+17}" width="40" height="40" href="data:image/png;base64,{data}"/>')
    dx=57 if icon else 13
    label(x+dx,y+33,name,17,'#153f39',700);label(x+dx,y+54,sub,13,'#47616b')
def tag(x,y,s):
    label(x,y,s,12,'#345a70',700)
emit('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1360 820" role="img" aria-labelledby="t d"><title id="t">WakilKu cloud deployment</title><desc id="d">Proposed AWS hosting. Seller and buyer requests pass through a load balancer to private services. PostgreSQL stores confirmed products. An outbox relay feeds queues for campaign and discovery workers.</desc><defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10z" fill="#346986"/></marker></defs>')
rect(0,0,1360,820,'#faf8f1',r=0)
label(28,52,'WakilKu',33,'#153f39',700);label(179,51,'Cloud deployment',31)
rect(1080,21,250,36,'#ffe7b3');label(1098,45,'PROPOSED AWS HOSTING',15,'#583e19',700)
rect(211,86,1120,638,'#f4f4ed','#a6b1a8');label(231,113,'AWS Cloud',17,'#153f39',700)
rect(454,126,850,573,'#edf5f1','#76a094');label(473,154,'VPC',17,'#21584f',700)
rect(471,170,184,330,'#edf3fa','#afc6da');label(485,195,'Public subnets',15)
rect(670,170,354,509,'#f5faf7','#a9cabc');label(685,195,'Private application subnets',15)
rect(1039,170,248,401,'#eff3fa','#a6bdd3');label(1053,195,'Private data subnets',15)
node(24,215,158,'Seller browser','PWA')
node(235,215,186,'CloudFront','Web assets','network/cloudfront')
node(235,348,186,'S3','Private PWA origin','storage/simple-storage-service-s3')
node(24,348,158,'ChatGPT dot','Buyer tools')
node(24,489,158,'Telegram','Planned channel')
node(235,489,186,'Cognito','Seller identity','security/cognito')
node(484,348,160,'ALB','HTTPS routes','network/elb-application-load-balancer')
node(690,215,308,'Seller API','T1 catalogue + T2 approval','compute/fargate')
node(690,348,308,'Buyer MCP','T3 · published views only','compute/fargate')
node(690,489,308,'Channel gateway','Telegram · bot and actor binding','compute/fargate')
node(1052,278,221,'RDS PostgreSQL','Catalogue · audit · outbox','database/rds-postgresql-instance')
node(1052,481,221,'Outbox relay','Committed events','compute/fargate')
node(1052,602,221,'SQS + DLQ','Queue per consumer','integration/simple-queue-service-sqs')
node(690,602,308,'Consumer workers','Campaign draft · discovery index','compute/fargate')
arrow('M182 252H235');arrow('M328 289V348');tag(337,323,'fetch')
arrow('M182 238H202V137H562V348');tag(265,133,'seller API · HTTPS + token')
arrow('M182 390H203V444H462V385H484');tag(249,439,'MCP · HTTPS')
arrow('M102 489V463H465V403H484');tag(255,460,'webhook')
arrow('M102 289V309H193V526H235');tag(107,304,'sign in')
arrow('M644 370H661V252H690');arrow('M644 385H690');arrow('M644 403H660V526H690')
arrow('M998 252H1019V299H1052');arrow('M998 385H1018V335H1052')
arrow('M840 489V422');tag(850,462,'query catalogue')
arrow('M1162 352V481');tag(1172,422,'poll')
arrow('M1162 555V602');arrow('M1052 639H998')
label(28,756,'Local proof',17,'#153f39',700);label(146,756,'Seller approval transaction  /  PostgreSQL 17  /  MCP published reads  /  withdrawal',17)
label(28,787,'Reading the map',14,'#47616b',700);label(165,787,'Arrows follow requests or event delivery. Responses return on the same connection. AWS resources are proposed.',14,'#47616b')
emit('</svg>')
svg=''.join(parts)
(out/'deployment.svg').write_text(svg)
(out/'index.html').write_text('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>WakilKu cloud deployment</title><style>body{margin:0;background:#faf8f1}svg{display:block;width:100%;min-width:850px;height:auto}</style>'+svg)

parts.clear()
emit('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 650" role="img" aria-labelledby="ft fd"><title id="ft">WakilKu service flows</title><desc id="fd">Solid paths are locally tested; dashed paths are planned integrations. Each row reads left to right.</desc>')
emit((out/'flow-icons.svg').read_text().split('<defs>',1)[1].split('</defs>',1)[0].join(['<defs>','</defs>']))
rect(0,0,900,650,'#faf8f1',r=0)
label(30,48,'Service flows',32,'#153f39',700)
def line(x,y,end,planned):
    style=' stroke-dasharray="5 5"' if planned else ''
    emit(f'<path d="M{x} {y}H{end}m-6 -4 6 4-6 4" fill="none" stroke="#42695e" stroke-width="2"{style}/>')
line(560,40,596,False);label(605,45,'Local',15)
line(695,40,731,True);label(740,45,'Planned',15)
rows=[
 ('Import',True,[('Link','Shop link'),('ScanText','Extract'),('FileLock','Private draft')]),
 ('Publish',False,[('Signature','Seller approval'),('Database','Commit'),('PackageCheck','Published')]),
 ('Discover',False,[('Search','MCP query'),('ListFilter','Public view'),('PackageCheck','RM28 / box')]),
 ('Withdraw',False,[('Signature','Seller approval'),('EyeOff','Withdraw'),('SearchX','Hidden')]),
 ('Distribute',True,[('Mail','Outbox'),('Layers','Queues'),('GitFork','Campaign / index')]),
 ('Checkout',True,[('ShoppingBasket','Cart'),('BadgeCheck','Confirm order'),('ReceiptText','Verify payment')])]
for i,(title,planned,steps) in enumerate(rows):
    y=110+i*92
    label(32,y+4,f'{i+1:02}',14,'#775a34',700);label(68,y+5,title,21,'#153f39',700)
    for j,(icon,caption) in enumerate(steps):
        x=287+232*j
        rect(x-24,y-27,48,48,'#e5ede6' if not planned else '#f0e8d9',r=13)
        emit(f'<use href="#wk-{icon}" x="{x-14}" y="{y-17}" width="28" height="28" fill="none" stroke="#153f39" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>')
        emit(f'<text x="{x}" y="{y+43}" text-anchor="middle" font-family="Arial,sans-serif" font-size="16" fill="#153f39">{caption}</text>')
        if j<2:line(x+34,y-3,x+198,planned)
emit('</svg>')
flow=''.join(parts)
(out/'flows.svg').write_text(flow)
with (out/'index.html').open('a') as f:f.write('<section>'+flow+'</section></html>')
