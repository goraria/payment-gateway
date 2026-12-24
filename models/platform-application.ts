import { and, asc, eq, isNull, sql } from "drizzle-orm";

import { platformApplication } from "@/database/platform-application";
import type { PlatformApplicationAccess, PlatformApplicationOrder, PlatformApplicationSync } from "@/schemas/platform-application";
import { isProduction } from "@/utils/environment";

export async function rawFindEnabledPlatformApplicationByClientId(
  environment: typeof platformApplication.$inferSelect.environment,
  clientId: string,
) {
  const { database } = await import("@/database");
  const [binding] = await database
    .select({
      application: platformApplication.application,
      machineEnabled: platformApplication.machineEnabled,
    })
    .from(platformApplication)
    .where(and(
      eq(platformApplication.environment, environment),
      eq(platformApplication.clientId, clientId),
      eq(platformApplication.enabled, true),
      isNull(platformApplication.deletedAt),
    ))
    .limit(1);
  return binding;
}

export async function rawSeedPlatformApplications(
  environment: typeof platformApplication.$inferInsert.environment,
  bindings: Pick<typeof platformApplication.$inferInsert, "clientId" | "application" | "machineEnabled">[],
) {
  const { database } = await import("@/database");
  return database.transaction(async (transaction) => {
    await lockPlatformApplications(transaction, environment);
    const existing = await transaction
      .select({
        clientId: platformApplication.clientId,
        sortOrder: platformApplication.sortOrder,
      })
      .from(platformApplication)
      .where(eq(platformApplication.environment, environment));
    const registered = new Set(existing.map((row) => row.clientId));
    let sortOrder = Math.max(-1, ...existing.map((row) => row.sortOrder)) + 1;
    const additions = bindings
      .filter((binding) => !registered.has(binding.clientId))
      .map((binding) => ({ ...binding, environment, enabled: true, sortOrder: sortOrder++ }));
    if (!additions.length) return 0;
    const inserted = await transaction
      .insert(platformApplication)
      .values(additions)
      .onConflictDoNothing()
      .returning({ id: platformApplication.id });
    return inserted.length;
  });
}

const managementFields = {
  id: platformApplication.id,
  clientId: platformApplication.clientId,
  application: platformApplication.application,
  enabled: platformApplication.enabled,
  machineEnabled: platformApplication.machineEnabled,
  sortOrder: platformApplication.sortOrder,
};

type Database = typeof import("@/database").database;
type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

function activeApplications(environment: typeof platformApplication.$inferSelect.environment) {
  return and(
    eq(platformApplication.environment, environment),
    isNull(platformApplication.deletedAt),
  );
}

function listApplications(executor: Pick<Database, "select">, environment: typeof platformApplication.$inferSelect.environment) {
  return executor.select(managementFields).from(platformApplication)
    .where(activeApplications(environment))
    .orderBy(asc(platformApplication.sortOrder), asc(platformApplication.id));
}

async function lockPlatformApplications(transaction: Transaction, environment: typeof platformApplication.$inferSelect.environment) {
  await transaction.select({
    lock: sql`pg_advisory_xact_lock(hashtext(${`platform_application:${environment}`}))`,
  }).from(sql`(values (1)) as lock_scope(value)`);
}

export async function rawListPlatformApplicationsManagement() {
  const { database } = await import("@/database");
  return listApplications(database, isProduction ? "production" : "local");
}

export async function rawReorderPlatformApplicationsManagement({ before, after }: PlatformApplicationOrder) {
  const { database } = await import("@/database");
  const environment = isProduction ? "production" : "local";
  return database.transaction(async (transaction) => {
    await lockPlatformApplications(transaction, environment);
    const current = await listApplications(transaction, environment).for("update");
    if (current.length !== before.length || current.some((row, index) => row.id !== before[index])) {
      return undefined;
    }
    if (after.length === 0) return current;
    const positions = after.map((id, index) => sql`when ${id}::uuid then ${index}::int`);
    await transaction.update(platformApplication).set({
      sortOrder: sql`case ${platformApplication.id} ${sql.join(positions, sql` `)} else ${platformApplication.sortOrder} end`,
      updatedAt: new Date(),
    }).where(activeApplications(environment));
    return listApplications(transaction, environment);
  });
}

export async function rawUpdatePlatformApplicationManagement(input: PlatformApplicationAccess) {
  const { database } = await import("@/database");
  const environment = isProduction ? "production" : "local";
  const where = and(activeApplications(environment), eq(platformApplication.id, input.id));
  return database.transaction(async (transaction) => {
    await lockPlatformApplications(transaction, environment);
    const [current] = await transaction.select(managementFields).from(platformApplication)
      .where(where).for("update");
    if (!current) return { result: "missing" as const };
    const enabled = input.enabled ?? current.enabled;
    const machineEnabled = input.machineEnabled ?? current.machineEnabled;
    if (enabled && current.application === null && !machineEnabled) {
      return { result: "machine_required" as const };
    }
    await transaction.update(platformApplication).set({
      enabled,
      machineEnabled,
      updatedAt: new Date(),
    }).where(where);
    return { result: "updated" as const, items: await listApplications(transaction, environment) };
  });
}

// A sync can only narrow access. New or reclassified clients need a local approval.
export async function rawSyncPlatformApplicationsManagement({ bindings }: PlatformApplicationSync) {
  const { database } = await import("@/database");
  const environment = isProduction ? "production" : "local";
  return database.transaction(async (transaction) => {
    await lockPlatformApplications(transaction, environment);
    const current = await transaction
      .select({ ...managementFields, deletedAt: platformApplication.deletedAt })
      .from(platformApplication)
      .where(eq(platformApplication.environment, environment))
      .for("update");
    const active = current.filter((row) => !row.deletedAt);
    const byClient = new Map(active.map((row) => [row.clientId, row]));
    const deleted = new Set(current.filter((row) => row.deletedAt).map((row) => row.clientId));
    const additions: (typeof platformApplication.$inferInsert)[] = [];
    let sortOrder = Math.max(-1, ...active.map((row) => row.sortOrder)) + 1;
    for (const { clientId, application, machineEnabled } of bindings) {
      const row = byClient.get(clientId);
      const eligible = application !== null || machineEnabled;
      if (!row) {
        if (eligible && !deleted.has(clientId)) {
          additions.push({ environment, clientId, application, sortOrder: sortOrder++,
            enabled: false, machineEnabled: false });
        }
        continue;
      }
      const namespace = eligible ? application : row.application;
      const unchanged = eligible && namespace === row.application;
      const machine = unchanged && row.machineEnabled && machineEnabled;
      const enabled = unchanged && row.enabled && (namespace !== null || machine);
      if (row.enabled === enabled && row.machineEnabled === machine && row.application === namespace)
        continue;
      await transaction.update(platformApplication).set({
        application: namespace, enabled, machineEnabled: machine, updatedAt: new Date(),
      }).where(eq(platformApplication.id, row.id));
    }
    if (active.length + additions.length > 500) throw new Error("platform_application_limit");
    if (additions.length) await transaction.insert(platformApplication).values(additions);
    return listApplications(transaction, environment);
  });
}
