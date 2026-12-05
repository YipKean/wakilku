import { DatabaseSync } from "node:sqlite";

export function openCampaignStore(path, businessId) {
  if (path === ":memory:" || path.startsWith("file:")) throw new TypeError("Use a private campaign file.");
  const database = new DatabaseSync(path);
  if (database.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name != 'campaign_drafts' LIMIT 1").get()) {
    database.close();
    throw new Error("Use a separate campaign file.");
  }
  database.exec(`
    CREATE TABLE IF NOT EXISTS campaign_drafts (
      business_id TEXT NOT NULL,
      product_id TEXT NOT NULL,
      product_revision INTEGER NOT NULL,
      campaign_revision INTEGER NOT NULL,
      withdrawn INTEGER NOT NULL DEFAULT 0,
      draft_json TEXT NOT NULL,
      PRIMARY KEY (business_id, product_id)
    ) STRICT
  `);
  const read = database.prepare("SELECT product_revision, campaign_revision, withdrawn, draft_json FROM campaign_drafts WHERE business_id = ? AND product_id = ?");
  const insert = database.prepare("INSERT OR IGNORE INTO campaign_drafts (business_id, product_id, product_revision, campaign_revision, withdrawn, draft_json) VALUES (?, ?, ?, ?, 0, ?)");
  const update = database.prepare("UPDATE campaign_drafts SET product_revision = ?, campaign_revision = ?, withdrawn = 0, draft_json = ? WHERE business_id = ? AND product_id = ? AND campaign_revision = ? AND product_revision <= ? AND (withdrawn = 0 OR product_revision < ?)");
  const insertTombstone = database.prepare("INSERT OR IGNORE INTO campaign_drafts (business_id, product_id, product_revision, campaign_revision, withdrawn, draft_json) VALUES (?, ?, ?, 1, 1, '{}')");
  const withdraw = database.prepare(`UPDATE campaign_drafts SET product_revision = MAX(product_revision, ?),
    campaign_revision = campaign_revision + 1, withdrawn = 1, draft_json = '{}'
    WHERE business_id = ? AND product_id = ? AND campaign_revision = ?`);
  const store = productId => ({
    load() {
      const row = read.get(businessId, productId);
      return row && {
        productRevision: row.product_revision,
        campaignRevision: row.campaign_revision,
        withdrawn: row.withdrawn === 1,
        campaign: row.withdrawn ? null : JSON.parse(row.draft_json),
      };
    },
    revision() { return read.get(businessId, productId)?.campaign_revision ?? null; },
    save(state, expectedRevision) {
      const json = JSON.stringify(state.campaign);
      if (expectedRevision === null)
        return insert.run(businessId, productId, state.productRevision, state.campaign.revision, json).changes === 1;
      return update.run(state.productRevision, state.campaign.revision, json, businessId, productId, expectedRevision, state.productRevision, state.productRevision).changes === 1;
    },
    withdraw(productRevision, expectedRevision = this.revision()) {
      if (expectedRevision === null)
        return insertTombstone.run(businessId, productId, productRevision).changes === 1;
      const row = read.get(businessId, productId);
      if (row?.campaign_revision !== expectedRevision) return false;
      if (row.withdrawn && row.product_revision >= productRevision) return true;
      return withdraw.run(productRevision, businessId, productId, expectedRevision).changes === 1;
    },
  });
  return { forProduct: store, close: () => database.close() };
}
