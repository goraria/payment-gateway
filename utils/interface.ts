import type { User } from "@/database/schema";

export interface AuthContext {
  application: string;
  clientId: string;
  scopes: string[];
  sessionId: string | null;
  user: User;
  /** Server-side delegated credential, when present. */
  accessToken?: string | null;
}
