import type { Expr, Program, Stmt } from "./ast";
import { BloodError } from "./errors";

export type BloodValue =
  | null
  | boolean
  | number
  | string
  | BloodValue[]
  | { [key: string]: BloodValue }
  | BloodFunction
  | HostFunction;

export type HostFunction = {
  kind: "host";
  name: string;
  call: (args: BloodValue[]) => BloodValue | Promise<BloodValue>;
};

export type BloodFunction = {
  kind: "bleed";
  name: string;
  params: string[];
  body: Stmt[];
  closure: Env;
};

export type Host = Record<string, (args: BloodValue[]) => BloodValue | Promise<BloodValue>>;

export type RunResult = {
  output: string[];
  value: BloodValue;
  steps: number;
};

class Env {
  private readonly values = new Map<string, BloodValue>();

  constructor(private readonly parent: Env | null = null) {}

  define(name: string, value: BloodValue) {
    this.values.set(name, value);
  }

  assign(name: string, value: BloodValue, line: number, column: number) {
    if (this.values.has(name)) {
      this.values.set(name, value);
      return;
    }
    if (this.parent) {
      this.parent.assign(name, value, line, column);
      return;
    }
    throw new BloodError(`Unknown name '${name}'`, line, column);
  }

  get(name: string, line: number, column: number): BloodValue {
    if (this.values.has(name)) return this.values.get(name) as BloodValue;
    if (this.parent) return this.parent.get(name, line, column);
    throw new BloodError(`Unknown name '${name}'`, line, column);
  }
}

class ReturnSignal {
  constructor(readonly value: BloodValue) {}
}

export class Interpreter {
  private steps = 0;
  private readonly output: string[] = [];
  private env: Env | null = null;

  constructor(
    private readonly host: Host = {},
    private readonly limits = { maxSteps: 40_000, maxOutput: 400, maxOutputChars: 12_000 },
    private readonly onDrip?: (line: string) => void,
  ) {}

  async run(program: Program): Promise<RunResult> {
    if (!this.env) {
      this.env = new Env();
      this.installBuiltins(this.env);
    }
    this.output.length = 0;
    let last: BloodValue = null;
    try {
      for (const stmt of program.body) {
        last = await this.exec(stmt, this.env);
      }
    } catch (error) {
      if (error instanceof ReturnSignal) {
        last = error.value;
      } else {
        throw error;
      }
    }
    return { output: [...this.output], value: last, steps: this.steps };
  }

  private tick(line: number, column: number) {
    this.steps += 1;
    if (this.steps > this.limits.maxSteps) {
      throw new BloodError("Blood ran too long and was clotted", line, column);
    }
  }

  private installBuiltins(env: Env) {
    const builtin = (name: string, call: HostFunction["call"]) => {
      env.define(name, { kind: "host", name, call });
    };

    builtin("len", (args) => {
      const value = args[0];
      if (typeof value === "string" || Array.isArray(value)) return value.length;
      if (value && typeof value === "object" && !("kind" in value)) return Object.keys(value).length;
      throw new BloodError("len needs text, a list, or a record");
    });
    builtin("text", (args) => stringify(args[0] ?? null));
    builtin("num", (args) => {
      const value = args[0];
      if (typeof value === "number") return value;
      if (typeof value === "string" && value.trim() !== "" && !Number.isNaN(Number(value))) {
        return Number(value);
      }
      throw new BloodError("num needs a number or numeric text");
    });
    builtin("list", (args) => args);
    builtin("push", (args) => {
      const target = args[0];
      if (!Array.isArray(target)) throw new BloodError("push needs a list");
      target.push(args[1] ?? null);
      return target;
    });
    builtin("join", (args) => {
      const target = args[0];
      const sep = typeof args[1] === "string" ? args[1] : "";
      if (!Array.isArray(target)) throw new BloodError("join needs a list");
      return target.map((item) => stringify(item)).join(sep);
    });
    builtin("split", (args) => {
      const target = args[0];
      const sep = typeof args[1] === "string" ? args[1] : " ";
      if (typeof target !== "string") throw new BloodError("split needs text");
      return target.split(sep);
    });
    builtin("lower", (args) => {
      if (typeof args[0] !== "string") throw new BloodError("lower needs text");
      return args[0].toLowerCase();
    });
    builtin("contains", (args) => {
      const hay = args[0];
      const needle = args[1];
      if (typeof hay === "string" && typeof needle === "string") return hay.includes(needle);
      if (Array.isArray(hay)) return hay.some((item) => equal(item, needle ?? null));
      throw new BloodError("contains needs text or a list");
    });

    for (const [name, call] of Object.entries(this.host)) {
      builtin(name, call);
    }
  }

