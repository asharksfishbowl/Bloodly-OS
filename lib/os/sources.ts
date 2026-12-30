export type VeinFile = {
  path: string;
  kind: "blood" | "text";
  body: string;
  locked?: boolean;
};

export const SEED_FILES: VeinFile[] = [
  {
    path: "/boot/ignite.blood",
    kind: "blood",
    locked: true,
    body: `~ Bloody OS ignition
drip "BLOODY OS"
drip "marrow online"
drip "veins filling"
drip "PinHead listening"
drip "cortex open for agents"
rite("boot.complete", { os: "Bloody", language: "Blood" })
`,
  },
  {
    path: "/system/shell.blood",
    kind: "blood",
    locked: true,
    body: `~ Vein shell greeting. The terminal itself is a Blood reader.
bleed greet(name) {
  drip "Vein shell ready for " + name
  drip "Type Blood, or ask PinHead."
}

greet("operator")
`,
  },
  {
    path: "/system/pinhead.blood",
    kind: "blood",
    locked: true,
    body: `~ PinHead persona rite. Reasoning is handed to the cortex.
clot heard = hear()
clot answer = consult(heard)
drip answer
`,
  },
  {
    path: "/system/kernel.blood",
    kind: "blood",
    locked: true,
    body: `~ Kernel notes written in Blood.
clot os = {
  name: "Bloody",
  language: "Blood",
  helper: "PinHead",
  audience: "humans and agents"
}

bleed describe() {
  drip os.name + " runs on " + os.language
  drip "Helper: " + os.helper
  drip "Built for " + os.audience
}

describe()
`,
  },
  {
    path: "/veins/welcome.blood",
    kind: "blood",
    body: `~ A first pulse through Bloody OS.
drip "Welcome to Bloody."
pulse 3 {
  drip "pulse"
}
clot life = 4
when life > 2 {
  drip "the vein is open"
} otherwise {
  drip "the vein is quiet"
}
`,
  },
  {
    path: "/veins/language.blood",
    kind: "blood",
    body: `~ Blood, briefly.
drip "clot binds a name"
drip "drip speaks"
drip "bleed defines a rite"
drip "when branches"
drip "pulse and while repeat"
drip "pour returns"
`,
  },
  {
    path: "/veins/heartbeat.blood",
    kind: "blood",
    body: `clot beats = 0
pulse 5 {
  beats = beats + 1
  drip "beat " + text(beats)
}
drip "heart stable"
`,
  },
  {
    path: "/cortex/manifest.blood",
    kind: "blood",
    locked: true,
    body: `~ Machine-facing description of Bloody OS.
clot manifest = {
  protocol: "bloody.cortex.v1",
  os: "Bloody",
  language: "Blood",
  helper: "PinHead",
  intents: ["speak", "run", "list", "read"]
}
drip manifest.protocol
drip manifest.os
`,
  },
  {
    path: "/notes/operator.txt",
    kind: "text",
    body: "Bloody is a desktop for people and for visiting agents. Everything the OS remembers lives in veins. PinHead can read those veins, write Blood, and open windows.",
  },
];

export const APP_IDS = [
  "terminal",
  "marrow",
  "scribe",
  "pinhead",
  "cortex",
  "heartbeat",
  "primer",
] as const;

export type AppId = (typeof APP_IDS)[number];

export const APP_META: Record<
  AppId,
  { title: string; blurb: string }
> = {
  terminal: { title: "Vein Terminal", blurb: "Speak Blood directly" },
  marrow: { title: "Marrow", blurb: "Browse the vein filesystem" },
  scribe: { title: "Scribe", blurb: "Write and run Blood" },
  pinhead: { title: "PinHead", blurb: "The resident helper" },
  cortex: { title: "Cortex", blurb: "A door for visiting agents" },
  heartbeat: { title: "Heartbeat", blurb: "Pulse of the living OS" },
  primer: { title: "Blood Primer", blurb: "How the language moves" },
};
