// Turns exam results into words and Markdown. No page access, so it is easy to test.
import { MODES } from "./modes.js";

const LABELS = {
  defended: "Defended",
  partial: "Partly defended",
  not_defended: "Not defended",
};

// The CSS class and label for an answer. An API failure is never shown as wrong.
export function describeAnswer(answer) {
  if (answer.needsGrading) return { style: "ungraded", label: "Not graded yet" };
  if (!answer.result) return { style: "ungraded", label: "Skipped" };
  return { style: answer.result.verdict, label: LABELS[answer.result.verdict] };
}

export function verdictLabel(verdict) {
  return LABELS[verdict];
}

export function scoreText(answers) {
  const waiting = answers.filter((answer) => answer.needsGrading).length;
  const skipped = answers.filter((answer) => !answer.needsGrading && !answer.result).length;
  const defended = answers.filter((answer) => !answer.needsGrading && answer.result?.verdict === "defended").length;

  let text = `${defended} of ${answers.length - waiting} defended`;
  if (skipped) text += `, ${skipped} skipped`;
  if (waiting) text += `. ${waiting} not graded yet, so not counted`;
  return text;
}

// Keep untrusted text on quoted lines so it cannot add headings to the report.
function quote(text) {
  return text.split("\n").map((line) => `> ${line.replace(/[<>`#*_[\]]/g, "\\$&")}`).join("\n");
}

// A code block whose fence is longer than any run of backticks inside it.
function codeBlock(code) {
  const longest = Math.max(2, ...(code.match(/`+/g) || []).map((run) => run.length));
  const fence = "`".repeat(longest + 1);
  return `${fence}\n${code}\n${fence}`;
}

const list = (items) => (items.length ? items.map((item) => `- ${quote(item).slice(2)}`).join("\n") : "- None");

export function buildReport(exam, answers, sampleNote) {
  const parts = [`# Defend Your Code: ${exam.repo}`, `Examiner: ${MODES[exam.mode].name}`];
  if (sampleNote) parts.push(`**${sampleNote}**`);
  parts.push(`**${scoreText(answers)}.** This covers only the questions asked, not the whole repo.`);

  exam.questions.forEach((question, i) => {
    const answer = answers[i];
    parts.push(
      `## ${question.id}. ${describeAnswer(answer).label}`,
      `File: \`${question.file.replace(/`/g, "")}\`, lines ${question.startLine}-${question.endLine}`,
      codeBlock(question.snippet),
      "**Question**", quote(question.question),
      "**Answer**", quote(answer.transcript || "(no answer)")
    );
    if (answer.followUp) {
      parts.push("**Follow-up**", quote(answer.followUp.question), "**Answer**", quote(answer.followUp.transcript || "(skipped)"));
    }
    if (answer.result && !answer.needsGrading) {
      parts.push(
        "**Reason**", quote(answer.result.reason),
        "**Points covered**", list(answer.result.pointsCovered),
        "**Points missed**", list(answer.result.pointsMissed)
      );
      const { alternative } = answer.result;
      if (alternative) {
        parts.push("**Correct point we didn't expect**", quote(alternative.claim), codeBlock(alternative.codeQuote));
      }
    }
    if (answer.appeal) {
      parts.push("**Regraded after an appeal**", quote(answer.appeal.text),
        `Before: ${verdictLabel(answer.appeal.oldVerdict)}. After: ${verdictLabel(answer.result.verdict)}.`);
    }
    parts.push("**About this code**", quote(question.explanation));
  });
  return `${parts.join("\n\n")}\n`;
}
