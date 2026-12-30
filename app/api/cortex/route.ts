import { formatBloodError, runBlood } from "@/lib/blood/run";
import { CORTEX_PROTOCOL, parsePacket } from "@/lib/cortex";
import { SEED_FILES } from "@/lib/os/sources";

const hits = new Map<string, { count: number; reset: number }>();

function clientKey(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
}

function limited(request: Request) {
  const key = clientKey(request);
  const now = Date.now();
  const current = hits.get(key);
  if (!current || current.reset < now) {
    hits.set(key, { count: 1, reset: now + 60_000 });
    return false;
  }
  current.count += 1;
  return current.count > 40;
}

function refuseCrossSite(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return Response.json({ error: "cross-site request refused" }, { status: 403 });
  }
  return null;
}

export async function GET() {
  const manifest = SEED_FILES.find((file) => file.path === "/cortex/manifest.blood");
  let spoken: string[] = [];
  if (manifest) {
    const result = await runBlood(manifest.body);
    spoken = result.output;
  }
  return Response.json({
    protocol: CORTEX_PROTOCOL,
    os: "Bloody",
    language: "Blood",
    helper: "PinHead",
    intents: ["speak", "run", "list", "read"],
    spoken,
    note: "POST a bloody.cortex.v1 packet. Marrow files live in the visitor session; this door can run Blood and describe the sealed veins.",
    veins: SEED_FILES.map((file) => file.path),
  });
}

export async function POST(request: Request) {
  const refused = refuseCrossSite(request);
  if (refused) return refused;
  if (limited(request)) {
    return Response.json({ error: "cortex is pulsing too quickly" }, { status: 429 });
  }

  const raw = await request.text();
  if (raw.length > 32_000) {
    return Response.json({ error: "packet is too large" }, { status: 413 });
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return Response.json({ error: "packet must be JSON" }, { status: 400 });
  }

  let packet;
  try {
    packet = parsePacket(parsed);
  } catch (error) {
    const message = error instanceof Error ? error.message : "invalid packet";
    return Response.json({ protocol: CORTEX_PROTOCOL, ok: false, error: message }, { status: 400 });
  }

  if (packet.intent === "list") {
    return Response.json({
      protocol: CORTEX_PROTOCOL,
      ok: true,
      speaker: "Bloody",
      intent: "list",
      veins: SEED_FILES.map((file) => ({ path: file.path, kind: file.kind, locked: Boolean(file.locked) })),
    });
  }

  if (packet.intent === "read") {
    const path = packet.payload?.path ?? "";
    const file = SEED_FILES.find((item) => item.path === path);
    if (!file) {
      return Response.json(
        { protocol: CORTEX_PROTOCOL, ok: false, error: "sealed cortex only serves the shipped veins" },
        { status: 404 },
      );
    }
    return Response.json({
      protocol: CORTEX_PROTOCOL,
      ok: true,
      speaker: "Bloody",
      intent: "read",
      path: file.path,
      body: file.body,
    });
  }

  if (packet.intent === "speak") {
    const text = (packet.payload?.text ?? "").slice(0, 2000);
    return Response.json({
      protocol: CORTEX_PROTOCOL,
      ok: true,
      speaker: "PinHead",
      intent: "speak",
      reply: text
        ? `PinHead heard ${packet.speaker}: ${text}`
        : "PinHead is listening. Send text, or run Blood.",
    });
  }

  const source = packet.payload?.source ?? "";
  if (!source.trim()) {
    return Response.json(
      { protocol: CORTEX_PROTOCOL, ok: false, error: "run needs payload.source" },
      { status: 400 },
    );
  }

  try {
    const result = await runBlood(source, { maxSteps: 20_000 });
    return Response.json({
      protocol: CORTEX_PROTOCOL,
      ok: true,
      speaker: "Bloody",
      intent: "run",
      output: result.output,
      steps: result.steps,
    });
  } catch (error) {
    return Response.json({
      protocol: CORTEX_PROTOCOL,
      ok: false,
      intent: "run",
      error: formatBloodError(error),
    });
  }
}
