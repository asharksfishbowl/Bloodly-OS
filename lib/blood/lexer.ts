import { BloodError } from "./errors";

export type TokenKind =
  | "number"
  | "string"
  | "ident"
  | "keyword"
  | "symbol"
  | "eof";

export type Token = {
  kind: TokenKind;
  value: string;
  line: number;
  column: number;
};

const KEYWORDS = new Set([
  "clot",
  "drip",
  "bleed",
  "when",
  "otherwise",
  "pulse",
  "while",
  "pour",
  "and",
  "or",
  "not",
  "true",
  "false",
  "null",
]);

export function lex(source: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  let line = 1;
  let column = 1;

  const peek = (offset = 0) => source[i + offset] ?? "";

  const advance = () => {
    const ch = source[i] ?? "";
    i += 1;
    if (ch === "\n") {
      line += 1;
      column = 1;
    } else {
      column += 1;
    }
    return ch;
  };

  const push = (kind: TokenKind, value: string, startLine: number, startCol: number) => {
    tokens.push({ kind, value, line: startLine, column: startCol });
  };

  while (i < source.length) {
    const ch = peek();

    if (ch === " " || ch === "\t" || ch === "\r" || ch === "\n") {
      advance();
      continue;
    }

    if (ch === "~") {
      advance();
      if (peek() === "~") {
        advance();
        while (i < source.length && !(peek() === "~" && peek(1) === "~")) {
          advance();
        }
        if (i >= source.length) {
          throw new BloodError("Unclosed block comment", line, column);
        }
        advance();
        advance();
      } else {
        while (i < source.length && peek() !== "\n") advance();
      }
      continue;
    }

    const startLine = line;
    const startCol = column;

    if (ch === '"' || ch === "'") {
      const quote = advance();
      let value = "";
      while (i < source.length && peek() !== quote) {
        const next = advance();
        if (next === "\n") {
          throw new BloodError("Unclosed string", startLine, startCol);
        }
        if (next === "\\") {
          const esc = advance();
          const mapped =
            esc === "n" ? "\n" : esc === "t" ? "\t" : esc === quote || esc === "\\" ? esc : esc;
          value += mapped;
        } else {
          value += next;
        }
      }
      if (peek() !== quote) {
        throw new BloodError("Unclosed string", startLine, startCol);
      }
      advance();
      push("string", value, startLine, startCol);
      continue;
    }

    if (/[0-9]/.test(ch)) {
      let value = "";
      while (/[0-9]/.test(peek())) value += advance();
      if (peek() === "." && /[0-9]/.test(peek(1))) {
        value += advance();
        while (/[0-9]/.test(peek())) value += advance();
      }
      push("number", value, startLine, startCol);
      continue;
    }

    if (/[A-Za-z_]/.test(ch)) {
      let value = "";
      while (/[A-Za-z0-9_]/.test(peek())) value += advance();
      push(KEYWORDS.has(value) ? "keyword" : "ident", value, startLine, startCol);
      continue;
    }

    const two = ch + peek(1);
    if (["==", "!=", "<=", ">="].includes(two)) {
      advance();
      advance();
      push("symbol", two, startLine, startCol);
      continue;
    }

    if ("+-*/%<>=(){}[],:.".includes(ch)) {
      advance();
      push("symbol", ch, startLine, startCol);
      continue;
    }

    throw new BloodError(`Unexpected character '${ch}'`, startLine, startCol);
  }

  tokens.push({ kind: "eof", value: "", line, column });
  return tokens;
}
