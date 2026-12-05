# Shared contracts v0.1

Machine-readable seed contracts for Codex. JSON Schemas use draft 2020-12. OpenAPI 3.1 uses a common response envelope and links the product/business schemas; individual endpoints and all domain-specific fields should be refined with the owners before production. `tools.json` describes provider-independent tool metadata, not provider-native tool payloads; adapters translate. `events.json` declares event producers/consumers. `fixtures/` contains fictional sample records; `examples/` contains protocol payloads. All sample IDs are valid UUIDs. Schema checks cannot prove business authorization, state invariants, external integration or correctness.

Run `python scripts/validate_contracts.py` from root after installing `jsonschema` and `PyYAML` if needed. It validates JSON parsing, representative fixtures, live message examples, event example, and OpenAPI local reference resolution. Update schemas, fixtures and tests together. No production credentials.
