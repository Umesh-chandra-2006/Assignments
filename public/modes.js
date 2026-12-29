// What the page shows for each examiner. Their instructions are in lib/modes.js,
// and the colours are in style.css under body[data-mode].
export const MODES = {
  viva: {
    name: "Viva",
    tagline: "The classic oral exam. Why is it there, and what breaks without it?",
    example: "What breaks if this timer is never cleared?",
  },
  warmup: {
    name: "Warm-up",
    tagline: "Easy questions, a friendly examiner and twice as long to think.",
    example: "What is this part of your code for?",
    silenceMs: 8000,
  },
  roaster: {
    name: "Roaster",
    tagline: "Same fair grading. Far less mercy for your code.",
    example: "An empty catch block, how brave. What happens when the save fails?",
  },
  highlevel: {
    name: "High-level defence",
    tagline: "A senior engineer wants trade-offs and failure cases. Stricter pass mark.",
    example: "Why keep this in memory, and what happens with ten servers?",
  },
  aibuilt: {
    name: "Built with AI",
    tagline: "AI typed it, you directed it. Only decisions and trade-offs, no code trivia.",
    hideCode: true, // shown only if the student asks for it
    example: "Why no database here, and what did that choice cost your users?",
  },
};

// The sample's questions were written in advance, so only the tone can change.
export const SAMPLE_MODES = ["viva", "roaster"];
