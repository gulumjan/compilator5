function parse(code) {
  if (!code.trim()) throw new EmptyInputError();

  const ast = [];
  const declaredVars = new Set();
  const declaredFuncs = new Map();
  const errors = [];

  let currentFunc = null;
  let blockDepth = 0;

  const lines = code.split("\n");

  // ─────────────────────────────────────────────
  // ИСПРАВЛЕНИЕ 2: проверка кавычек (чётное число)
  // ─────────────────────────────────────────────
  function hasUnmatchedQuotes(str) {
    let count = 0;
    for (let ch of str) {
      if (ch === '"') count++;
    }
    return count % 2 !== 0;
  }

  // ─────────────────────────────────────────────
  // ИСПРАВЛЕНИЕ 4: валидация условий (>, <, >=, <=, ==, !=)
  // ─────────────────────────────────────────────
  function validateCondition(condition, lineNum) {
    if (!/(>=|<=|==|!=|>|<)/.test(condition)) {
      throw new SyntaxError_(
        `Условие "${condition}" не содержит оператора сравнения (>, <, >=, <=, ==, !=)`,
        lineNum,
      );
    }
  }

  // ─────────────────────────────────────────────
  // ИСПРАВЛЕНИЕ 1: проверка использования переменных в выражении
  // ─────────────────────────────────────────────
  function checkVarsInExpr(expr, lineNum) {
    // Убираем строковые литералы, числа, операторы, скобки
    // Остаются идентификаторы (кириллица или латиница)
    const identifierRegex = /[а-яёА-ЯЁa-zA-Z_][а-яёА-ЯЁa-zA-Z0-9_]*/g;
    const BUILTIN_FUNCS = new Set(); // заполняется ниже

    // Сначала собираем все объявленные функции
    for (let [name] of declaredFuncs) BUILTIN_FUNCS.add(name);

    let stripped = expr.replace(/"[^"]*"/g, '""'); // убираем строки
    let match;
    while ((match = identifierRegex.exec(stripped)) !== null) {
      const id = match[0];
      // Пропускаем числовые-образные, встроенные ключевые слова
      if (/^\d/.test(id)) continue;
      // Если это вызов функции — пропускаем
      if (BUILTIN_FUNCS.has(id)) continue;
      // Если не объявлена как переменная — ошибка
      if (!declaredVars.has(id)) {
        throw new SemanticError(`Переменная "${id}" не объявлена`, lineNum);
      }
    }
  }

  for (let i = 0; i < lines.length; i++) {
    // ИСПРАВЛЕНИЕ 2: регистрочувствительность ключевых слов
    // Ключевые слова приводим к нижнему регистру для lexer,
    // но сохраняем оригинал для парсинга имён
    let rawLine = lines[i];
    let line = rawLine.replace(/\s+/g, " ").trim();
    if (!line) continue;

    const lineNum = i + 1;
    const type = lexer(line); // lexer работает с оригинальным регистром

    // ИСПРАВЛЕНИЕ 2: если ключевое слово написано с заглавной — это ошибка
    // Проверяем: если строка начинается с заглавного варианта ключевого слова
    const KEYWORDS_LOWER = [
      "цикл пока",
      "цикл от",
      "переменная",
      "если",
      "иначе",
      "конец",
      "вывести",
      "ввести",
      "функция",
      "вернуть",
    ];
    if (type === "RAW") {
      // Проверяем, не является ли это ключевым словом в другом регистре
      const lineLower = line.toLowerCase();
      for (let kw of KEYWORDS_LOWER) {
        if (lineLower.startsWith(kw) && !line.startsWith(kw)) {
          errors.push(
            new LexerError(
              `Ключевые слова должны быть в нижнем регистре. Напишите "${kw}" вместо "${line.slice(0, kw.length)}"`,
              lineNum,
            ),
          );
          continue;
        }
      }
    }

    try {
      if (type === "RAW") {
        const callMatch = line.match(/^([\u0400-\u04FF\w]+)\((.*)\)$/);

        if (callMatch) {
          const fname = callMatch[1];

          if (!declaredFuncs.has(fname)) {
            throw new SemanticError(`Функция "${fname}" не объявлена`, lineNum);
          }

          // ИСПРАВЛЕНИЕ 1: проверяем аргументы вызова функции
          // (только переменные, не строки)
          const args = callMatch[2];
          if (args.trim()) {
            args.split(",").forEach((arg) => {
              const a = arg.trim();
              // Если не строковый литерал и не число — проверяем
              if (!/".*"/.test(a) && !/^\d/.test(a) && a !== "") {
                if (!declaredVars.has(a) && !declaredFuncs.has(a)) {
                  throw new SemanticError(
                    `Переменная "${a}" не объявлена`,
                    lineNum,
                  );
                }
              }
            });
          }

          ast.push({ type: "call", name: fname, args: callMatch[2] });
          continue;
        }

        // ИСПРАВЛЕНИЕ 1: проверка присваивания (x = ...)
        const assignMatch = line.match(/^([\u0400-\u04FF\w]+)\s*=\s*(.+)$/);
        if (assignMatch) {
          const varName = assignMatch[1];
          const value = assignMatch[2].trim();

          // ИСПРАВЛЕНИЕ 1: переменная должна быть объявлена
          if (!declaredVars.has(varName)) {
            throw new SemanticError(
              `Переменная "${varName}" не объявлена. Используйте "переменная ${varName} = ..." для объявления`,
              lineNum,
            );
          }

          // ИСПРАВЛЕНИЕ 3: проверка кавычек
          if (hasUnmatchedQuotes(value)) {
            throw new SyntaxError_(
              `Незакрытая кавычка в выражении: "${value}"`,
              lineNum,
            );
          }

          ast.push({ type: "assign", name: varName, value });
          continue;
        }

        throw new LexerError(`Неизвестная команда: "${line}"`, lineNum);
      }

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

        if (/[+\-*\/]\s*$/.test(value)) {
          throw new SyntaxError_(
            `Неполное выражение в переменной: "${line}"`,
            lineNum,
          );
        }

        // ИСПРАВЛЕНИЕ 3: проверка кавычек
        if (hasUnmatchedQuotes(value)) {
          throw new SyntaxError_(
            `Незакрытая кавычка в значении переменной: "${value}"`,
            lineNum,
          );
        }

        declaredVars.add(varName);
        ast.push({ type: "var", name: varName, value });
      } else if (type === "PRINT") {
        const start = line.indexOf("(");
        const end = line.lastIndexOf(")");

        if (start === -1 || end === -1 || end <= start) {
          throw new SyntaxError_(
            `Незакрытая скобка в вывести: "${line}"`,
            lineNum,
          );
        }

        const printVal = line.slice(start + 1, end);

        // ИСПРАВЛЕНИЕ 3: проверка кавычек
        if (hasUnmatchedQuotes(printVal)) {
          throw new SyntaxError_(
            `Незакрытая кавычка в вывести: "${printVal}"`,
            lineNum,
          );
        }

        ast.push({ type: "print", value: printVal });
      } else if (type === "INPUT") {
        const m = line.match(/ввести\(([\u0400-\u04FF\w]+)\)/);

        if (!m) {
          throw new SyntaxError_(`Ошибка в вводе: ${line}`, lineNum);
        }

        if (!declaredVars.has(m[1])) {
          throw new SemanticError(`Переменная "${m[1]}" не объявлена`, lineNum);
        }

        ast.push({ type: "input", name: m[1] });
      } else if (type === "FUNC") {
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

        declaredFuncs.set(name, { params, hasReturn: false });
        currentFunc = name;

        // Параметры функции — это локальные переменные внутри неё
        params.forEach((p) => declaredVars.add(p));

        ast.push({ type: "func", name, params });
      } else if (type === "RETURN") {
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

        // ИСПРАВЛЕНИЕ 3: проверка кавычек
        if (hasUnmatchedQuotes(value)) {
          throw new SyntaxError_(
            `Незакрытая кавычка в вернуть: "${value}"`,
            lineNum,
          );
        }

        declaredFuncs.get(currentFunc).hasReturn = true;
        ast.push({ type: "return", value });
      } else if (type === "END") {
        if (currentFunc) {
          const func = declaredFuncs.get(currentFunc);

          if (!func.hasReturn) {
            throw new SemanticError(
              `Функция "${currentFunc}" должна содержать return`,
              lineNum,
            );
          }

          // Убираем параметры функции из области видимости после конца функции
          const params = func.params;
          params.forEach((p) => declaredVars.delete(p));

          currentFunc = null;
        } else {
          blockDepth--;
        }

        ast.push({ type: "end" });
      } else if (type === "IF") {
        const m = line.match(/если\s*\((.*)\)\s*то/);

        if (!m) {
          throw new SyntaxError_(`Ошибка в если: "${line}"`, lineNum);
        }

        // ИСПРАВЛЕНИЕ 4: проверка оператора сравнения
        validateCondition(m[1], lineNum);

        blockDepth++;
        ast.push({ type: "if", condition: m[1] });
      } else if (type === "ELSE") {
        ast.push({ type: "else" });
      } else if (type === "FOR") {
        const m = line.match(
          /цикл от ([\u0400-\u04FF\w]+)\s*=\s*(\d+)\s*до\s*(\d+)/,
        );

        if (!m) {
          throw new SyntaxError_(`Ошибка в цикл от: "${line}"`, lineNum);
        }

        // Переменная цикла объявляется автоматически
        declaredVars.add(m[1]);
        blockDepth++;
        ast.push({ type: "for", v: m[1], from: m[2], to: m[3] });
      } else if (type === "WHILE") {
        const m = line.match(/цикл пока\s*\((.*)\)/);

        if (!m) {
          throw new SyntaxError_(`Ошибка в цикл пока: "${line}"`, lineNum);
        }

        // ИСПРАВЛЕНИЕ 4: проверка оператора сравнения
        validateCondition(m[1], lineNum);

        blockDepth++;
        ast.push({ type: "while", condition: m[1] });
      }
    } catch (e) {
      errors.push(e);
    }
  }

  if (blockDepth > 0) {
    errors.push(
      new SyntaxError_(
        `Не хватает ${blockDepth} "конец" — незакрытый блок если/цикл`,
        lines.length,
      ),
    );
  }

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
