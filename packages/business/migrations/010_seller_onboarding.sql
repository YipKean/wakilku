CREATE TABLE seller_onboarding_claims (
  actor_id uuid NOT NULL,
  business_id uuid NOT NULL,
  claimed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(actor_id,business_id),
  FOREIGN KEY(actor_id,business_id) REFERENCES memberships(actor_id,business_id) ON DELETE CASCADE
);
CREATE TABLE local_onboarding_fixture (
  business_id uuid PRIMARY KEY REFERENCES businesses(id)
);
REVOKE ALL ON seller_onboarding_claims,local_onboarding_fixture FROM PUBLIC;
