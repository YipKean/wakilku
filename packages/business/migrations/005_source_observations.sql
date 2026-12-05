CREATE TABLE source_observations (
  dataset_id text PRIMARY KEY,
  source_sha256 text NOT NULL CHECK (source_sha256 ~ '^[a-f0-9]{64}$'),
  observation jsonb NOT NULL,
  loaded_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE source_observation_sessions (
  token_hash text PRIMARY KEY CHECK (token_hash ~ '^[a-f0-9]{64}$'),
  dataset_id text NOT NULL REFERENCES source_observations(dataset_id),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz
);
REVOKE ALL ON source_observations,source_observation_sessions FROM PUBLIC;
