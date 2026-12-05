CREATE TABLE catalogue_approvals (
  id uuid PRIMARY KEY,
  binding_digest text NOT NULL CHECK (length(binding_digest) = 64),
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz
);
