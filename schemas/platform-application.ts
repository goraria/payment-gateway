import { z } from "@gorth-com/structure/cores/zod";

const applicationIdList = z.array(z.uuid()).max(500);

export const platformApplicationOrderSchema = z.strictObject({
  before: applicationIdList,
  after: applicationIdList,
}).refine(({ before, after }) => {
  const ids = new Set(before);
  return ids.size === before.length &&
    before.length === after.length &&
    new Set(after).size === after.length &&
    after.every((id) => ids.has(id));
});

export const platformApplicationAccessSchema = z.strictObject({
  id: z.uuid(),
  enabled: z.boolean().optional(),
  machineEnabled: z.boolean().optional(),
}).refine(({ enabled, machineEnabled }) =>
  enabled !== undefined || machineEnabled !== undefined
);

export const platformApplicationUpdateSchema = z.union([
  platformApplicationOrderSchema,
  platformApplicationAccessSchema,
]);

export type PlatformApplicationOrder = z.output<typeof platformApplicationOrderSchema>;
export type PlatformApplicationAccess = z.output<typeof platformApplicationAccessSchema>;

const registration = z.strictObject({
  clientId: z.string().trim().min(1).max(255),
  application: z.string().regex(/^[a-z][a-z0-9-]{0,63}$/).nullable(),
  machineEnabled: z.boolean(),
});

export const platformApplicationSyncSchema = z.strictObject({
  bindings: z.array(registration).max(500).refine((rows) =>
    new Set(rows.map((row) => row.clientId)).size === rows.length
  ),
});

export type PlatformApplicationSync = z.output<typeof platformApplicationSyncSchema>;
