import { createServiceHttp as createHttp, type ServiceHttpOptions as HttpOptions } from "@gorth-com/principle/modules/http/nitro-service";
import { toResponse, type H3Event } from "nitro/h3";

import { handleServiceError } from "@/middlewares/01.errors";
import { rateLimitStore } from "@/models/rate-limit";

interface ServiceHttpOptions extends Omit<HttpOptions, "rateLimitKey"> {
  insightProxy?: boolean;
  proxyPolicy?: "vercel";
}

function createServiceHttp(
  options: ServiceHttpOptions,
  store: NonNullable<HttpOptions["store"]>,
  onError: Parameters<typeof createHttp<H3Event>>[2]["onError"],
) {
  return createHttp<H3Event>(
    {
      ...options,
      rateLimitKey: (request) =>
        (options.proxyPolicy === "vercel"
          ? request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim()
          : !options.insightProxy &&
            (request.headers.get("cf-connecting-ip") ??
              request.headers
                .get("x-vercel-forwarded-for")
                ?.split(",")[0]
                ?.trim())) ||
        request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
        request.headers.get("x-real-ip") ||
        "unknown",
    },
    store,
    {
      onError,
      toResponse: (value, event) => toResponse(value, event, event.app?.config),
      onSignal: (event, signal) => {
        event.context.httpSignal = signal;
      },
    },
  );
}

export function serviceHttp(options: ServiceHttpOptions) {
  return createServiceHttp(options, rateLimitStore, handleServiceError);
}
