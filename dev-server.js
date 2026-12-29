// Local development only. Vercel does this job in production.
import http from "node:http";
import path from "node:path";
import { readFile } from "node:fs/promises";

const PORT = 3000;
const PUBLIC = path.resolve("public");
const API_ROUTES = ["questions", "grade"];
const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json" };

async function readBody(req) {
  let body = "";
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 100000) throw new Error("Body too large"); // Vercel has its own limit
  }
  return body ? JSON.parse(body) : {};
}

async function serveApi(name, req, res) {
  // Vercel adds these helpers to req and res, so we add them here too.
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (data) => {
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify(data));
  };
  try {
    req.body = await readBody(req);
  } catch {
    return res.status(400).json({ error: "The request body is too large or not valid JSON." });
  }
  const { default: handler } = await import(`./api/${name}.js`);
  await handler(req, res);
}

async function serveFile(pathname, res) {
  const file = path.join(PUBLIC, pathname === "/" ? "index.html" : pathname);
  try {
    if (!file.startsWith(PUBLIC + path.sep)) throw new Error("Outside public folder");
    const content = await readFile(file);
    res.writeHead(200, { "content-type": `${TYPES[path.extname(file)] || "text/plain"}; charset=utf-8` });
    res.end(content);
  } catch {
    res.writeHead(404).end("Not found");
  }
}

http.createServer((req, res) => {
  const { pathname } = new URL(req.url, "http://localhost");
  const apiName = API_ROUTES.find((name) => pathname === `/api/${name}`);
  return apiName ? serveApi(apiName, req, res) : serveFile(pathname, res);
}).listen(PORT, "127.0.0.1", () => console.log(`Open http://localhost:${PORT}`));
