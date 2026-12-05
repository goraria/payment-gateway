import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const platformApplication = pgTable(
  "platform_application",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    environment: text("environment").$type<"local" | "production">().notNull(),
    clientId: text("client_id").notNull(),
    application: text("application"),
    enabled: boolean("enabled").notNull().default(false),
    machineEnabled: boolean("machine_enabled").notNull().default(false),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("platform_application_environment_client_uidx")
      .on(table.environment, table.clientId)
      .where(sql`${table.deletedAt} is null`),
    check("platform_application_environment_check", sql`${table.environment} in ('local', 'production')`),
    check("platform_application_client_id_check", sql`char_length(${table.clientId}) between 1 and 255`),
    check(
      "platform_application_namespace_check",
      sql`${table.application} is null or ${table.application} ~ '^[a-z][a-z0-9-]{0,63}$'`,
    ),
    check(
      "platform_application_enabled_binding_check",
      sql`not ${table.enabled} or ${table.application} is not null or ${table.machineEnabled}`,
    ),
    check("platform_application_sort_order_check", sql`${table.sortOrder} >= 0`),
  ],
);
