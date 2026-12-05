CREATE TABLE firebase_seller_mappings (
  project_id text NOT NULL,
  firebase_uid text NOT NULL,
  actor_id uuid NOT NULL,
  business_id uuid NOT NULL,
  PRIMARY KEY(project_id,firebase_uid),
  FOREIGN KEY(actor_id,business_id) REFERENCES memberships(actor_id,business_id)
);
ALTER TABLE local_demo_sessions ADD COLUMN firebase_project text;
ALTER TABLE local_demo_sessions ADD COLUMN firebase_uid text;
ALTER TABLE local_demo_sessions ADD COLUMN firebase_auth_time bigint;
ALTER TABLE local_demo_sessions ADD CONSTRAINT firebase_session_identity CHECK (
  (firebase_project IS NULL AND firebase_uid IS NULL AND firebase_auth_time IS NULL) OR
  (firebase_project IS NOT NULL AND firebase_uid IS NOT NULL AND firebase_auth_time IS NOT NULL)
);
REVOKE ALL ON firebase_seller_mappings FROM PUBLIC;
