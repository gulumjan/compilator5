function generateJava(ast) {
  let code = `public class Main {\n  public static void main(String[] args) {\n`;

  let indent = 2;
  const tab = () => "  ".repeat(indent);
  let inMain = true;

  for (let node of ast) {
    if (node.type === "var") {
      code += `${tab()}int ${node.name} = ${node.value};\n`;
    } else if (node.type === "print") {
      code += `${tab()}System.out.println(${node.value});\n`;
    } else if (node.type === "call") {
      code += `${tab()}${node.name}(${node.args});\n`;
    } else if (node.type === "if") {
      code += `${tab()}if (${node.condition}) {\n`;
      indent++;
    } else if (node.type === "else") {
      indent--;
      code += `${tab()}} else {\n`;
      indent++;
    } else if (node.type === "end") {
      indent--;
      code += `${tab()}}\n`;
    } else if (node.type === "for") {
      code += `${tab()}for (int ${node.v} = ${node.from}; ${node.v} <= ${node.to}; ${node.v}++) {\n`;
      indent++;
    } else if (node.type === "while") {
      code += `${tab()}while (${node.condition}) {\n`;
      indent++;
    } else if (node.type === "func") {
      if (inMain) {
        code += `  }\n\n`;
        inMain = false;
      }
      code += `  public static int ${node.name}(${node.params.map((p) => "int " + p).join(", ")}) {\n`;
      indent = 2;
    } else if (node.type === "return") {
      code += `${tab()}return ${node.value};\n`;
    }
  }

  if (inMain) code += `  }\n`;
  code += `}\n`;

  return code;
}
