// ===== UI =====
document.addEventListener("DOMContentLoaded", () => {
  const select = document.getElementById("lang");
  const inputArea = document.getElementById("input");
  const outputArea = document.getElementById("output");
  const translateBtn = document.getElementById("translate");
  const copyBtn = document.getElementById("copy");
  const inputLines = document.getElementById("input-lines");
  const outputLines = document.getElementById("output-lines");

  function updateLineNumbers(textarea, linesDiv) {
    const count = textarea.value.split("\n").length;
    linesDiv.innerHTML = Array.from(
      { length: count },
      (_, i) => `<span>${i + 1}</span>`,
    ).join("");
  }

  function syncScroll(textarea, linesDiv) {
    linesDiv.scrollTop = textarea.scrollTop;
  }

  // обновляем номера при вводе
  inputArea.addEventListener("input", () => {
    updateLineNumbers(inputArea, inputLines);
  });

  inputArea.addEventListener("scroll", () => {
    syncScroll(inputArea, inputLines);
  });

  outputArea.addEventListener("scroll", () => {
    syncScroll(outputArea, outputLines);
  });

  translateBtn.addEventListener("click", () => {
    try {
      outputArea.value = translate(inputArea.value, select.value);
    } catch (e) {
      outputArea.value = `❌ ${e.name}\n${e.message}`;
    }
    updateLineNumbers(outputArea, outputLines);
  });

  copyBtn.addEventListener("click", () => {
    navigator.clipboard.writeText(outputArea.value);
  });

  // начальное состояние
  updateLineNumbers(inputArea, inputLines);
  updateLineNumbers(outputArea, outputLines);
});