  private async exec(stmt: Stmt, env: Env): Promise<BloodValue> {
    this.tick(stmt.line, stmt.column);
    switch (stmt.kind) {
      case "clot": {
        const value = await this.eval(stmt.value, env);
        env.define(stmt.name, value);
        return value;
      }
      case "assign": {
        const value = await this.eval(stmt.value, env);
        env.assign(stmt.name, value, stmt.line, stmt.column);
        return value;
      }
      case "drip": {
        const value = await this.eval(stmt.value, env);
        this.emit(stringify(value), stmt.line, stmt.column);
        return value;
      }
      case "bleed": {
        const fn: BloodFunction = {
          kind: "bleed",
          name: stmt.name,
          params: stmt.params,
          body: stmt.body,
          closure: env,
        };
        env.define(stmt.name, fn);
        return fn;
      }
      case "when": {
        const test = await this.eval(stmt.test, env);
        if (truthy(test)) return this.execBlock(stmt.body, env);
        if (stmt.otherwise) return this.execBlock(stmt.otherwise, env);
        return null;
      }
      case "pulse": {
        const count = await this.eval(stmt.count, env);
        if (typeof count !== "number" || !Number.isFinite(count)) {
          throw new BloodError("pulse needs a number", stmt.line, stmt.column);
        }
        const times = Math.max(0, Math.floor(count));
        let last: BloodValue = null;
        for (let n = 0; n < times; n += 1) {
          this.tick(stmt.line, stmt.column);
          last = await this.execBlock(stmt.body, new Env(env));
        }
        return last;
      }
      case "while": {
        let last: BloodValue = null;
        while (truthy(await this.eval(stmt.test, env))) {
          this.tick(stmt.line, stmt.column);
          last = await this.execBlock(stmt.body, new Env(env));
        }
        return last;
      }
      case "pour": {
        const value = stmt.value ? await this.eval(stmt.value, env) : null;
        throw new ReturnSignal(value);
      }
      case "expr":
        return this.eval(stmt.value, env);
    }
  }

  private async execBlock(body: Stmt[], parent: Env): Promise<BloodValue> {
    const env = new Env(parent);
    let last: BloodValue = null;
    for (const stmt of body) last = await this.exec(stmt, env);
    return last;
  }

  private async eval(expr: Expr, env: Env): Promise<BloodValue> {
    this.tick(expr.line, expr.column);
    switch (expr.kind) {
      case "literal":
        return expr.value;
      case "ident":
        return env.get(expr.name, expr.line, expr.column);
      case "list": {
        const items: BloodValue[] = [];
        for (const item of expr.items) items.push(await this.eval(item, env));
        return items;
      }
      case "record": {
        const record: { [key: string]: BloodValue } = {};
        for (const entry of expr.entries) record[entry.key] = await this.eval(entry.value, env);
        return record;
      }
      case "unary": {
        const value = await this.eval(expr.expr, env);
        if (expr.op === "not") return !truthy(value);
        if (typeof value !== "number") {
          throw new BloodError("Unary '-' needs a number", expr.line, expr.column);
        }
        return -value;
      }
      case "binary":
        return this.evalBinary(expr, env);
      case "call": {
        const callee = await this.eval(expr.callee, env);
        const args: BloodValue[] = [];
        for (const arg of expr.args) args.push(await this.eval(arg, env));
        return this.call(callee, args, expr.line, expr.column);
      }
      case "index": {
        const target = await this.eval(expr.target, env);
        const index = await this.eval(expr.index, env);
        if (Array.isArray(target)) {
          if (typeof index !== "number") {
            throw new BloodError("List index must be a number", expr.line, expr.column);
          }
          const at = Math.trunc(index);
          if (at < 0 || at >= target.length) {
            throw new BloodError("List index is outside the vein", expr.line, expr.column);
          }
          return target[at] ?? null;
        }
        if (typeof target === "string" && typeof index === "number") {
          return target[Math.trunc(index)] ?? "";
        }
        if (isRecord(target) && (typeof index === "string" || typeof index === "number")) {
          return target[String(index)] ?? null;
        }
        throw new BloodError("That value cannot be indexed", expr.line, expr.column);
      }
      case "member": {
        const target = await this.eval(expr.target, env);
        if (isRecord(target)) return target[expr.name] ?? null;
        throw new BloodError("That value has no fields", expr.line, expr.column);
      }
    }
  }

