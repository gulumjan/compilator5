function lexer(line) {
  const keywords = [
    [/^цикл пока/, "WHILE"],
    [/^цикл от/, "FOR"],
    [/^переменная/, "VAR"],
    [/^если/, "IF"],
    [/^иначе/, "ELSE"],
    [/^конец/, "END"],
    [/^вывести/, "PRINT"],
    [/^ввести/, "INPUT"],
    [/^функция/, "FUNC"],
    [/^вернуть/, "RETURN"],
  ];

  const trimmed = line.trim();
  for (let [regex, type] of keywords) {
    if (regex.test(trimmed)) return type;
  }
  return "RAW";
}
