import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { createApprovalPort, ApprovalError } from "../ai-core/server/approval.mjs";
import { search } from "../buyer-agent/catalogue.mjs";
import { createMockRunner } from "../ai-core/server/mock-tools.mjs";

const seedSql = new URL("../../primitives/link-import/sample-db/seed.sql", import.meta.url);
// This fixed fictional actor demonstrates the approval boundary without authentication.
const fixtureIds = {
  actorId: "seller-demo-ah-bakes",
  shopId: "11111111-1111-4111-8111-111111111111",
  productId: "22222222-2222-4222-8222-222222222222",
};
export function createImportReview() {
  if (arguments.length) throw new TypeError("The fictional review context is fixed.");
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync(seedSql, "utf8"));
  const approvals = createApprovalPort(db);
  const initial = db
    .prepare(`SELECT * FROM private_import_revisions WHERE product_id = ?`)
    .get(fixtureIds.productId);
  let revision = initial.revision;
  let status = "pending_review";
  let currentChallenge = null;
  let currentAction = null;
  let challengeExpiresAt = 0;
  const challengeBindings = new Map();

  function snapshot(extra = {}) {
    const product = db.prepare("SELECT * FROM products WHERE id = ?").get(fixtureIds.productId);
    const proposal = db
      .prepare("SELECT * FROM private_import_revisions WHERE product_id = ?")
      .get(fixtureIds.productId);
    return {
      revision,
      challenge: currentChallenge,
      priceSen: product.price_sen,
      proposedSen: status === "pending_review" ? proposal.proposed_price_sen : null,
      sourceUrl: proposal.source_url,
      evidence: proposal.price_evidence,
      published: product.status === "published",
      productId: product.id,
      productRevision: product.revision,
      unit: product.unit,
      quantityPerUnit: product.quantity_per_unit,
      status,
      ...extra,
    };
  }

  function issue(action, proposedSen) {
    currentAction = action;
    const binding = {
      role: "seller",
      actorId: fixtureIds.actorId,
      shopId: fixtureIds.shopId,
      action,
      productId: fixtureIds.productId,
      revision,
      change: {
        proposedSen,
        productRevision: db.prepare("SELECT revision FROM products WHERE id = ?").get(fixtureIds.productId)
          .revision,
      },
    };
    currentChallenge = approvals.issue(binding);
    challengeBindings.set(currentChallenge, binding);
    challengeExpiresAt = Date.now() + 5 * 60 * 1000;
  }

  function view() {
    if (status !== "withdrawn" && (!currentChallenge || challengeExpiresAt <= Date.now())) {
      issue(
        status === "pending_review" ? "confirm_import" : "withdraw_import",
        db
          .prepare("SELECT proposed_price_sen FROM private_import_revisions WHERE product_id = ?")
          .get(fixtureIds.productId).proposed_price_sen,
      );
    }
    return snapshot();
  }

  function assertRevision(expected) {
    if (!Number.isSafeInteger(expected) || expected !== revision) throw new ApprovalError("stale_revision");
  }

  function edit(priceSen, expectedRevision) {
    assertRevision(expectedRevision);
    if (status !== "pending_review") throw new ApprovalError("proposal_not_editable");
    if (!Number.isSafeInteger(priceSen) || priceSen < 1 || priceSen > 100_000_000) {
      throw new ApprovalError("invalid_price");
    }
    db.prepare("UPDATE private_import_revisions SET proposed_price_sen = ? WHERE product_id = ?").run(
      priceSen,
      fixtureIds.productId,
    );
    revision += 1;
    currentChallenge = null;
    issue("confirm_import", priceSen);
    return snapshot();
  }

  function reject(expectedRevision) {
    assertRevision(expectedRevision);
    if (status !== "pending_review") throw new ApprovalError("proposal_not_rejectable");
    status = "rejected";
    revision += 1;
    currentChallenge = null;
    return view();
  }

  function approve(expectedRevision, challenge, action) {
    const binding = challengeBindings.get(challenge);
    if (!binding || binding.action !== action || binding.revision !== expectedRevision) {
      throw new ApprovalError("challenge_mismatch");
    }
    const result = approvals.consume(challenge, binding, () => {
      assertRevision(expectedRevision);
      if (challenge !== currentChallenge || action !== currentAction) {
        throw new ApprovalError("challenge_mismatch");
      }
      const proposal = db
        .prepare("SELECT proposed_price_sen FROM private_import_revisions WHERE product_id = ?")
        .get(fixtureIds.productId).proposed_price_sen;
      const product = db.prepare("SELECT revision FROM products WHERE id = ?").get(fixtureIds.productId);
      if (binding.change.proposedSen !== proposal || binding.change.productRevision !== product.revision) {
        throw new ApprovalError("challenge_mismatch");
      }
      if (action === "confirm_import") {
        if (status !== "pending_review") throw new ApprovalError("proposal_not_confirmable");
        const update = db
          .prepare(
            `UPDATE products SET price_sen = ?, revision = revision + 1,
          approved_at = ? WHERE id = ? AND revision = ? AND status = 'published'`,
          )
          .run(proposal, new Date().toISOString(), fixtureIds.productId, product.revision);
        if (update.changes !== 1) throw new ApprovalError("stale_revision");
      } else {
        if (status !== "rejected" && status !== "confirmed")
          throw new ApprovalError("proposal_not_withdrawable");
        const update = db
          .prepare(
            `UPDATE products SET status = 'unpublished', revision = revision + 1
          WHERE id = ? AND revision = ? AND status = 'published'`,
          )
          .run(fixtureIds.productId, product.revision);
        if (update.changes !== 1) throw new ApprovalError("stale_revision");
      }
      return { status: action === "confirm_import" ? "confirmed" : "withdrawn" };
    });
    if (!result.replayed) {
      status = result.status;
      revision += 1;
      currentChallenge = null;
    }
    return result;
  }

  function confirm(expectedRevision, challenge) {
    const result = approve(expectedRevision, challenge, "confirm_import");
    return snapshot({ replayed: result.replayed });
  }

  function withdraw(expectedRevision, challenge) {
    const result = approve(expectedRevision, challenge, "withdraw_import");
    return snapshot({ replayed: result.replayed });
  }

  function publishedProjection() {
    const publicRows = db
      .prepare("SELECT * FROM published_catalogue WHERE product_id = ?")
      .all(fixtureIds.productId);
    const businesses = publicRows.map((row) => ({
      id: row.shop_id,
      status: "published",
      name: row.shop_name,
      service_area: row.locality,
    }));
    const products = publicRows.map((row) => ({
      id: row.product_id,
      business_id: row.shop_id,
      name: row.name,
      price_minor: row.price_sen,
      currency: row.currency,
      unit: row.unit,
      quantity_per_unit: row.quantity_per_unit,
      availability: row.availability,
      status: "published",
    }));
    return { businesses, products };
  }

  const run = createMockRunner({ role: "buyer", shopId: fixtureIds.shopId }, (args) =>
    search(publishedProjection(), args),
  );
  function buyer() {
    return run("search_products", { query: "cookies" });
  }

  function close() {
    db.close();
  }

  return { view, edit, reject, confirm, withdraw, buyer, exportCatalogue: publishedProjection, close };
}
