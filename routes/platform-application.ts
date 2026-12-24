import { Hono } from "hono";
import { actListPlatformApplications, actSyncPlatformApplications, actUpdatePlatformApplication } from "@/controllers/platform-application";
import { requirePlatformApplicationAccess } from "@/middlewares/platform-application";

export const platformApplicationRoute = new Hono();

platformApplicationRoute.get("/", requirePlatformApplicationAccess("read"), actListPlatformApplications);
platformApplicationRoute.patch("/", requirePlatformApplicationAccess("write"), actUpdatePlatformApplication);
platformApplicationRoute.post("/", requirePlatformApplicationAccess("write"), actSyncPlatformApplications);
