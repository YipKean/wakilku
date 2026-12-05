CREATE TABLE source_observation_grants (
  token_hash text NOT NULL REFERENCES source_observation_sessions(token_hash) ON DELETE CASCADE,
  dataset_id text NOT NULL REFERENCES source_observations(dataset_id),
  PRIMARY KEY(token_hash,dataset_id)
);
REVOKE ALL ON source_observation_grants FROM PUBLIC;
