// Compare lines without caring about indentation or spacing.
function normalise(line) {
  return line.trim().replace(/\s+/g, " ");
}

// Find a snippet in a file. Returns its 1-based line numbers and the real text
// from the file. Returns null if it is missing, or appears more than once,
// because then we cannot know which lines the question is about.
// partOfLine is for READMEs, where one line can be a whole paragraph.
export function findSnippet(content, snippet, partOfLine = false) {
  const fileLines = content.split("\n");
  const wanted = snippet.trim().split("\n").map(normalise);
  if (wanted.join("") === "") return null;

  const sameLine = (line, fileLine) => line === fileLine || (partOfLine && line !== "" && fileLine.includes(line));
  const matches = [];
  for (let start = 0; start + wanted.length <= fileLines.length; start++) {
    if (wanted.every((line, i) => sameLine(line, normalise(fileLines[start + i])))) {
      matches.push(start);
    }
  }
  if (matches.length !== 1) return null;

  const start = matches[0];
  const end = start + wanted.length;
  return { startLine: start + 1, endLine: end, snippet: fileLines.slice(start, end).join("\n") };
}
