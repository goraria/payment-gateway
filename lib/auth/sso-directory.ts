import { HTTPError } from "nitro/h3";
import { parseDirectoryOrigin } from "@gorth-com/principle/modules/http/directory-origin";
import { createSsoDirectoryClient } from "@gorth-com/structure/modules/auth/server/sso-directory";
import { authUrl, isProduction } from "@/utils/environment";

export const {
  getSsoDirectory,
  getServiceOrigin,
  getApplicationOrigin,
} = createSsoDirectoryClient({
  authUrl,
  isProduction,
  HTTPError,
  parseOrigin: (value, allowLoopback) =>
    parseDirectoryOrigin(value, {
      isLoopback: (url) => ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname),
      allowLoopback,
    }),
});
