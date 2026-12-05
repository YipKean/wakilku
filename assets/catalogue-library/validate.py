"""Validate the UI sample against the published business and product contracts."""
import json
from pathlib import Path

from jsonschema import Draft202012Validator, FormatChecker

directory = Path(__file__).resolve().parent
schemas = directory.parents[1] / "agamennon-codex/contracts/schemas"
catalogue = json.loads((directory / "catalogue.json").read_text())
if set(catalogue) != {"businesses", "products"}:
    raise ValueError("Expected businesses and products at the top level")

ids = set()
for key, schema_name in [("businesses", "business"), ("products", "product")]:
    schema = json.loads((schemas / f"{schema_name}.schema.json").read_text())
    validator = Draft202012Validator(schema, format_checker=FormatChecker())
    records = catalogue[key]
    if not isinstance(records, list) or not records:
        raise ValueError(f"{key} must be a non-empty array")
    for index, record in enumerate(records):
        for error in validator.iter_errors(record):
            raise ValueError(f"{key}[{index}]{error.json_path[1:]}: {error.message}")
        if record["id"] in ids or record["status"] != "published":
            raise ValueError(f"Duplicate or unpublished record in {key}[{index}]")
        ids.add(record["id"])

shops = {shop["id"] for shop in catalogue["businesses"]}
for product in catalogue["products"]:
    if product["business_id"] not in shops:
        raise ValueError(f"Missing business for {product['name']}")
    if type(product["price_minor"]) is not int:
        raise ValueError(f"Expected integer sen for {product['name']}")

print(f"Validated {len(shops)} businesses and {len(catalogue['products'])} products.")