  private async evalBinary(expr: Extract<Expr, { kind: "binary" }>, env: Env): Promise<BloodValue> {
    if (expr.op === "and") {
      const left = await this.eval(expr.left, env);
      if (!truthy(left)) return left;
      return this.eval(expr.right, env);
    }
    if (expr.op === "or") {
      const left = await this.eval(expr.left, env);
      if (truthy(left)) return left;
      return this.eval(expr.right, env);
    }

    const left = await this.eval(expr.left, env);
    const right = await this.eval(expr.right, env);

    switch (expr.op) {
      case "+":
        if (typeof left === "number" && typeof right === "number") return left + right;
        if (typeof left === "string" || typeof right === "string") {
          return stringify(left) + stringify(right);
        }
        if (Array.isArray(left) && Array.isArray(right)) return left.concat(right);
        throw new BloodError("'+' needs numbers, text, or lists", expr.line, expr.column);
      case "-":
      case "*":
      case "/":
      case "%": {
        if (typeof left !== "number" || typeof right !== "number") {
          throw new BloodError(`'${expr.op}' needs numbers`, expr.line, expr.column);
        }
        if ((expr.op === "/" || expr.op === "%") && right === 0) {
          throw new BloodError("Division by empty blood", expr.line, expr.column);
        }
        if (expr.op === "-") return left - right;
        if (expr.op === "*") return left * right;
        if (expr.op === "/") return left / right;
        return left % right;
      }
      case "==":
        return equal(left, right);
      case "!=":
        return !equal(left, right);
      case "<":
      case ">":
      case "<=":
      case ">=":
        return compare(left, right, expr.op, expr.line, expr.column);
      default:
        throw new BloodError(`Unknown operator '${expr.op}'`, expr.line, expr.column);
    }
  }

  private async call(
    callee: BloodValue,
    args: BloodValue[],
    line: number,
    column: number,
  ): Promise<BloodValue> {
    if (isHost(callee)) {
      try {
        return await callee.call(args);
      } catch (error) {
        if (error instanceof BloodError) throw error;
        const message = error instanceof Error ? error.message : "Host call failed";
        throw new BloodError(message, line, column);
      }
    }
    if (isBleed(callee)) {
      if (args.length !== callee.params.length) {
        throw new BloodError(
          `${callee.name} expects ${callee.params.length} arguments`,
          line,
          column,
        );
      }
      const env = new Env(callee.closure);
      callee.params.forEach((param, index) => env.define(param, args[index] ?? null));
      try {
        await this.execBlock(callee.body, env);
        return null;
      } catch (error) {
        if (error instanceof ReturnSignal) return error.value;
        throw error;
      }
    }
    throw new BloodError("Only bleeds and host rites can be summoned", line, column);
  }

  private emit(lineText: string, line: number, column: number) {
    if (this.output.length >= this.limits.maxOutput) {
      throw new BloodError("Too much drip output", line, column);
    }
    const used = this.output.reduce((sum, item) => sum + item.length, 0);
    if (used + lineText.length > this.limits.maxOutputChars) {
      throw new BloodError("Drip output grew too large", line, column);
    }
    this.output.push(lineText);
    this.onDrip?.(lineText);
  }
}

export function truthy(value: BloodValue): boolean {
  if (value === null || value === false) return false;
  if (value === 0 || value === "") return false;
  if (Array.isArray(value) && value.length === 0) return false;
  return true;
}

export function stringify(value: BloodValue): string {
  if (value === null) return "null";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return `[${value.map((item) => stringify(item)).join(", ")}]`;
  if (isBleed(value)) return `<bleed ${value.name}>`;
  if (isHost(value)) return `<rite ${value.name}>`;
  const entries = Object.entries(value).map(([key, item]) => `${key}: ${stringify(item)}`);
  return `{ ${entries.join(", ")} }`;
}

function isRecord(value: BloodValue): value is { [key: string]: BloodValue } {
  return value !== null && typeof value === "object" && !Array.isArray(value) && !("kind" in value);
}

function isBleed(value: BloodValue): value is BloodFunction {
  return value !== null && typeof value === "object" && "kind" in value && value.kind === "bleed";
}

function isHost(value: BloodValue): value is HostFunction {
  return value !== null && typeof value === "object" && "kind" in value && value.kind === "host";
}

function equal(left: BloodValue, right: BloodValue): boolean {
  if (left === right) return true;
  if (Array.isArray(left) && Array.isArray(right)) {
    return left.length === right.length && left.every((item, index) => equal(item, right[index] ?? null));
  }
  return false;
}

function compare(
  left: BloodValue,
  right: BloodValue,
  op: string,
  line: number,
  column: number,
): boolean {
  if (typeof left === "number" && typeof right === "number") {
    if (op === "<") return left < right;
    if (op === ">") return left > right;
    if (op === "<=") return left <= right;
    return left >= right;
  }
  if (typeof left === "string" && typeof right === "string") {
    if (op === "<") return left < right;
    if (op === ">") return left > right;
    if (op === "<=") return left <= right;
    return left >= right;
  }
  throw new BloodError("Comparison needs two numbers or two pieces of text", line, column);
}
