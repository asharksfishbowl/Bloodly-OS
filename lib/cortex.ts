export const CORTEX_PROTOCOL = "bloody.cortex.v1";

export type CortexIntent = "speak" | "run" | "list" | "read";

export type CortexPacket = {
  protocol: string;
  speaker: string;
  intent: CortexIntent;
  payload?: {
    text?: string;
    source?: string;
    path?: string;
  };
};

export function parsePacket(input: unknown): CortexPacket {
  if (!input || typeof input !== "object") {
    throw new Error("A cortex packet must be an object");
  }
  const packet = input as Record<string, unknown>;
  if (packet.protocol !== CORTEX_PROTOCOL) {
    throw new Error(`protocol must be ${CORTEX_PROTOCOL}`);
  }
  if (typeof packet.speaker !== "string" || packet.speaker.trim() === "") {
    throw new Error("speaker is required");
  }
  if (packet.speaker.length > 80) {
    throw new Error("speaker is too long");
  }
  const intent = packet.intent;
  if (intent !== "speak" && intent !== "run" && intent !== "list" && intent !== "read") {
    throw new Error("intent must be speak, run, list, or read");
  }
  const payload = packet.payload;
  if (payload !== undefined && (typeof payload !== "object" || payload === null)) {
    throw new Error("payload must be an object");
  }
  return {
    protocol: CORTEX_PROTOCOL,
    speaker: packet.speaker.trim(),
    intent,
    payload: (payload as CortexPacket["payload"]) ?? {},
  };
}
