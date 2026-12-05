import { isResourceServerOrigin } from "@gorth-com/principle/modules/http/resource-origin";
import { authFailure, createBearerVerifier } from "@gorth-com/structure/modules/auth/server/bearer";
import { resourceJwtOptions } from "@gorth-com/structure/modules/auth/server/resource-jwt";
import {
  createResourceServerProtocol,
  readBearerResourceRequest,
} from "@gorth-com/structure/modules/auth/server/resource-server";
import { APIError } from "better-auth/api";

import { getPlatformServiceOrigin } from "@/lib/auth/platform-application";
import { resourceServerSdk } from "@/lib/auth/resource-server";
import { authUrl, isProduction } from "@/utils/environment";

const protocol = createResourceServerProtocol(
  resourceServerSdk,
  authUrl,
  getPlatformServiceOrigin,
);

export async function verifyPlatformApplicationAccess(
  request: Request,
  access: "read" | "write",
) {
  readBearerResourceRequest(request);
  if (["cookie", "origin", "sec-fetch-site"].some((header) => request.headers.has(header))) {
    throw new APIError("FORBIDDEN");
  }

  const authority = authUrl && URL.parse(authUrl);
  if (!authority || !isResourceServerOrigin(authority, !isProduction)) {
    throw new APIError("SERVICE_UNAVAILABLE");
  }

  const issuer = new URL("/auth", authority).href;
  const audience = await getPlatformServiceOrigin();
  const verify = createBearerVerifier({
    allowLoopbackHttp: !isProduction,
    claims: { maxLifetimeSeconds: 600 },
    verification: {
      jwksUrl: new URL("/auth/jwks", authority).href,
      requiredScopes: [`service:sso:${access}`],
      verifyOptions: resourceJwtOptions(issuer, audience, {
        requiredClaims: ["iss", "aud", "sub", "azp", "iat", "exp"],
        maxTokenAge: 600,
        clockTolerance: 0,
      }),
    },
  });
  const claims = await verify(request);
  if (
    typeof claims.azp !== "string" ||
    !claims.azp ||
    claims.sub !== claims.azp ||
    claims["urn:gorth:platform-application:management"] !== true ||
    claims.sid !== undefined ||
    (claims.status !== undefined && claims.status !== "active")
  ) {
    throw new APIError("FORBIDDEN");
  }
}

export function platformApplicationAuthFailure(error: unknown, request: Request) {
  const { status, code, headers } = authFailure(error);
  return protocol.challenge(
    Response.json({ error: code }, {
      status,
      headers: { ...headers, "Cache-Control": "no-store" },
    }),
    error,
    request,
  );
}
