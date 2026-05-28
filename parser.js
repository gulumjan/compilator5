function parse(code) {
  if (!code.trim()) throw new EmptyInputError();

  const ast = [];
  const declaredVars = new Set();
  const declaredFuncs = new Map();
  const errors = [];

  let currentFunc = null;
  let blockDepth = 0;
  let hasElse = []; // стек: для каждого если — было ли иначе
  const lines = code.split("\n");

  // ── Незакрытые кавычки ───────────────────────────────────────────────
  function hasUnmatchedQuotes(str) {
    let count = 0;
    for (let ch of str) if (ch === '"') count++;
    return count % 2 !== 0;
  }

  // ── Оператор сравнения в условии ────────────────────────────────────
  function validateCondition(condition, lineNum) {
    if (!/(>=|<=|==|!=|>|<)/.test(condition)) {
      throw new SyntaxError_(
        `Условие "${condition}" не содержит оператора сравнения (>, <, >=, <=, ==, !=)`,
        lineNum,
      );
    }
  }

  // ── Все переменные в выражении объявлены? ───────────────────────────
  function checkVarsInExpr(expr, lineNum) {
    let stripped = expr.replace(/"[^"]*"/g, '""');
    const identifierRegex = /[а-яёА-ЯЁa-zA-Z_][а-яёА-ЯЁa-zA-Z0-9_]*/g;
    let match;
    while ((match = identifierRegex.exec(stripped)) !== null) {
      const id = match[0];
      const after = stripped[match.index + id.length];
      if (after === "(") continue; // вызов функции — пропускаем
      if (declaredFuncs.has(id)) continue; // имя функции как значение
      if (declaredVars.has(id)) continue;
      throw new SemanticError(`Переменная "${id}" не объявлена`, lineNum);
    }
  }

  // ── Деление на ноль ─────────────────────────────────────────────────
  function checkDivisionByZero(expr, lineNum) {
    if (/\/\s*0(?!\d)/.test(expr)) {
      throw new SemanticError(
        `Деление на ноль в выражении: "${expr}"`,
        lineNum,
      );
    }
  }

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

  for (let i = 0; i < lines.length; i++) {
    let line = lines[i].replace(/\s+/g, " ").trim();
    if (!line) continue;

    const lineNum = i + 1;
    const type = lexer(line);

    // ── Регистрочувствительность ────────────────────────────────────
    if (type === "RAW") {
      const lineLower = line.toLowerCase();
      for (let kw of KEYWORDS_LOWER) {
        if (lineLower.startsWith(kw) && !line.startsWith(kw)) {
          errors.push(
            new LexerError(
              `Ключевые слова должны быть в нижнем регистре. Напишите "${kw}" вместо "${line.slice(0, kw.length)}"`,
              lineNum,
            ),
          );
        }
      }
    }

    try {
      // ════════════════════════════════════════════════════════════════
      if (type === "RAW") {
        // Вызов функции: имя(аргументы)
        const callMatch = line.match(/^([\u0400-\u04FF\w]+)\((.*)\)$/);
        if (callMatch) {
          const fname = callMatch[1];
          if (!declaredFuncs.has(fname)) {
            throw new SemanticError(`Функция "${fname}" не объявлена`, lineNum);
          }
          const args = callMatch[2];
          const argList = args.trim()
            ? args.split(",").map((a) => a.trim())
            : [];
          const expectedCount = declaredFuncs.get(fname).params.length;

          // ✅ Проверка числа аргументов
          if (argList.length !== expectedCount) {
            throw new SemanticError(
              `Функция "${fname}" ожидает ${expectedCount} аргумент(а), передано ${argList.length}`,
              lineNum,
            );
          }

          argList.forEach((a) => {
            if (!/".*"/.test(a) && !/^\d/.test(a) && a !== "") {
              if (!declaredVars.has(a) && !declaredFuncs.has(a)) {
                throw new SemanticError(
                  `Переменная "${a}" не объявлена`,
                  lineNum,
                );
              }
            }
          });
          ast.push({ type: "call", name: fname, args: callMatch[2] });
          continue;
        }

        // Присваивание: varName = выражение
        const assignMatch = line.match(/^([\u0400-\u04FF\w]+)\s*=\s*(.+)$/);
        if (assignMatch) {
          const varName = assignMatch[1];
          const value = assignMatch[2].trim();
          if (!declaredVars.has(varName)) {
            throw new SemanticError(
              `Переменная "${varName}" не объявлена. Используйте "переменная ${varName} = ..." для объявления`,
              lineNum,
            );
          }
          if (hasUnmatchedQuotes(value))
            throw new SyntaxError_(
              `Незакрытая кавычка в выражении: "${value}"`,
              lineNum,
            );
          checkDivisionByZero(value, lineNum);
          checkVarsInExpr(value, lineNum);
          ast.push({ type: "assign", name: varName, value });
          continue;
        }

        throw new LexerError(`Неизвестная команда: "${line}"`, lineNum);
      }

      // ════════════════════════════════════════════════════════════════
      if (type === "VAR") {
        const eqIdx = line.indexOf("=");
        if (eqIdx === -1)
          throw new SyntaxError_(
            `Синтаксическая ошибка в переменной: "${line}"`,
            lineNum,
          );

        const varName = line
          .slice(0, eqIdx)
          .replace(/переменная/, "")
          .trim();
        const value = line.slice(eqIdx + 1).trim();

        if (!varName || !value)
          throw new SyntaxError_(
            `Синтаксическая ошибка в переменной: "${line}"`,
            lineNum,
          );
        if (/[+\-*\/]\s*$/.test(value))
          throw new SyntaxError_(
            `Неполное выражение в переменной: "${line}"`,
            lineNum,
          );
        if (hasUnmatchedQuotes(value))
          throw new SyntaxError_(
            `Незакрытая кавычка в значении переменной: "${value}"`,
            lineNum,
          );

        // ✅ Двойное объявление
        if (declaredVars.has(varName))
          throw new SemanticError(
            `Переменная "${varName}" уже объявлена`,
            lineNum,
          );

        checkDivisionByZero(value, lineNum);
        declaredVars.add(varName);
        ast.push({ type: "var", name: varName, value });

        // ════════════════════════════════════════════════════════════════
      } else if (type === "PRINT") {
        const start = line.indexOf("(");
        const end = line.lastIndexOf(")");
        if (start === -1 || end === -1 || end <= start)
          throw new SyntaxError_(
            `Незакрытая скобка в вывести: "${line}"`,
            lineNum,
          );

        const printVal = line.slice(start + 1, end).trim();

        // ✅ вывести() — пустой аргумент
        if (!printVal)
          throw new SyntaxError_(`вывести() не может быть пустым`, lineNum);

        if (hasUnmatchedQuotes(printVal))
          throw new SyntaxError_(
            `Незакрытая кавычка в вывести: "${printVal}"`,
            lineNum,
          );

        checkVarsInExpr(printVal, lineNum);
        ast.push({ type: "print", value: printVal });

        // ════════════════════════════════════════════════════════════════
      } else if (type === "INPUT") {
        const m = line.match(/ввести\(([\u0400-\u04FF\w]+)\)/);
        if (!m) throw new SyntaxError_(`Ошибка в вводе: ${line}`, lineNum);
        if (!declaredVars.has(m[1]))
          throw new SemanticError(`Переменная "${m[1]}" не объявлена`, lineNum);
        ast.push({ type: "input", name: m[1] });

        // ════════════════════════════════════════════════════════════════
      } else if (type === "FUNC") {
        // ✅ Вложенная функция внутри функции
        if (currentFunc) {
          throw new SemanticError(
            `Нельзя объявить функцию "${line}" внутри функции "${currentFunc}"`,
            lineNum,
          );
        }

        const normalized = line.replace(/\s+/g, " ").trim();
        const m = normalized.match(
          /^функция\s+([\u0400-\u04FF\w]+)\s*\(\s*([^)]*)\s*\)\s*$/,
        );
        if (!m)
          throw new SyntaxError_(
            `Ошибка в объявлении функции: "${line}"`,
            lineNum,
          );

        const name = m[1];
        const params = m[2]
          .split(",")
          .map((p) => p.trim())
          .filter(Boolean);

        // ✅ Двойное объявление функции
        if (declaredFuncs.has(name))
          throw new SemanticError(`Функция "${name}" уже объявлена`, lineNum);

        declaredFuncs.set(name, { params, hasReturn: false });
        currentFunc = name;
        params.forEach((p) => declaredVars.add(p));
        ast.push({ type: "func", name, params });

        // ════════════════════════════════════════════════════════════════
      } else if (type === "RETURN") {
        if (!currentFunc)
          throw new SemanticError("вернуть вне функции", lineNum);

        const value = line.replace(/^вернуть\s+/, "").trim();
        if (!value) throw new SyntaxError_("Пустой вернуть в функции", lineNum);
        if (/[+\-*\/]\s*$/.test(value))
          throw new SyntaxError_(
            `Неполное выражение в вернуть: "${line}"`,
            lineNum,
          );
        if (hasUnmatchedQuotes(value))
          throw new SyntaxError_(
            `Незакрытая кавычка в вернуть: "${value}"`,
            lineNum,
          );

        checkDivisionByZero(value, lineNum);
        checkVarsInExpr(value, lineNum);
        declaredFuncs.get(currentFunc).hasReturn = true;
        ast.push({ type: "return", value });

        // ════════════════════════════════════════════════════════════════
      } else if (type === "END") {
        if (currentFunc) {
          const func = declaredFuncs.get(currentFunc);
          if (!func.hasReturn)
            throw new SemanticError(
              `Функция "${currentFunc}" должна содержать вернуть`,
              lineNum,
            );
          func.params.forEach((p) => declaredVars.delete(p));
          currentFunc = null;
          hasElse.pop();
        } else {
          // ✅ Лишний конец
          if (blockDepth <= 0)
            throw new SyntaxError_(
              `Лишний "конец" — нет открытого блока`,
              lineNum,
            );
          blockDepth--;
          hasElse.pop();
        }
        ast.push({ type: "end" });

        // ════════════════════════════════════════════════════════════════
      } else if (type === "IF") {
        const m = line.match(/если\s*\((.*)\)\s*то/);
        if (!m) throw new SyntaxError_(`Ошибка в если: "${line}"`, lineNum);

        // Открываем блок ДО проверок — иначе/конец не дадут каскадных ошибок
        blockDepth++;
        hasElse.push(false);
        ast.push({ type: "if", condition: m[1] });
        validateCondition(m[1], lineNum);
        checkVarsInExpr(m[1], lineNum);

        // ════════════════════════════════════════════════════════════════
      } else if (type === "ELSE") {
        // ✅ иначе без если
        if (blockDepth <= 0 || hasElse.length === 0)
          throw new SyntaxError_(`"иначе" без предшествующего "если"`, lineNum);

        // ✅ Два иначе подряд
        if (hasElse[hasElse.length - 1])
          throw new SyntaxError_(
            `Повторный "иначе" в одном блоке если`,
            lineNum,
          );

        hasElse[hasElse.length - 1] = true;
        ast.push({ type: "else" });

        // ════════════════════════════════════════════════════════════════
      } else if (type === "FOR") {
        const m = line.match(
          /цикл от ([\u0400-\u04FF\w]+)\s*=\s*(\d+)\s*до\s*(\d+)/,
        );
        if (!m) throw new SyntaxError_(`Ошибка в цикл от: "${line}"`, lineNum);

        // ✅ from > to
        if (parseInt(m[2]) > parseInt(m[3])) {
          throw new SemanticError(
            `цикл от: начало (${m[2]}) больше конца (${m[3]})`,
            lineNum,
          );
        }

        declaredVars.add(m[1]);
        blockDepth++;
        hasElse.push(false);
        ast.push({ type: "for", v: m[1], from: m[2], to: m[3] });

        // ════════════════════════════════════════════════════════════════
      } else if (type === "WHILE") {
        const m = line.match(/цикл пока\s*\((.*)\)/);
        if (!m)
          throw new SyntaxError_(`Ошибка в цикл пока: "${line}"`, lineNum);

        // Открываем блок ДО проверок
        blockDepth++;
        hasElse.push(false);
        ast.push({ type: "while", condition: m[1] });
        validateCondition(m[1], lineNum);
        checkVarsInExpr(m[1], lineNum);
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
