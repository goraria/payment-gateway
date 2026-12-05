import { createScheduledQueueTask } from "@gorth-com/principle/modules/background/schedule";
import { cronSecret, vercelDeployment } from "@/utils/environment";
import { enqueueBackgroundJob } from "@/services/background";

export default createScheduledQueueTask(
  "Enqueue scheduled maintenance",
  !vercelDeployment || Boolean(cronSecret),
  () => enqueueBackgroundJob("maintenance"),
);
