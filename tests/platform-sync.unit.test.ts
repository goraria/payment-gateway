import { beforeEach, expect, it, vi } from "vitest";
import { platformApplicationRoute } from "@/routes/platform-application";
import { rawSyncPlatformApplicationsManagement } from "@/models/platform-application";

const state = vi.hoisted(() => ({
  rows: [] as Record<string, unknown>[],
  insert: vi.fn(),
  update: vi.fn(),
  auth: vi.fn(),
}));
vi.mock("@/utils/environment", () => ({ isProduction: true }));
vi.mock("@/middlewares/platform-application", () => ({
  requirePlatformApplicationAccess: (access: string) => async (_: unknown, next: () => Promise<void>) => {
    state.auth(access);
    await next();
  },
}));
vi.mock("@/database", () => {
  const transaction = {
    select: () => ({ from: () => ({ where: () => ({
      for: () => state.rows,
      orderBy: () => [],
    }) }) }),
    insert: () => ({ values: state.insert }),
    update: () => ({ set: (flags: object) => ({ where: () => state.update(flags) }) }),
  };
  return { database: { transaction: (run: (tx: unknown) => Promise<unknown>) => run(transaction) } };
});

const grant = { clientId: "app", application: "video", machineEnabled: true };
beforeEach(() => {
  vi.clearAllMocks();
  state.rows = [{ ...grant, enabled: true, sortOrder: 4, id: "existing" }];
});

it("only adds missing clients disabled, respecting deletions and order", async () => {
  state.rows.push({ ...grant, clientId: "deleted", deletedAt: new Date() });
  await rawSyncPlatformApplicationsManagement({ bindings: [
    grant, { ...grant, clientId: "deleted" }, { ...grant, clientId: "new" },
  ] });
  expect(state.update).not.toHaveBeenCalled();
  expect(state.insert).toHaveBeenCalledWith([{
    environment: "production", clientId: "new", application: "video",
    sortOrder: 5, enabled: false, machineEnabled: false,
  }]);
});

it("narrows machine access and revokes a removed binding without reactivating a disabled row", async () => {
  await rawSyncPlatformApplicationsManagement({ bindings: [{ ...grant, machineEnabled: false }] });
  expect(state.update).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: true, machineEnabled: false }));
  await rawSyncPlatformApplicationsManagement({ bindings: [{ ...grant, application: null, machineEnabled: false }] });
  expect(state.update).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: false, machineEnabled: false }));
  state.rows = [{ ...grant, enabled: false, machineEnabled: false }];
  await rawSyncPlatformApplicationsManagement({ bindings: [grant] });
  expect(state.update).toHaveBeenCalledTimes(2);
});

it("requires the write guard and rejects duplicate or client-controlled flags", async () => {
  const post = (bindings: unknown[]) => platformApplicationRoute.request("/", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ bindings }),
  });
  expect((await post([grant, grant])).status).toBe(400);
  expect((await post([{ ...grant, enabled: true }])).status).toBe(400);
  expect((await post([grant])).status).toBe(200);
  expect(state.auth).toHaveBeenCalledWith("write");
});
