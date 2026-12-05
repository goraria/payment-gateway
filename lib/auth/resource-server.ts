import { createResourceServerChallenge } from "@better-auth/oauth-provider";
import { oauthProviderResourceClient } from "@better-auth/oauth-provider/resource-client";
import type { ResourceServerSdk } from "@gorth-com/structure/modules/auth/server/resource-server";

const resourceClient = oauthProviderResourceClient().getActions();
export const resourceServerSdk: ResourceServerSdk = {
  createChallenge: createResourceServerChallenge,
  getMetadata: (input, options) => resourceClient.getProtectedResourceMetadata(input, options),
};
