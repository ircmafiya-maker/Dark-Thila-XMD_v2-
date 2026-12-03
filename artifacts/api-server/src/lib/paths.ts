import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";

// The server is always run from the esbuild bundle (dist/index.mjs), so
// "one level up from this file" is the api-server package root.
const here = path.dirname(fileURLToPath(import.meta.url));

export const PACKAGE_ROOT = path.resolve(here, "..");

/** WhatsApp auth state, per-session meta and the file-based user store live here. */
export const SESSIONS_DIR = process.env.SESSIONS_DIR
  ? path.resolve(process.env.SESSIONS_DIR)
  : path.join(PACKAGE_ROOT, "sessions");

export const ASSETS_DIR = path.join(PACKAGE_ROOT, "assets");

fs.mkdirSync(SESSIONS_DIR, { recursive: true });
