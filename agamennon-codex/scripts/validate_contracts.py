from pathlib import Path
import json
from jsonschema import Draft202012Validator, FormatChecker
root=Path(__file__).resolve().parents[1]/'contracts'
def read(p):return json.loads((root/p).read_text())
for p in root.rglob('*.json'):json.loads(p.read_text())
for name,path in [('business','fixtures/business.json'),('product','fixtures/product.json'),('event','examples/product-published.json')]:
 s=read(f'schemas/{name}.schema.json'); Draft202012Validator.check_schema(s); Draft202012Validator(s,format_checker=FormatChecker()).validate(read(path))
s=read('schemas/live-message.schema.json');Draft202012Validator.check_schema(s)
for item in read('examples/live-messages.json'):Draft202012Validator(s,format_checker=FormatChecker()).validate(item)
a=read('openapi.json')
def walk(node):
 if isinstance(node,dict):
  for k,v in node.items():
   if k=='$ref':
    if v.startswith('#/'):
     n=a
     for part in v[2:].split('/'):n=n[part]
    elif not (root/v).is_file():raise ValueError(v)
   else:walk(v)
 elif isinstance(node,list):
  for v in node:walk(v)
walk(a)
print('PASS: JSON, example schemas, live messages and OpenAPI references. Not a full OpenAPI or integration test.')
