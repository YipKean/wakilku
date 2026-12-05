CREATE TABLE seller_source_imports (
  id uuid PRIMARY KEY,
  actor_id uuid NOT NULL,
  business_id uuid NOT NULL REFERENCES businesses(id),
  preview jsonb NOT NULL,
  selection_fingerprint text,
  selected jsonb,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX seller_source_imports_scope ON seller_source_imports(actor_id,business_id);
