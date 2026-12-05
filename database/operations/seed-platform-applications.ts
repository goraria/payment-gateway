import { parseDirectoryOrigin } from "@gorth-com/principle/modules/http/directory-origin";
import { createSsoDirectoryClient } from "@gorth-com/structure/modules/auth/server/sso-directory";
import { HTTPError } from "nitro/h3";

import { rawSeedPlatformApplications } from "@/models/platform-application";
import { authUrl, databaseUrl } from "@/utils/environment";

const environments = ["local", "production"] as const;
const environment = environments.find((value) => value === process.argv[2]);
let closeDatabase: (() => Promise<void>) | undefined;

try {
  if (!environment || !databaseUrl) {
    throw new Error("Usage: bun database/operations/seed-platform-applications.ts <local|production>");
  }
  const { getSsoDirectory } = createSsoDirectoryClient({
    authUrl,
    isProduction: environment === "production",
    HTTPError,
    parseOrigin: (value, allowLoopback) =>
      parseDirectoryOrigin(value, {
        allowLoopback,
        isLoopback: (url) => ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname),
      }),
  });
  const service = (await getSsoDirectory()).services.payment;
  if (!service?.clientBindings || !service.machineClientIds) {
    throw new Error("service_bindings_unavailable");
  }
  const { clientBindings, machineClientIds } = service;
  const machineClients = new Set(machineClientIds);
  const clients = [...new Set([...Object.keys(clientBindings), ...machineClients])].sort();
  const { pool } = await import("@/database");
  closeDatabase = () => pool.end();
  const inserted = await rawSeedPlatformApplications(
    environment,
    clients.map((clientId) => ({
      clientId,
      application: Object.hasOwn(clientBindings, clientId)
        ? clientBindings[clientId]
        : null,
      machineEnabled: machineClients.has(clientId),
    })),
  );
  console.log({ environment, registered: clients.length, inserted });
} catch {
  console.error(environment ? "platform_application_seed_failed" : "Choose local or production");
  process.exitCode = 1;
} finally {
  await closeDatabase?.();
}
