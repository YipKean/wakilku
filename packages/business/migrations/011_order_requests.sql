CREATE TABLE order_requests (
  id uuid PRIMARY KEY,
  business_id uuid NOT NULL REFERENCES businesses(id),
  buyer_id uuid NOT NULL,
  product_id uuid NOT NULL REFERENCES products(id),
  idempotency_key text NOT NULL,
  fingerprint text NOT NULL,
  data jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE(buyer_id,business_id,idempotency_key),
  CHECK (data->>'id'=id::text AND data->>'business_id'=business_id::text AND data->>'product_id'=product_id::text),
  CHECK (data->>'status'='requested')
);
CREATE INDEX order_requests_shop_time ON order_requests(business_id,created_at DESC,id);
CREATE TABLE order_request_audit (
  id uuid PRIMARY KEY,
  order_request_id uuid NOT NULL REFERENCES order_requests(id),
  business_id uuid NOT NULL,
  actor_id uuid NOT NULL,
  action text NOT NULL CHECK(action='request'),
  outcome text NOT NULL CHECK(outcome='allow'),
  request_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
