import { AppError } from "./errors.js";

// How each examiner asks and speaks. Names and colours for the page are in
// public/modes.js. "strict" is the only setting that changes the verdict rule.
const MODES = {
  viva: {
    questions: `- At least 4 of the 5 questions must ask "why", "what breaks if" or "what happens when".
- Mix easy, medium and hard questions.`,
    tone: "Be neutral and direct, like a university examiner.",
  },
  warmup: {
    questions: `- Ask easy questions about one idea each: what a part is for, or what happens when it runs. Difficulty is always "easy".
- Choose the main path through the code, not edge cases.
- Expected points are basic ideas a beginner who wrote this code would know.`,
    tone: "Be warm and encouraging. Mention something they got right before what is missing.",
  },
  roaster: {
    questions: `- At least 4 of the 5 questions must ask "why", "what breaks if" or "what happens when".
- Phrase each question with a short, witty tease about the code, then the real question. The question itself must stay clear and fair.
- Only tease the code. Never joke about the student, their skill, English, accent, background or looks. No swearing.`,
    tone: "Be a witty roaster. Tease the code or the answer in a few words, but still say plainly what was right or missing. Never joke about the student as a person, their English, accent, background or looks. No swearing. Words that look misheard are the microphone's fault, so never tease those.",
  },
  highlevel: {
    questions: `- Ask hard, senior-level questions: why this design and not another, what fails under heavy load or partial failure, what the trade-off costs, how it would have to change to grow.
- Tie each question to a real choice visible in the snippet. Difficulty is always "hard".
- Expected points are the 2 or 3 things a strong senior engineer would insist on.`,
    tone: "Be a demanding senior engineer. Be precise about what was missing.",
    strict: true,
  },
  aibuilt: {
    questions: `- The student built this with AI tools. They directed the work but may not have typed the code, so test their decisions, not their memory of the code.
- Ask only about product and engineering decisions: why this approach, what was given up, what else was possible, what it means for users, cost, privacy, reliability or maintenance, and when it would be the wrong choice.
- Never ask how lines work, what a function returns, or about syntax, variables, functions or language features.
  Good: "Why limit how many jobs run at once instead of letting them all go, and who pays for that choice?"
  Good: "You keep everything in memory. When would that be the wrong choice?"
  Bad: "Why is a microtask used when the limit changes?" Only someone who read the lines could answer.
- Write one question on each of these, in this order, then find the lines that show it:
  1. The approach: why solve the problem this way, and what other way was possible?
  2. The user: what does a choice here give people, and what does it cost them?
  3. Failure: what should people experience when something goes wrong, and why was that chosen?
  4. Growth: when would this approach stop being good enough, and what would replace it?
  5. Upkeep: what does a choice here make harder for whoever maintains, secures or pays for this?
- Before keeping a question, check that a product manager could understand every word. If not, rewrite it.
- Use plain language. Someone who planned the project but never read the file closely must be able to answer.
- The snippet is the place in the code where the decision shows. Expected points are reasons and trade-offs, never code details.`,
    tone: "Be a thoughtful product-minded reviewer. Talk about decisions and trade-offs, never about code details. Using AI is fine and must never be criticised.",
    noCodeNames: true, // api/questions.js drops questions that name code
    grading: `The student directed AI tools, so grade their reasoning about the decision, not their knowledge of the code. Decisions can have several good justifications: a sound reason or trade-off that fits this code counts as "correct_new" even if the expected points say something else. "The AI chose it" without a reason explains nothing.`,
  },
};

export function getMode(id = "viva") {
  if (!Object.hasOwn(MODES, id)) throw new AppError(400, "Unknown exam mode.");
  return MODES[id];
}

export const MODE_IDS = Object.keys(MODES);
