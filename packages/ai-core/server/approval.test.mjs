import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { ApprovalError, createApprovalPort } from "./approval.mjs";

test("approval binds seller, shop, action, change and revision; rollback and retries are safe", () => {
  let now = 1_000;
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE effects (count INTEGER NOT NULL); INSERT INTO effects VALUES (0)");
  const approvals = createApprovalPort(db, () => now);
  const binding = {
    role: "seller",
    actorId: "seller",
    shopId: "shop",
    action: "publish",
    productId: "product",
    revision: 4,
    change: { priceSen: 3000 },
  };
  const challenge = approvals.issue(binding, 10);
  assert.throws(() => approvals.issue({ ...binding, role: "buyer" }), /approval_denied/);
  db.exec("BEGIN");
  approvals.consume(challenge, binding, () => {
    db.exec("UPDATE effects SET count = count + 1");
    return { outcome: "published" };
  });
  db.exec("ROLLBACK");

  assert.throws(
    () => approvals.consume(challenge, { ...binding, actorId: "buyer" }, () => {}),
    (error) => error instanceof ApprovalError && error.code === "challenge_mismatch",
  );
  assert.throws(
    () => approvals.consume(challenge, { ...binding, change: { priceSen: 3100 } }, () => {}),
    (error) => error instanceof ApprovalError && error.code === "challenge_mismatch",
  );
  assert.throws(
    () =>
      approvals.consume(challenge, binding, () => {
        throw Error("abort");
      }),
    /abort/,
  );
  assert.equal(db.prepare("SELECT count FROM effects").get().count, 0);

  const first = approvals.consume(challenge, binding, () => {
    db.exec("UPDATE effects SET count = count + 1");
    return { outcome: "published" };
  });
  const retry = approvals.consume(challenge, binding, () => {
    db.exec("UPDATE effects SET count = count + 1");
    return { outcome: "published" };
  });
  assert.deepEqual(first, { outcome: "published", replayed: false });
  assert.deepEqual(retry, { outcome: "published", replayed: true });
  assert.equal(db.prepare("SELECT count FROM effects").get().count, 1);

  const expired = approvals.issue({ ...binding, revision: 5 }, 10);
  now += 10;
  assert.throws(
    () => approvals.consume(expired, { ...binding, revision: 5 }, () => {}),
    (error) => error instanceof ApprovalError && error.code === "challenge_expired",
  );
  db.close();
});
