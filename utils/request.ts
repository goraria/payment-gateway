import type { HonoRequest } from "hono";
import { HTTPError } from "nitro/h3";
import { readRequestBody as readBody } from "@gorth-com/principle/modules/http/request";

export function readRequestBody(request: HonoRequest) {
  return readBody(request, (message) =>
    new HTTPError({ status: 400, statusText: "Bad Request", message }),
  );
}
