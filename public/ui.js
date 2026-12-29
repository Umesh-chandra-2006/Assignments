// Helpers that build page elements.

// textContent never runs HTML, so repo text and transcripts are safe to show.
export function element(tag, text = "", className = "") {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = className;
  return node;
}

// Show a whole file with line numbers, highlighting the question's lines.
export function renderCode(container, file, question) {
  const rows = file.content.split("\n").map((line, index) => {
    const number = index + 1;
    const isCurrent = number >= question.startLine && number <= question.endLine;
    const row = element("div", "", isCurrent ? "line current" : "line");
    row.append(element("span", String(number), "line-number"), element("code", line));
    return row;
  });
  container.replaceChildren(...rows);

  // Scroll the code box only, not the page, leaving a few lines above.
  const firstRow = rows[question.startLine - 1];
  container.scrollTop = firstRow.offsetTop - 80;
}
