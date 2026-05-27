class LexerError extends Error {
  constructor(message, line) {
    super(message);
    this.name = "LexerError";
    this.line = line;
  }
}

class SyntaxError_ extends Error {
  constructor(message, line) {
    super(message);
    this.name = "SyntaxError";
    this.line = line;
  }
}

class SemanticError extends Error {
  constructor(message, line) {
    super(message);
    this.name = "SemanticError";
    this.line = line;
  }
}

class EmptyInputError extends Error {
  constructor() {
    super("404 Not Found: input пустой");
    this.name = "EmptyInputError";
  }
}
