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
