import { HTTPError } from "nitro/h3";
import { createServiceErrorHandler as createErrorHandler } from "@gorth-com/principle/modules/http/service-errors";

export function createServiceErrorHandler(
  label: string,
  project?: (error: unknown) => Response | undefined,
  fallback?: object,
  logBeforeProject?: boolean,
) {
  return createErrorHandler(label, project, fallback, logBeforeProject, (error) => {
    if (error instanceof HTTPError) {
      return new Response(error.message, { status: error.status, headers: error.headers });
    }
  });
}
