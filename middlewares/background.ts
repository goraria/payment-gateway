import { createBackgroundMiddleware } from "@gorth-com/principle/modules/background/middleware";
import { enqueueBackgroundJob } from "@/services/background";

export default createBackgroundMiddleware(enqueueBackgroundJob);
