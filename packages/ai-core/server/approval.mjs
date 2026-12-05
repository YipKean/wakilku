import { randomUUID } from "node:crypto";

export class ApprovalError extends Error {
  constructor(code) {
    super(code);
    this.name = "ApprovalError";
    this.code = code;
  }
}

// This temporary table belongs to the in-memory demo database, not the shared schema.
export function createApprovalPort(db, now = () => Date.now()) {
  db.exec(`CREATE TEMP TABLE IF NOT EXISTS simulated_approvals (
    challenge TEXT PRIMARY KEY,
    binding TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    result TEXT
  )`);

  function issue(binding, ttlMs = 5 * 60 * 1000) {
    if (
      binding.role !== "seller" ||
      !binding.actorId ||
      !binding.shopId ||
      !binding.productId ||
      !binding.action ||
      !binding.change ||
      !Number.isSafeInteger(binding.revision) ||
      !Number.isSafeInteger(ttlMs) ||
      ttlMs <= 0
    )
      throw new ApprovalError("approval_denied");
    const challenge = randomUUID();
    db.prepare("INSERT INTO simulated_approvals VALUES (?, ?, ?, NULL)").run(
      challenge,
      JSON.stringify(binding),
      now() + ttlMs,
    );
    return challenge;
  }

  function consume(challenge, binding, apply) {
    if (binding.role !== "seller") throw new ApprovalError("approval_denied");
    // Nested savepoints keep consumption reversible in the caller's transaction.
    db.exec("SAVEPOINT approval");
    try {
      const row = db
        .prepare("SELECT binding, expires_at, result FROM simulated_approvals WHERE challenge = ?")
        .get(challenge);
      if (!row || row.binding !== JSON.stringify(binding)) throw new ApprovalError("challenge_mismatch");
      if (row.result !== null) {
        const result = JSON.parse(row.result);
        db.exec("RELEASE approval");
        return { ...result, replayed: true };
      }
      if (row.expires_at <= now()) throw new ApprovalError("challenge_expired");

      const result = apply();
      if (!result || typeof result.then === "function") throw new ApprovalError("invalid_outcome");
      const write = db
        .prepare("UPDATE simulated_approvals SET result = ? WHERE challenge = ? AND result IS NULL")
        .run(JSON.stringify(result), challenge);
      if (write.changes !== 1) throw new ApprovalError("already_consumed");
      db.exec("RELEASE approval");
      return { ...result, replayed: false };
    } catch (error) {
      db.exec("ROLLBACK TO approval; RELEASE approval");
      throw error;
    }
  }

  return { issue, consume };
}
