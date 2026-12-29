import { AppError } from "./errors.js";

// Counts recent requests per visitor in this server's memory. This only slows
// down casual abuse: Vercel may run several copies of the server, each with its
// own count, and the counts disappear when a copy restarts.
const WINDOW_MS = 10 * 60 * 1000;
const MAX_VISITORS = 5000;
const recent = new Map(); // "route visitor" -> times of recent requests

export function checkRateLimit(req, route, maxRequests, now = Date.now()) {
  // Vercel sets x-real-ip itself. On your own computer there is only the socket.
  const visitor = req.headers?.["x-real-ip"] || req.socket?.remoteAddress || "unknown";
  const key = `${route} ${visitor}`;
  const times = (recent.get(key) || []).filter((time) => now - time < WINDOW_MS);

  if (times.length >= maxRequests) {
    const minutes = Math.ceil((times[0] + WINDOW_MS - now) / 60000);
    throw new AppError(429, `Too many requests. Please try again in ${minutes} min.`);
  }
  if (recent.size >= MAX_VISITORS) recent.clear(); // keeps memory use small
  recent.set(key, [...times, now]);
}
