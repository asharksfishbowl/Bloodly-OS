import { formatBloodError, runBlood, type Host } from "./blood/run";
import { listPaths, readFile, type MarrowState } from "./os/filesystem";
import { APP_IDS, APP_META, type AppId } from "./os/sources";

export type PinAction =
  | { type: "open"; app: AppId }
  | { type: "run"; source: string; label: string }
  | { type: "write"; path: string; body: string }
  | { type: "splatter" };

export type PinReply = {
  text: string;
  actions: PinAction[];
};

const PROGRAMS: Record<string, { path: string; body: string }> = {
  welcome: {
    path: "/veins/welcome.blood",
    body: `drip "Welcome to Bloody."
pulse 3 {
  drip "pulse"
}
`,
  },
  count: {
    path: "/veins/count.blood",
    body: `clot n = 1
while n <= 5 {
  drip n
  n = n + 1
}
`,
  },
  greet: {
    path: "/veins/greet.blood",
    body: `bleed greet(name) {
  drip "hello, " + name
  pour name
}

greet("PinHead")
`,
  },
};

export async function consultPinHead(
  heard: string,
  marrow: MarrowState,
  hostFactory: () => Host,
): Promise<PinReply> {
  const text = heard.trim();
  const lower = text.toLowerCase();

  if (!text) {
    return { text: "I am listening. Ask me to open a window, write Blood, or explain a vein.", actions: [] };
  }

  if (/^(hi|hello|hey|pinhead)\b/.test(lower)) {
    return {
      text: "I am PinHead, the helper inside Bloody. I can open windows, read the marrow, write Blood, and run a vein for you.",
      actions: [],
    };
  }

  if (/\b(help|what can you do|who are you)\b/.test(lower)) {
    return {
      text: [
        "Ask in plain speech. I understand requests such as:",
        "open the terminal",
        "run /veins/welcome.blood",
        "write a program that counts to five",
        "what is Blood",
        "list the veins",
        "show the cortex protocol",
      ].join("\n"),
      actions: [],
    };
  }

  if (/\b(what is blood|blood language|how does blood)\b/.test(lower)) {
    return {
      text: "Blood is the language of this OS. clot names a value, drip speaks, bleed defines a rite, when chooses, pulse and while repeat, and pour returns. The primer window has the full motion.",
      actions: [{ type: "open", app: "primer" }],
    };
  }

  if (/\b(cortex|protocol|agent|agents)\b/.test(lower)) {
    return {
      text: "Visiting agents speak bloody.cortex.v1. They can speak, run Blood, list veins, or read a path. The Cortex window accepts a packet and answers in the same shape. I stay here for the human side of that conversation.",
      actions: [{ type: "open", app: "cortex" }],
    };
  }

  const openMatch = lower.match(/\bopen\b(?: the)?\s+([a-z ]+)/);
  if (openMatch) {
    const app = matchApp(openMatch[1] ?? "");
    if (app) {
      return {
        text: `Opening ${APP_META[app].title}.`,
        actions: [{ type: "open", app }],
      };
    }
  }

  if (/\b(list|show).*(vein|file|marrow)\b/.test(lower) || lower === "list") {
    const paths = listPaths(marrow);
    return {
      text: paths.length ? paths.join("\n") : "The marrow is empty.",
      actions: [{ type: "open", app: "marrow" }],
    };
  }

  const readMatch = text.match(/\b(?:read|show|open)\s+(\/[\w./-]+)/i);
  if (readMatch) {
    const path = readMatch[1] ?? "";
    const file = readFile(marrow, path);
    if (!file) return { text: `I cannot find ${path}.`, actions: [] };
    return { text: file.body, actions: [{ type: "open", app: "scribe" }] };
  }

  const runMatch = text.match(/\brun\s+(\/[\w./-]+)/i);
  if (runMatch) {
    const path = runMatch[1] ?? "";
    const file = readFile(marrow, path);
    if (!file) return { text: `I cannot find ${path}.`, actions: [] };
    if (file.kind !== "blood") return { text: `${path} is not Blood.`, actions: [] };
    try {
      const result = await runBlood(file.body, { host: hostFactory() });
      const spoken = result.output.length ? result.output.join("\n") : "The vein ran and stayed quiet.";
      return { text: spoken, actions: [] };
    } catch (error) {
      return { text: formatBloodError(error), actions: [] };
    }
  }

  if (/\b(write|make|create).*(program|blood|vein|count|greet|welcome)\b/.test(lower) || /\bcount to\b/.test(lower)) {
    const key = /\bgreet|hello\b/.test(lower) ? "greet" : /\bwelcome\b/.test(lower) ? "welcome" : "count";
    const program = PROGRAMS[key]!;
    return {
      text: `I wrote ${program.path}. I can run it now.\n\n${program.body}`,
      actions: [
        { type: "write", path: program.path, body: program.body },
        { type: "open", app: "scribe" },
      ],
    };
  }

  if (/\b(splatter|splash|blood effect)\b/.test(lower)) {
    return { text: "Letting the surface answer.", actions: [{ type: "splatter" }] };
  }

  if (looksLikeBlood(text)) {
    try {
      const result = await runBlood(text, { host: hostFactory() });
      const spoken = result.output.length ? result.output.join("\n") : "That Blood ran cleanly.";
      return { text: spoken, actions: [] };
    } catch (error) {
      return { text: `That Blood did not clot: ${formatBloodError(error)}`, actions: [] };
    }
  }

  return {
    text: "I can open a window, list the marrow, read or run a vein, write a short Blood program, or explain the cortex. Tell me which of those you want.",
    actions: [],
  };
}

function matchApp(phrase: string): AppId | null {
  const cleaned = phrase.trim().toLowerCase();
  for (const id of APP_IDS) {
    if (cleaned.includes(id) || cleaned.includes(APP_META[id].title.toLowerCase())) return id;
  }
  if (cleaned.includes("file")) return "marrow";
  if (cleaned.includes("editor") || cleaned.includes("write")) return "scribe";
  if (cleaned.includes("help") || cleaned.includes("language")) return "primer";
  if (cleaned.includes("terminal") || cleaned.includes("shell")) return "terminal";
  return null;
}

function looksLikeBlood(text: string): boolean {
  return /\b(clot|drip|bleed|when|pulse|while|pour)\b/.test(text);
}
