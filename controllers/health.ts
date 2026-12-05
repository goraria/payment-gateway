import type { Event } from "@/modules/utils/interface";

const service = "payment-gateway";

export function actHealth(context: Event) {
  return context.json({
    status: "ok",
    service,
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
}

export function actStatus(context: Event) {
  return context.json({ status: "ok", service });
}
