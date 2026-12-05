GRANT USAGE ON SCHEMA public TO runtime, reader;
GRANT SELECT ON published_businesses, published_catalogue TO reader, runtime;
GRANT SELECT ON memberships, owned_assets, products, product_drafts,
  command_results, local_demo_sessions, catalogue_approvals TO runtime;
GRANT UPDATE (data) ON products TO runtime;
GRANT UPDATE (revision, data) ON product_drafts TO runtime;
GRANT INSERT ON command_results, catalogue_audit, catalogue_outbox, catalogue_approvals TO runtime;
GRANT UPDATE (consumed_at) ON catalogue_approvals TO runtime;

-- PostgreSQL requires UPDATE on a column to take T1's FOR SHARE row locks.
-- Reject the corresponding direct writes even if a new actor or asset ID is valid.
GRANT UPDATE (actor_id) ON memberships TO runtime;
GRANT UPDATE (id) ON owned_assets TO runtime;
CREATE FUNCTION forbid_runtime_identity_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF current_user = 'runtime' THEN
    RAISE EXCEPTION 'runtime may only lock this relation' USING ERRCODE = '42501';
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER protect_memberships BEFORE UPDATE ON memberships
FOR EACH STATEMENT EXECUTE FUNCTION forbid_runtime_identity_update();
CREATE TRIGGER protect_assets BEFORE UPDATE ON owned_assets
FOR EACH STATEMENT EXECUTE FUNCTION forbid_runtime_identity_update();
