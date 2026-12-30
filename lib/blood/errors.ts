export class BloodError extends Error {
  readonly line: number;
  readonly column: number;

  constructor(message: string, line = 1, column = 1) {
    super(message);
    this.name = "BloodError";
    this.line = line;
    this.column = column;
  }

  format(): string {
    return `${this.message} (line ${this.line}, column ${this.column})`;
  }
}
