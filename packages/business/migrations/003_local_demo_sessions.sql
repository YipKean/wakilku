CREATE TABLE local_demo_sessions (
  token_hash text PRIMARY KEY CHECK (length(token_hash) = 64),
  actor_id uuid NOT NULL,
  business_id uuid NOT NULL,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  FOREIGN KEY (actor_id,business_id) REFERENCES memberships(actor_id,business_id)
);
REVOKE ALL ON local_demo_sessions, catalogue_approvals FROM PUBLIC;
