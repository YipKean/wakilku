CREATE TABLE business_link_drafts (
  business_id uuid PRIMARY KEY REFERENCES businesses(id),
  revision integer NOT NULL CHECK(revision>0),
  links jsonb NOT NULL,
  location_visibility text NOT NULL CHECK(location_visibility IN ('private','public'))
);
CREATE TABLE business_profile_audit (
  id uuid PRIMARY KEY,
  actor_id uuid NOT NULL,
  business_id uuid NOT NULL REFERENCES businesses(id),
  revision integer NOT NULL,
  request_id uuid NOT NULL,
  before_links jsonb NOT NULL,
  after_links jsonb NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE source_observation_links (
  dataset_id text PRIMARY KEY REFERENCES source_observations(dataset_id),
  source_url text NOT NULL,
  links jsonb NOT NULL,
  source_sha256 text NOT NULL CHECK(source_sha256 ~ '^[a-f0-9]{64}$')
);
REVOKE ALL ON business_link_drafts,business_profile_audit,source_observation_links FROM PUBLIC;
