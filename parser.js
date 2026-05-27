function parse(code) {
  if (!code.trim()) throw new EmptyInputError();

  const ast = [];
  const declaredVars = new Set();
  const declaredFuncs = new Map();
  const errors = [];

  let currentFunc = null;
  let blockDepth = 0;

  const lines = code.split("\n");

  for (let i = 0; i < lines.length; i++) {
    let line = lines[i].replace(/\s+/g, " ").trim();
    if (!line) continue;

    const lineNum = i + 1;

    const type = lexer(line);

    try {
      //  вызов функции
      if (type === "RAW") {
        const callMatch = line.match(/^([\u0400-\u04FF\w]+)\((.*)\)$/);

        if (callMatch) {
          const fname = callMatch[1];

          if (!declaredFuncs.has(fname)) {
            throw new SemanticError(`Функция "${fname}" не объявлена`, lineNum);
          }

          ast.push({
            type: "call",
            name: fname,
            args: callMatch[2],
          });

          continue;
        }

        throw new LexerError(`Неизвестная команда: "${line}"`, lineNum);
      }

      //  переменная
      if (type === "VAR") {
        const eqIdx = line.indexOf("=");

        if (eqIdx === -1) {
          throw new SyntaxError_(
            `Синтаксическая ошибка в переменной: "${line}"`,
            lineNum,
          );
        }

        const varName = line
          .slice(0, eqIdx)
          .replace(/переменная/, "")
          .trim();

        const value = line.slice(eqIdx + 1).trim();

        if (!varName || !value) {
          throw new SyntaxError_(
            `Синтаксическая ошибка в переменной: "${line}"`,
            lineNum,
          );
        }

        //  неполное выражение
        if (/[+\-*\/]\s*$/.test(value)) {
          throw new SyntaxError_(
            `Неполное выражение в переменной: "${line}"`,
            lineNum,
          );
        }

        declaredVars.add(varName);

        ast.push({
          type: "var",
          name: varName,
          value,
        });
      }

      //  print
      else if (type === "PRINT") {
        const start = line.indexOf("(");
        const end = line.lastIndexOf(")");

        if (start === -1 || end === -1 || end <= start) {
          throw new SyntaxError_(
            `Незакрытая скобка в вывести: "${line}"`,
            lineNum,
          );
        }

        ast.push({
          type: "print",
          value: line.slice(start + 1, end),
        });
      }

      // 📌 input
      else if (type === "INPUT") {
        const m = line.match(/ввести\(([\u0400-\u04FF\w]+)\)/);

        if (!m) {
          throw new SyntaxError_(`Ошибка в вводе: ${line}`, lineNum);
        }

        if (!declaredVars.has(m[1])) {
          throw new SemanticError(`Переменная "${m[1]}" не объявлена`, lineNum);
        }

        ast.push({
          type: "input",
          name: m[1],
        });
      }

      // 📌 FUNCTION
      else if (type === "FUNC") {
        const normalized = line.replace(/\s+/g, " ").trim();

        const m = normalized.match(
          /^функция\s+([\u0400-\u04FF\w]+)\s*\(\s*([^)]*)\s*\)\s*$/,
        );

        if (!m) {
          throw new SyntaxError_(
            `Ошибка в объявлении функции: "${line}"`,
            lineNum,
          );
        }

        const name = m[1];

        const params = m[2]
          .split(",")
          .map((p) => p.trim())
          .filter(Boolean);

        declaredFuncs.set(name, {
          params,
          hasReturn: false,
        });

        currentFunc = name;

        ast.push({
          type: "func",
          name,
          params,
        });
      }

      // 📌 RETURN
      else if (type === "RETURN") {
        if (!currentFunc) {
          throw new SemanticError("return вне функции", lineNum);
        }

        const value = line.replace(/^вернуть\s+/, "").trim();

        if (!value) {
          throw new SyntaxError_("Пустой return в функции", lineNum);
        }

        if (/[+\-*\/]\s*$/.test(value)) {
          throw new SyntaxError_(
            `Неполное выражение в вернуть: "${line}"`,
            lineNum,
          );
        }

        declaredFuncs.get(currentFunc).hasReturn = true;

        ast.push({
          type: "return",
          value,
        });
      }

      // 📌 END
      else if (type === "END") {
        if (currentFunc) {
          const func = declaredFuncs.get(currentFunc);

          if (!func.hasReturn) {
            throw new SemanticError(
              `Функция "${currentFunc}" должна содержать return`,
              lineNum,
            );
          }

          currentFunc = null;
        } else {
          blockDepth--;
        }

        ast.push({
          type: "end",
        });
      }

      // 📌 IF
      else if (type === "IF") {
        const m = line.match(/если\s*\((.*)\)\s*то/);

        if (!m) {
          throw new SyntaxError_(`Ошибка в если: "${line}"`, lineNum);
        }

        blockDepth++;

        ast.push({
          type: "if",
          condition: m[1],
        });
      }

      // 📌 ELSE
      else if (type === "ELSE") {
        ast.push({
          type: "else",
        });
      }

      // 📌 FOR
      else if (type === "FOR") {
        const m = line.match(
          /цикл от ([\u0400-\u04FF\w]+)\s*=\s*(\d+)\s*до\s*(\d+)/,
        );

        if (!m) {
          throw new SyntaxError_(`Ошибка в цикл от: "${line}"`, lineNum);
        }

        blockDepth++;

        ast.push({
          type: "for",
          v: m[1],
          from: m[2],
          to: m[3],
        });
      }

      // 📌 WHILE
      else if (type === "WHILE") {
        const m = line.match(/цикл пока\s*\((.*)\)/);

        if (!m) {
          throw new SyntaxError_(`Ошибка в цикл пока: "${line}"`, lineNum);
        }

        blockDepth++;

        ast.push({
          type: "while",
          condition: m[1],
        });
      }
    } catch (e) {
      errors.push(e);
    }
  }

  // ❌ незакрытые блоки
  if (blockDepth > 0) {
    errors.push(
      new SyntaxError_(
        `Не хватает ${blockDepth} "конец" — незакрытый блок если/цикл`,
        lines.length,
      ),
    );
  }

  // ❌ незакрытая функция
  if (currentFunc) {
    errors.push(
      new SemanticError(
        `Функция "${currentFunc}" не закрыта — нет "конец"`,
        lines.length,
      ),
    );
  }

  if (errors.length) {
    const err = new Error(
      errors
        .map((e) => `Строка ${e.line} | ${e.name}: ${e.message}`)
        .join("\n"),
    );

    err.errors = errors;

    throw err;
  }

  return ast;
}
