CREATE TABLE private_import_evidence (
  product_id uuid NOT NULL REFERENCES products(id),
  draft_revision integer NOT NULL,
  business_id uuid NOT NULL REFERENCES businesses(id),
  actor_id uuid NOT NULL,
  source jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(product_id,draft_revision)
);
CREATE TABLE rehearsal_profile_history (
  business_id uuid NOT NULL REFERENCES businesses(id),
  revision integer NOT NULL,
  data jsonb NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(business_id,revision)
);
REVOKE ALL ON private_import_evidence,rehearsal_profile_history FROM PUBLIC;
