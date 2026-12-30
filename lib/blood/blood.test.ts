import assert from "node:assert/strict";
import test from "node:test";
import { runBlood } from "./run";

test("drips arithmetic and text", async () => {
  const result = await runBlood(`
    clot n = 2 + 3 * 4
    drip n
    drip "vein " + text(n)
  `);
  assert.deepEqual(result.output, ["14", "vein 14"]);
});

test("bleeds pour a value", async () => {
  const result = await runBlood(`
    bleed add(a, b) {
      pour a + b
    }
    drip add(2, 5)
  `);
  assert.deepEqual(result.output, ["7"]);
});

test("when and pulse", async () => {
  const result = await runBlood(`
    clot life = 3
    when life > 2 {
      drip "open"
    } otherwise {
      drip "quiet"
    }
    pulse 2 {
      drip "beat"
    }
  `);
  assert.deepEqual(result.output, ["open", "beat", "beat"]);
});

test("while mutates a clot", async () => {
  const result = await runBlood(`
    clot n = 1
    while n <= 3 {
      drip n
      n = n + 1
    }
  `);
  assert.deepEqual(result.output, ["1", "2", "3"]);
});

test("records and lists", async () => {
  const result = await runBlood(`
    clot os = { name: "Bloody", helper: "PinHead" }
    clot beats = [1, 2]
    push(beats, 3)
    drip os.name
    drip os.helper
    drip join(beats, "-")
  `);
  assert.deepEqual(result.output, ["Bloody", "PinHead", "1-2-3"]);
});

test("host rites", async () => {
  const seen: string[] = [];
  const result = await runBlood(`rite("boot", { ok: true })`, {
    host: {
      rite: (args) => {
        seen.push(String(args[0]));
        return null;
      },
    },
  });
  assert.deepEqual(seen, ["boot"]);
  assert.equal(result.value, null);
});

test("reports a Blood error", async () => {
  await assert.rejects(() => runBlood(`drip missing`), /Unknown name 'missing'/);
});
