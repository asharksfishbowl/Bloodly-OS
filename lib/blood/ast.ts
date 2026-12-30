export type Expr =
  | { kind: "literal"; value: null | boolean | number | string; line: number; column: number }
  | { kind: "ident"; name: string; line: number; column: number }
  | { kind: "list"; items: Expr[]; line: number; column: number }
  | { kind: "record"; entries: { key: string; value: Expr }[]; line: number; column: number }
  | { kind: "unary"; op: "not" | "-"; expr: Expr; line: number; column: number }
  | { kind: "binary"; op: string; left: Expr; right: Expr; line: number; column: number }
  | { kind: "call"; callee: Expr; args: Expr[]; line: number; column: number }
  | { kind: "index"; target: Expr; index: Expr; line: number; column: number }
  | { kind: "member"; target: Expr; name: string; line: number; column: number };

export type Stmt =
  | { kind: "clot"; name: string; value: Expr; line: number; column: number }
  | { kind: "assign"; name: string; value: Expr; line: number; column: number }
  | { kind: "drip"; value: Expr; line: number; column: number }
  | { kind: "bleed"; name: string; params: string[]; body: Stmt[]; line: number; column: number }
  | { kind: "when"; test: Expr; body: Stmt[]; otherwise: Stmt[] | null; line: number; column: number }
  | { kind: "pulse"; count: Expr; body: Stmt[]; line: number; column: number }
  | { kind: "while"; test: Expr; body: Stmt[]; line: number; column: number }
  | { kind: "pour"; value: Expr | null; line: number; column: number }
  | { kind: "expr"; value: Expr; line: number; column: number };

export type Program = { kind: "program"; body: Stmt[] };
