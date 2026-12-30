import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { createBloodSession, formatBloodError, type BloodValue, type Host } from "../lib/blood/run";
import { consultPinHead } from "../lib/pinhead";
import type { MarrowState } from "../lib/os/filesystem";
import type { VeinFile } from "../lib/os/sources";

const BLOOD_ROOT = process.env.BLOODY_ROOT ?? "/blood";

function loadOsMarrow(): MarrowState {
  const files: Record<string, VeinFile> = {};
  const walk = (dir: string, prefix: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const next = `${dir}/${entry.name}`;
      const path = `${prefix}/${entry.name}`;
      if (entry.isDirectory()) walk(next, path);
      else if (entry.name.endsWith(".blood") || entry.name.endsWith(".txt")) {
        files[path] = {
          path,
          kind: entry.name.endsWith(".txt") ? "text" : "blood",
          body: readFileSync(next, "utf8"),
        };
      }
    }
  };
  try {
    walk(BLOOD_ROOT, "");
  } catch {
    return { files: {} };
  }
  return { files };
}

function text(value: BloodValue | undefined): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return "";
}

function ask(prompt: string): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(prompt, (answer) => {
      rl.close();
      resolve(answer);
    });
  });
}

const host: Host = {};

const session = createBloodSession({
  host,
  maxSteps: 2_000_000,
  maxOutput: 4_000,
  maxOutputChars: 200_000,
  onDrip: (line) => process.stdout.write(`${line}\n`),
});

host.live = () => process.env.BLOODY_LIVE === "1";
host.ask = async (args) => ask(text(args[0]) || "blood> ");
host.disks = () => {
  const listed = spawnSync("lsblk", ["-dpno", "NAME,SIZE,TYPE,MODEL"], { encoding: "utf8" });
  return (listed.stdout || "no disks found").trim();
};
host.desktop = () => {
  const started = spawnSync("/usr/local/lib/bloody/start-desktop.sh", [], { stdio: "inherit" });
  return started.status === 0;
};
host.session = async () => {
  await session.run(readFileSync(`${BLOOD_ROOT}/os/session.blood`, "utf8"));
  return null;
};
host.shell = async () => {
  await session.run(readFileSync(`${BLOOD_ROOT}/os/shell.blood`, "utf8"));
  return null;
};
host.install_rite = async () => {
  await session.run(readFileSync(`${BLOOD_ROOT}/os/install.blood`, "utf8"));
  return null;
};
host.eval_blood = async (args) => {
  try {
    await session.run(text(args[0]));
  } catch (error) {
    process.stdout.write(`${formatBloodError(error)}\n`);
  }
  return null;
};
host.install = (args) => {
  const target = text(args[0]);
  const result = spawnSync("sudo", ["/usr/local/lib/bloody/install-to-disk.sh", target], {
    stdio: "inherit",
  });
  if (result.status !== 0) throw new Error("install failed");
  return "installed";
};
host.pinhead_rite = async () => {
  await session.run(readFileSync(`${BLOOD_ROOT}/os/pinhead.blood`, "utf8"));
  return null;
};
host.consult = async (args) => {
  const reply = await consultPinHead(text(args[0]), loadOsMarrow(), () => ({}));
  return reply.text;
};
host.halt = () => {
  spawnSync("sudo", ["systemctl", "poweroff"], { stdio: "inherit" });
  return null;
};

async function main() {
  const file = process.argv[2];
  if (!file) {
    process.stderr.write("usage: blood <file.blood>\n");
    process.exit(2);
  }
  await session.run(readFileSync(file, "utf8"));
}

main().catch((error) => {
  process.stderr.write(`${formatBloodError(error)}\n`);
  process.exit(1);
});
