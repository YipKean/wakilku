-- Keep private bytes and upload replay keys out of the public catalogue projection.
CREATE TABLE product_photos (
  asset_id uuid PRIMARY KEY REFERENCES owned_assets(id),
  product_id uuid NOT NULL REFERENCES products(id),
  actor_id uuid NOT NULL,
  business_id uuid NOT NULL REFERENCES businesses(id),
  upload_key uuid NOT NULL,
  source_hash text NOT NULL,
  draft_revision integer NOT NULL CHECK (draft_revision > 0),
  jpeg bytea CHECK (octet_length(jpeg) BETWEEN 1 AND 8388608),
  was_attached boolean NOT NULL DEFAULT false,
  expires_at timestamptz DEFAULT (clock_timestamp() + interval '24 hours'),
  UNIQUE (business_id, actor_id, upload_key)
);
CREATE INDEX product_photos_expiry ON product_photos(expires_at) WHERE jpeg IS NOT NULL AND expires_at IS NOT NULL;
