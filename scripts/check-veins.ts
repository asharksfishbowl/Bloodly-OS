import { readFileSync } from "node:fs";
import { runBlood } from "../lib/blood/run";

async function main() {
  const files = [
    "blood/system/shell.blood",
    "blood/system/kernel.blood",
    "blood/veins/welcome.blood",
    "blood/veins/language.blood",
    "blood/veins/heartbeat.blood",
    "blood/cortex/manifest.blood",
  ];
  for (const file of files) {
    const result = await runBlood(readFileSync(file, "utf8"));
    console.log(file, result.output.join(" | "));
  }
  const ignite = await runBlood(readFileSync("blood/boot/ignite.blood", "utf8"), {
    host: { rite: () => null },
  });
  console.log("ignite", ignite.output.join(" | "));
  const pin = await runBlood(readFileSync("blood/system/pinhead.blood", "utf8"), {
    host: { hear: () => "hello", consult: () => "ok" },
  });
  console.log("pin", pin.output.join(" | "));
}

void main();
