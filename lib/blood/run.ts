import { BloodError } from "./errors";
import { Interpreter, type Host, type RunResult, stringify } from "./interpreter";
import { lex } from "./lexer";
import { parse } from "./parser";

export type { BloodValue, Host, RunResult } from "./interpreter";
export { stringify } from "./interpreter";
export { BloodError } from "./errors";

const MAX_SOURCE = 24_000;

export function createBloodSession(
  options: {
    host?: Host;
    maxSteps?: number;
    maxOutput?: number;
    maxOutputChars?: number;
    onDrip?: (line: string) => void;
  } = {},
) {
  const interpreter = new Interpreter(
    options.host ?? {},
    {
      maxSteps: options.maxSteps ?? 40_000,
      maxOutput: options.maxOutput ?? 400,
      maxOutputChars: options.maxOutputChars ?? 12_000,
    },
    options.onDrip,
  );
  return {
    async run(source: string): Promise<RunResult> {
      if (source.length > MAX_SOURCE) throw new BloodError("Blood source is too long");
      const tokens = lex(source);
      const program = parse(tokens);
      return interpreter.run(program);
    },
  };
}

export async function runBlood(
  source: string,
  options: { host?: Host; maxSteps?: number; onDrip?: (line: string) => void } = {},
): Promise<RunResult> {
  if (source.length > MAX_SOURCE) {
    throw new BloodError("Blood source is too long");
  }
  try {
    const tokens = lex(source);
    const program = parse(tokens);
    const interpreter = new Interpreter(
      options.host ?? {},
      {
        maxSteps: options.maxSteps ?? 40_000,
        maxOutput: 400,
        maxOutputChars: 12_000,
      },
      options.onDrip,
    );
    return await interpreter.run(program);
  } catch (error) {
    if (error instanceof BloodError) throw error;
    const message = error instanceof Error ? error.message : "Blood failed";
    throw new BloodError(message);
  }
}

export function formatBloodError(error: unknown): string {
  if (error instanceof BloodError) return error.format();
  if (error instanceof Error) return error.message;
  return "Blood failed";
}

export function previewValue(result: RunResult): string | null {
  if (result.output.length > 0) return null;
  if (result.value === null) return null;
  return stringify(result.value);
}
