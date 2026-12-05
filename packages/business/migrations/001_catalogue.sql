CREATE TABLE businesses (
  id uuid PRIMARY KEY,
  data jsonb NOT NULL CHECK (data->>'id' = id::text),
  CHECK (data->>'status' IN ('draft','published','unpublished','archived'))
);
CREATE TABLE memberships (
  actor_id uuid NOT NULL,
  business_id uuid NOT NULL REFERENCES businesses(id),
  role text NOT NULL CHECK (role IN ('seller','buyer')),
  PRIMARY KEY(actor_id,business_id)
);
CREATE TABLE owned_assets (
  id uuid PRIMARY KEY,
  business_id uuid NOT NULL REFERENCES businesses(id)
);
CREATE TABLE products (
  id uuid PRIMARY KEY,
  business_id uuid NOT NULL REFERENCES businesses(id),
  data jsonb NOT NULL,
  CHECK (data->>'id' = id::text AND data->>'business_id' = business_id::text),
  CHECK (data->>'status' IN ('draft','pending_review','published','unpublished','archived')),
  CHECK ((data->>'revision')::integer > 0),
  CHECK (data->>'currency' = 'MYR'),
  CHECK ((data->>'price_minor')::bigint >= 0),
  CHECK ((data->>'quantity_per_unit')::integer > 0)
);
CREATE TABLE product_drafts (
  product_id uuid PRIMARY KEY REFERENCES products(id),
  revision integer NOT NULL CHECK (revision > 0),
  data jsonb NOT NULL
);
CREATE TABLE command_results (
  actor_id uuid NOT NULL,
  business_id uuid NOT NULL REFERENCES businesses(id),
  action text NOT NULL,
  idempotency_key text NOT NULL,
  fingerprint text NOT NULL,
  result jsonb NOT NULL,
  PRIMARY KEY(actor_id,business_id,action,idempotency_key)
);
CREATE TABLE catalogue_audit (
  id uuid PRIMARY KEY,
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  actor_id uuid NOT NULL,
  business_id uuid NOT NULL,
  product_id uuid NOT NULL,
  action text NOT NULL,
  outcome text NOT NULL,
  revision integer NOT NULL,
  request_id uuid NOT NULL
);
CREATE TABLE catalogue_outbox (
  event_id uuid PRIMARY KEY,
  event jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE VIEW published_businesses AS
SELECT b.id,jsonb_strip_nulls(jsonb_build_object('id',b.data->'id',
  'slug',b.data->'slug',
  'name',b.data->'name',
  'description',b.data->'description',
  'locale',b.data->'locale',
  'status',b.data->'status',
  'service_area',b.data->'service_area',
  'links',b.data->'links',
  'revision',b.data->'revision')) AS business
FROM businesses b WHERE b.data->>'status'='published';
CREATE VIEW published_catalogue AS
SELECT p.id AS product_id,p.business_id,jsonb_strip_nulls(jsonb_build_object('id',p.data->'id',
  'business_id',p.data->'business_id',
  'name',p.data->'name',
  'description',p.data->'description',
  'category',p.data->'category',
  'price_minor',p.data->'price_minor',
  'currency',p.data->'currency',
  'unit',p.data->'unit',
  'quantity_per_unit',p.data->'quantity_per_unit',
  'media',p.data->'media',
  'tags',p.data->'tags',
  'availability',p.data->'availability',
  'status',p.data->'status',
  'revision',p.data->'revision',
  'created_at',p.data->'created_at',
  'updated_at',p.data->'updated_at')) AS product,b.business
FROM products p JOIN published_businesses b ON b.id=p.business_id
WHERE p.data->>'status'='published';

CREATE UNIQUE INDEX catalogue_outbox_resource_revision ON catalogue_outbox ((event->>'event_type'), (event->'data'->>'product_id'), (event->'data'->>'revision'));
