// Downloads the yt-dlp binary into ./bin at build time, so it doesn't have to live in git.
// Skipped when yt-dlp is already installed on the system (e.g. the Docker image) or already downloaded.
// Never fails the build: the bot falls back to ytdl-core if yt-dlp is missing.
import { execSync } from "node:child_process";
import { existsSync, mkdirSync, chmodSync, createWriteStream } from "node:fs";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const binDir = path.join(root, "bin");
const target = path.join(binDir, "yt-dlp");
const URL = "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp";

try {
  if (existsSync(target)) { console.log("[yt-dlp] already present, skipping"); process.exit(0); }
  try { execSync("yt-dlp --version", { stdio: "ignore" }); console.log("[yt-dlp] found on PATH, skipping"); process.exit(0); } catch {}

  mkdirSync(binDir, { recursive: true });
  const res = await fetch(URL, { redirect: "follow" });
  if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
  await pipeline(Readable.fromWeb(res.body), createWriteStream(target));
  chmodSync(target, 0o755);
  console.log("[yt-dlp] downloaded to", target);
} catch (err) {
  console.warn("[yt-dlp] download skipped:", err?.message ?? err, "- YouTube downloads will use the ytdl-core fallback.");
}
