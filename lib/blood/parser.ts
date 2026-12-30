import type { Expr, Program, Stmt } from "./ast";
import { BloodError } from "./errors";
import type { Token } from "./lexer";

export function parse(tokens: Token[]): Program {
  let i = 0;

  const peek = () => tokens[i] ?? tokens[tokens.length - 1];
  const previous = () => tokens[i - 1];

  const check = (kind: Token["kind"], value?: string) => {
    const token = peek();
    if (token.kind !== kind) return false;
    if (value !== undefined && token.value !== value) return false;
    return true;
  };

  const match = (kind: Token["kind"], value?: string) => {
    if (!check(kind, value)) return false;
    i += 1;
    return true;
  };

  const expect = (kind: Token["kind"], value: string | undefined, message: string) => {
    if (match(kind, value)) return previous();
    const token = peek();
    throw new BloodError(message, token.line, token.column);
  };

  const parseProgram = (): Program => {
    const body: Stmt[] = [];
    while (!check("eof")) body.push(parseStatement());
    return { kind: "program", body };
  };

  const parseBlock = (): Stmt[] => {
    expect("symbol", "{", "Expected '{'");
    const body: Stmt[] = [];
    while (!check("symbol", "}") && !check("eof")) body.push(parseStatement());
    expect("symbol", "}", "Expected '}'");
    return body;
  };

  const parseStatement = (): Stmt => {
    const token = peek();
    if (match("keyword", "clot")) return parseClot(token);
    if (match("keyword", "drip")) return parseDrip(token);
    if (match("keyword", "bleed")) return parseBleed(token);
    if (match("keyword", "when")) return parseWhen(token);
    if (match("keyword", "pulse")) return parsePulse(token);
    if (match("keyword", "while")) return parseWhile(token);
    if (match("keyword", "pour")) return parsePour(token);

    if (check("ident") && tokens[i + 1]?.kind === "symbol" && tokens[i + 1]?.value === "=") {
      const name = peek();
      i += 1;
      i += 1;
      const value = parseExpression();
      return { kind: "assign", name: name.value, value, line: name.line, column: name.column };
    }

    const value = parseExpression();
    return { kind: "expr", value, line: token.line, column: token.column };
  };

  const parseClot = (token: Token): Stmt => {
    const name = expect("ident", undefined, "Expected a name after clot");
    expect("symbol", "=", "Expected '=' after clot name");
    const value = parseExpression();
    return { kind: "clot", name: name.value, value, line: token.line, column: token.column };
  };

  const parseDrip = (token: Token): Stmt => {
    const value = parseExpression();
    return { kind: "drip", value, line: token.line, column: token.column };
  };

  const parseBleed = (token: Token): Stmt => {
    const name = expect("ident", undefined, "Expected a bleed name");
    expect("symbol", "(", "Expected '(' after bleed name");
    const params: string[] = [];
    if (!check("symbol", ")")) {
      params.push(expect("ident", undefined, "Expected a parameter name").value);
      while (match("symbol", ",")) {
        params.push(expect("ident", undefined, "Expected a parameter name").value);
      }
    }
    expect("symbol", ")", "Expected ')' after parameters");
    const body = parseBlock();
    return { kind: "bleed", name: name.value, params, body, line: token.line, column: token.column };
  };

  const parseWhen = (token: Token): Stmt => {
    const test = parseExpression();
    const body = parseBlock();
    let otherwise: Stmt[] | null = null;
    if (match("keyword", "otherwise")) {
      if (check("keyword", "when")) {
        otherwise = [parseStatement()];
      } else {
        otherwise = parseBlock();
      }
    }
    return { kind: "when", test, body, otherwise, line: token.line, column: token.column };
  };

  const parsePulse = (token: Token): Stmt => {
    const count = parseExpression();
    const body = parseBlock();
    return { kind: "pulse", count, body, line: token.line, column: token.column };
  };

  const parseWhile = (token: Token): Stmt => {
    const test = parseExpression();
    const body = parseBlock();
    return { kind: "while", test, body, line: token.line, column: token.column };
  };

  const parsePour = (token: Token): Stmt => {
    if (check("symbol", "}") || check("eof") || check("keyword")) {
      return { kind: "pour", value: null, line: token.line, column: token.column };
    }
    const value = parseExpression();
    return { kind: "pour", value, line: token.line, column: token.column };
  };

  const parseExpression = (): Expr => parseOr();

  const parseOr = (): Expr => {
    let left = parseAnd();
    while (match("keyword", "or")) {
      const op = previous();
      const right = parseAnd();
      left = { kind: "binary", op: "or", left, right, line: op.line, column: op.column };
    }
    return left;
  };

  const parseAnd = (): Expr => {
    let left = parseEquality();
    while (match("keyword", "and")) {
      const op = previous();
      const right = parseEquality();
      left = { kind: "binary", op: "and", left, right, line: op.line, column: op.column };
    }
    return left;
  };

  const parseEquality = (): Expr => {
    let left = parseComparison();
    while (check("symbol", "==") || check("symbol", "!=")) {
      const op = peek();
      i += 1;
      const right = parseComparison();
      left = { kind: "binary", op: op.value, left, right, line: op.line, column: op.column };
    }
    return left;
  };

  const parseComparison = (): Expr => {
    let left = parseTerm();
    while (
      check("symbol", "<") ||
      check("symbol", ">") ||
      check("symbol", "<=") ||
      check("symbol", ">=")
    ) {
      const op = peek();
      i += 1;
      const right = parseTerm();
      left = { kind: "binary", op: op.value, left, right, line: op.line, column: op.column };
    }
    return left;
  };

  const parseTerm = (): Expr => {
    let left = parseFactor();
    while (check("symbol", "+") || check("symbol", "-")) {
      const op = peek();
      i += 1;
      const right = parseFactor();
      left = { kind: "binary", op: op.value, left, right, line: op.line, column: op.column };
    }
    return left;
  };

  const parseFactor = (): Expr => {
    let left = parseUnary();
    while (check("symbol", "*") || check("symbol", "/") || check("symbol", "%")) {
      const op = peek();
      i += 1;
      const right = parseUnary();
      left = { kind: "binary", op: op.value, left, right, line: op.line, column: op.column };
    }
    return left;
  };

  const parseUnary = (): Expr => {
    if (match("keyword", "not") || match("symbol", "-")) {
      const op = previous();
      const expr = parseUnary();
      return {
        kind: "unary",
        op: op.value === "not" ? "not" : "-",
        expr,
        line: op.line,
        column: op.column,
      };
    }
    return parseCall();
  };

  const parseCall = (): Expr => {
    let expr = parsePrimary();
    while (true) {
      if (match("symbol", "(")) {
        const open = previous();
        const args: Expr[] = [];
        if (!check("symbol", ")")) {
          args.push(parseExpression());
          while (match("symbol", ",")) args.push(parseExpression());
        }
        expect("symbol", ")", "Expected ')' after arguments");
        expr = { kind: "call", callee: expr, args, line: open.line, column: open.column };
        continue;
      }
      if (match("symbol", "[")) {
        const open = previous();
        const index = parseExpression();
        expect("symbol", "]", "Expected ']' after index");
        expr = { kind: "index", target: expr, index, line: open.line, column: open.column };
        continue;
      }
      if (match("symbol", ".")) {
        const dot = previous();
        const name = expect("ident", undefined, "Expected a name after '.'");
        expr = { kind: "member", target: expr, name: name.value, line: dot.line, column: dot.column };
        continue;
      }
      break;
    }
    return expr;
  };

  const parsePrimary = (): Expr => {
    const token = peek();
    if (match("number")) {
      return {
        kind: "literal",
        value: Number(token.value),
        line: token.line,
        column: token.column,
      };
    }
    if (match("string")) {
      return { kind: "literal", value: token.value, line: token.line, column: token.column };
    }
    if (match("keyword", "true")) {
      return { kind: "literal", value: true, line: token.line, column: token.column };
    }
    if (match("keyword", "false")) {
      return { kind: "literal", value: false, line: token.line, column: token.column };
    }
    if (match("keyword", "null")) {
      return { kind: "literal", value: null, line: token.line, column: token.column };
    }
    if (match("ident")) {
      return { kind: "ident", name: token.value, line: token.line, column: token.column };
    }
    if (match("symbol", "(")) {
      const expr = parseExpression();
      expect("symbol", ")", "Expected ')'");
      return expr;
    }
    if (match("symbol", "[")) {
      const items: Expr[] = [];
      if (!check("symbol", "]")) {
        items.push(parseExpression());
        while (match("symbol", ",")) {
          if (check("symbol", "]")) break;
          items.push(parseExpression());
        }
      }
      expect("symbol", "]", "Expected ']' after list");
      return { kind: "list", items, line: token.line, column: token.column };
    }
    if (match("symbol", "{")) {
      const entries: { key: string; value: Expr }[] = [];
      if (!check("symbol", "}")) {
        entries.push(parseRecordEntry());
        while (match("symbol", ",")) {
          if (check("symbol", "}")) break;
          entries.push(parseRecordEntry());
        }
      }
      expect("symbol", "}", "Expected '}' after record");
      return { kind: "record", entries, line: token.line, column: token.column };
    }
    throw new BloodError("Expected an expression", token.line, token.column);
  };

  const parseRecordEntry = () => {
    const keyToken = peek();
    let key = "";
    if (match("ident") || match("string") || match("keyword")) {
      key = keyToken.value;
    } else {
      throw new BloodError("Expected a record key", keyToken.line, keyToken.column);
    }
    expect("symbol", ":", "Expected ':' after record key");
    const value = parseExpression();
    return { key, value };
  };

  return parseProgram();
}
