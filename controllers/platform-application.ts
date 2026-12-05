import type { Context } from "hono";
import {
  rawListPlatformApplicationsManagement,
  rawReorderPlatformApplicationsManagement,
  rawUpdatePlatformApplicationManagement,
} from "@/models/platform-application";
import { platformApplicationUpdateSchema } from "@/schemas/platform-application";

export async function actListPlatformApplications(context: Context) {
  context.header("Cache-Control", "no-store");
  return context.json({ items: await rawListPlatformApplicationsManagement() });
}

export async function actUpdatePlatformApplication(context: Context) {
  context.header("Cache-Control", "no-store");
  const input = platformApplicationUpdateSchema.safeParse(
    await context.req.json().catch(() => undefined),
  );
  if (!input.success) return context.json({ error: "invalid_platform_application" }, 400);

  if ("before" in input.data) {
    const items = await rawReorderPlatformApplicationsManagement(input.data);
    return items
      ? context.json({ items })
      : context.json({ error: "platform_application_order_changed" }, 409);
  }

  const change = await rawUpdatePlatformApplicationManagement(input.data);
  switch (change.result) {
    case "missing":
      return context.json({ error: "platform_application_not_found" }, 404);
    case "machine_required":
      return context.json({ error: "platform_application_machine_required" }, 409);
    case "updated":
      return context.json({ items: change.items });
  }
}
