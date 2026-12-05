import { parseDirectoryOrigin } from "@gorth-com/principle/modules/http/directory-origin";
import { HTTPError } from "nitro/h3";

import { rawFindEnabledPlatformApplicationByClientId } from "@/models/platform-application";
import { isProduction, port, serviceUrl } from "@/utils/environment";

export async function getPlatformServiceOrigin() {
  try {
    const configured = serviceUrl || (!isProduction && port && `http://localhost:${port}`);
    if (!configured) throw new Error();
    return parseDirectoryOrigin(configured, {
      allowLoopback: !isProduction,
      isLoopback: (url) => ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname),
    });
  } catch {
    throw new HTTPError({ status: 503, message: "service_not_configured" });
  }
}
export async function getPlatformClient(clientId: string) {
  try {
    const binding = await rawFindEnabledPlatformApplicationByClientId(
      isProduction ? "production" : "local",
      clientId,
    );
    return binding && { ...binding, userEnabled: binding.application !== null };
  } catch {
    throw new HTTPError({ status: 503, message: "platform_application_unavailable" });
  }
}

