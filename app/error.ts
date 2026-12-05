import { createServiceRouteFallback } from "@gorth-com/principle/modules/http/service-errors";

const fallback = createServiceRouteFallback("Not Found");
export const routeNotFound = fallback.routeNotFound;
export default fallback.handler;
