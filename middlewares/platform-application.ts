import type { MiddlewareHandler } from "hono";

import {
  platformApplicationAuthFailure,
  verifyPlatformApplicationAccess,
} from "@/modules/structure/platform-application-verification";

export function requirePlatformApplicationAccess(
  access: "read" | "write",
): MiddlewareHandler {
  return async (context, next) => {
    try {
      await verifyPlatformApplicationAccess(context.req.raw, access);
    } catch (error) {
      return platformApplicationAuthFailure(error, context.req.raw);
    }
    context.header("Cache-Control", "no-store");
    await next();
  };
}
