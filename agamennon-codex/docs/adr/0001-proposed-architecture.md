# ADR 0001 — Proposed MVP architecture
Status: proposed; requires three-owner approval.
Use a TypeScript modular monolith with one PostgreSQL store, shared PWA, persistent Live gateway, durable jobs, and MCP adapter. Preserve T1/T2/T3 ownership through typed services, event contracts and authorization. Alternatives: three isolated applications or microservices, rejected for MVP due to integration overhead. Revisit after measured scale or deployment constraints. See planning/decisions.md for unresolved decisions.
