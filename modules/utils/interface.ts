import type { Event as HonoEvent, Binding as HonoBinding } from "@gorth-com/principle/utils/interface";
import type { AuthContext } from "@/utils/interface";

export type Event = HonoEvent<Binding["Variables"]>;

export type ServiceAccess = "read" | "write";

export type Binding = HonoBinding<Partial<Session>>;

export interface Session {
  auth: AuthContext;
}
