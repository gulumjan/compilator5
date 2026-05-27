function translate(code, language) {
  const ast = parse(code);

  if (language === "Java") return generateJava(ast);

  return `Язык "${language}" не поддерживается`;
}
