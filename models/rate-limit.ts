import { createHash } from "node:crypto";
import { and, eq, gt, sql } from "drizzle-orm";
import { createRateLimitStore } from "@gorth-com/principle/modules/rate-limit";
import { rateLimit } from "@/database/rate-limit";

const lookup = (key: string) =>
  eq(rateLimit.key, createHash("sha256").update(key).digest("hex"));

export const rateLimitStore = createRateLimitStore({
  prefix: "payment:http:",
  windowMs: 60_000,
  storage: {
    async increment({ key, now, windowMs }) {
      const { database } = await import("@/database");
      const expired = sql`${rateLimit.lastRequest} + ${windowMs}::bigint <= ${now}::bigint`;
      const [row] = await database.insert(rateLimit).values({
        key: createHash("sha256").update(key).digest("hex"), count: 1, lastRequest: now,
      }).onConflictDoUpdate({
        target: rateLimit.key,
        set: {
          count: sql`case when ${expired} then 1 else ${rateLimit.count} + 1 end`,
          lastRequest: sql`case when ${expired} then ${now}::bigint else ${rateLimit.lastRequest} end`,
        },
      }).returning({ count: rateLimit.count, lastRequest: rateLimit.lastRequest });
      if (!row) throw new Error("rate_limit_increment_failed");
      return { totalHits: row.count, resetAt: row.lastRequest + windowMs };
    },
    async get(key, now) {
      const { database } = await import("@/database");
      const windowMs = 60_000;
      const [row] = await database.select({ count: rateLimit.count, lastRequest: rateLimit.lastRequest })
        .from(rateLimit).where(and(lookup(key), gt(sql`${rateLimit.lastRequest} + ${windowMs}::bigint`, sql`${now}::bigint`)));
      return row && { totalHits: row.count, resetAt: row.lastRequest + windowMs };
    },
    async decrement(key) {
      const { database } = await import("@/database");
      await database.update(rateLimit).set({ count: sql`greatest(${rateLimit.count} - 1, 0)` }).where(lookup(key));
    },
    async resetKey(key) {
      const { database } = await import("@/database");
      await database.delete(rateLimit).where(lookup(key));
    },
  },
});
