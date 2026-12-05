import { createInsufficientScopeError, isInsufficientScopeError } from "better-auth/oauth2";
import { authFailure, createBearerVerifier } from "@gorth-com/structure/modules/auth/server/bearer";
import { resourceJwtOptions } from "@gorth-com/structure/modules/auth/server/resource-jwt";
import {
  createResourceServerProtocol,
  readBearerResourceRequest,
  type ResourceServerSdk,
  type ServiceHttpErrorConstructor,
} from "@gorth-com/structure/modules/auth/server/resource-server";

import { getPlatformClient, getPlatformServiceOrigin } from "@/lib/auth/platform-application";

export function createPlatformServiceVerification({
  sdk,
  HTTPError,
  isResourceServerOrigin,
  authUrl,
  nodeEnv,
  metadataScopes,
  publicUnavailableErrors = [],
}: {
  sdk: ResourceServerSdk;
  HTTPError: ServiceHttpErrorConstructor;
  isResourceServerOrigin: (url: URL, allowLoopbackHttp: boolean) => boolean;
  authUrl: string | undefined;
  nodeEnv: string | undefined;
  metadataScopes?: string[];
  publicUnavailableErrors?: readonly string[];
}) {
  const allowLoopbackHttp = nodeEnv !== "production";
  const protocol = createResourceServerProtocol(
    sdk,
    authUrl,
    getPlatformServiceOrigin,
    metadataScopes,
  );

  async function serviceTokenConfiguration() {
    if (!authUrl) throw new HTTPError({ status: 503, message: "service_not_configured" });
    const source = URL.parse(authUrl);
    if (!source || !isResourceServerOrigin(source, allowLoopbackHttp)) {
      throw new HTTPError({ status: 503, message: "service_not_configured" });
    }
    return {
      issuer: new URL("/auth", source).href,
      jwksUrl: new URL("/auth/jwks", source).href,
      audience: await getPlatformServiceOrigin(),
    };
  }

  async function verifyServiceRequest(request: Request, access: "read" | "write") {
    readBearerResourceRequest(request);
    const { issuer, jwksUrl, audience } = await serviceTokenConfiguration();
    const verify = createBearerVerifier({
      allowLoopbackHttp,
      claims: { maxLifetimeSeconds: 600 },
      verification: {
        jwksUrl,
        verifyOptions: resourceJwtOptions(issuer, audience, {
          requiredClaims: ["iss", "aud", "sub", "azp", "iat", "exp"],
          maxTokenAge: 600,
          clockTolerance: 0,
        }),
      },
    });
    const claims = await verify(request);
    const clientId = claims.azp;
    if (
      typeof clientId !== "string" || !clientId || clientId.length > 255 ||
      typeof claims.sub !== "string" || !claims.sub || claims.sub.length > 255 ||
      (claims.sid !== undefined &&
        (typeof claims.sid !== "string" || !claims.sid || claims.sid.length > 255))
    ) {
      throw new HTTPError({ status: 401, message: "invalid_access_token" });
    }
    if (claims.sub === clientId) {
      throw new HTTPError({ status: 403, message: "user_identity_required" });
    }
    if (claims.status !== undefined && claims.status !== "active") {
      throw new HTTPError({ status: 403, message: "inactive_user" });
    }
    const binding = await getPlatformClient(clientId);
    const application = binding?.application;
    if (!application) {
      throw new HTTPError({ status: 403, message: "unauthorized_oauth_client" });
    }
    const scopes = typeof claims.scope === "string" ? claims.scope.split(" ") : [];
    const requiredScope = `${application}:${access}`;
    if (!scopes.includes(requiredScope)) {
      throw createInsufficientScopeError([requiredScope]);
    }
    return {
      claims,
      clientId,
      application,
      scopes,
      subject: claims.sub,
      sessionId: typeof claims.sid === "string" ? claims.sid : null,
    };
  }

  function authErrorResponse(error: unknown) {
    if (isInsufficientScopeError(error)) {
      return Response.json({ error: "insufficient_scope", scope: error.body?.scope }, { status: 403 });
    }
    if (error instanceof HTTPError) {
      if (error.status === 401) return Response.json({ error: "invalid_access_token" }, { status: 401 });
      if (error.status === 403) return Response.json({ error: "forbidden" }, { status: 403 });
      if (error.status === 503 && publicUnavailableErrors.includes(error.message)) {
        return Response.json({ error: error.message }, { status: 503 });
      }
    }
    const { code, status, headers } = authFailure(error);
    return Response.json({ error: code }, { status, headers });
  }

  return {
    serviceTokenConfiguration,
    verifyServiceRequest,
    serviceAuthFailure: (error: unknown, request: Request) =>
      protocol.challenge(authErrorResponse(error), error, request),
    serviceResourceMetadata: protocol.metadata,
  };
}
