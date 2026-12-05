import { QueueClient } from "@vercel/queue";
import { definePlugin } from "nitro";
import { createBackgroundQueue as createQueue } from "@gorth-com/principle/modules/background/queue";

export function createBackgroundQueue(
  topic: string,
  tasks: Parameters<typeof createQueue>[1],
) {
  const client = new QueueClient({ telemetry: { isEnabled: false } });
  const queue = createQueue(topic, tasks, (name, payload) => client.send(name, payload));
  const plugin = definePlugin((nitro) => {
    nitro.hooks.hook("vercel:queue", ({ message, metadata }) =>
      queue.handleQueueDelivery(message, metadata),
    );
  });
  return { enqueueBackgroundJob: queue.enqueueBackgroundJob, processBackgroundJob: queue.processBackgroundJob, plugin };
}
