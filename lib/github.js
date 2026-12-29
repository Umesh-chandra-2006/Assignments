import { AppError } from "./errors.js";

const MAX_FILE_BYTES = 40 * 1024;
const MAX_FILES = 4;

// Only these extensions count as source code. This also rules out binaries,
// lockfiles, images and documentation.
const SOURCE_EXTENSIONS = new Set([
  "js", "jsx", "mjs", "cjs", "ts", "tsx", "vue", "svelte", "py", "java", "kt",
  "go", "rs", "rb", "php", "cs", "c", "h", "cpp", "hpp", "swift", "dart",
]);

const SKIPPED_FOLDERS = new Set([
  "node_modules", "vendor", "venv", ".venv", "site-packages", "__pycache__",
  "dist", "build", "out", "target", "bin", "obj", "coverage", ".next",
  "test", "tests", "__tests__", "spec",
]);

export function parseRepoUrl(input) {
  const text = typeof input === "string" ? input.trim() : "";
  const match = text.match(
    /^https?:\/\/(?:www\.)?github\.com\/([a-z\d](?:[a-z\d-]{0,38}))\/([\w.-]{1,100}?)(?:\.git)?\/?$/i
  );
  if (!match || match[2] === "." || match[2] === "..") {
    throw new AppError(400, "Enter a URL like https://github.com/owner/repo");
  }
  return { owner: match[1], repo: match[2] };
}

export function isSourceFile(file) {
  if (file.type !== "blob" || !file.size || file.size > MAX_FILE_BYTES) return false;

  const parts = file.path.toLowerCase().split("/");
  const name = parts.pop();
  if (parts.some((folder) => SKIPPED_FOLDERS.has(folder))) return false;
  if (/\.min\.|\.bundle\.|\.d\.ts$/.test(name)) return false;

  return name.includes(".") && SOURCE_EXTENSIONS.has(name.split(".").pop());
}

// A simple guess at importance: bigger files, entry points and main source
// folders score higher; tests, config and deeply nested files score lower.
export function scoreFile(file) {
  const path = file.path.toLowerCase();
  let score = Math.min(file.size, 12000) / 1000;
  if (/(^|\/)(src|lib|app|api|server)\//.test(path)) score += 3;
  if (/(^|\/)(index|main|app|server)\.\w+$/.test(path)) score += 3;
  if (/test|spec|mock|config|example|stories|migrations/.test(path)) score -= 20;
  return score - path.split("/").length;
}

async function fetchTree(owner, repo) {
  const headers = { accept: "application/vnd.github+json", "user-agent": "defend-your-code" };
  if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

  // HEAD means the latest commit on the default branch.
  const url = `https://api.github.com/repos/${owner}/${repo}/git/trees/HEAD?recursive=1`;
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(15000) });

  if (response.ok) return (await response.json()).tree;
  if (response.status === 404) {
    throw new AppError(404, "Repo not found. It may be private, deleted or misspelled.");
  }
  if (response.status === 409) throw new AppError(422, "This repo is empty.");
  if (response.status === 403 || response.status === 429) {
    throw new AppError(429, "GitHub's request limit was reached. Please try again later.");
  }
  throw new AppError(502, `GitHub returned an error (${response.status}). Please try again.`);
}

async function fetchFile(owner, repo, path) {
  const safePath = path.split("/").map(encodeURIComponent).join("/");
  const url = `https://raw.githubusercontent.com/${owner}/${repo}/HEAD/${safePath}`;
  const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!response.ok) return null;
  const content = (await response.text()).replace(/\r\n/g, "\n");
  return { path, content };
}

// Minified files do not always say so in their name, but their lines are huge.
function looksMinified(content) {
  return content.split("\n").some((line) => line.length > 1000);
}

export async function loadRepoFiles(repoUrl) {
  const { owner, repo } = parseRepoUrl(repoUrl);
  const tree = await fetchTree(owner, repo);

  // Download two spares in case some turn out to be minified.
  const candidates = tree
    .filter(isSourceFile)
    .sort((a, b) => scoreFile(b) - scoreFile(a))
    .slice(0, MAX_FILES + 2);
  const downloads = await Promise.all(candidates.map((file) => fetchFile(owner, repo, file.path)));
  const files = downloads
    .filter((file) => file && file.content.trim() && !looksMinified(file.content))
    .slice(0, MAX_FILES);

  if (files.length === 0) {
    throw new AppError(422, "No suitable source files found in this repo (each must be under 40 KB).");
  }

  // The README and file list say what the project is for (used by Built with AI).
  const paths = tree.filter((item) => item.type === "blob").map((item) => item.path);
  const readmePath = paths.find((path) => /^readme(\.\w+)?$/i.test(path));
  const readme = readmePath ? await fetchFile(owner, repo, readmePath) : null;
  return { name: `${owner}/${repo}`, files, paths, readme }; // readme is null if there is none
}
