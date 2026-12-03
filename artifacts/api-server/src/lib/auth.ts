import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import type { Request, Response, NextFunction } from "express";
import { SESSIONS_DIR } from "./paths.js";

/**
 * JWT secret resolution (no hard-coded fallback):
 *   1. JWT_SECRET env var (recommended)
 *   2. a random secret generated once and stored in sessions/.jwt-secret
 *      (dashboard logins survive restarts as long as the disk does)
 */
const resolveJwtSecret = (): string => {
  const fromEnv = process.env.JWT_SECRET?.trim();
  if (fromEnv) return fromEnv;

  const file = path.join(SESSIONS_DIR, ".jwt-secret");
  try {
    const existing = fs.readFileSync(file, "utf-8").trim();
    if (existing) return existing;
  } catch { /* not created yet */ }

  const generated = crypto.randomBytes(48).toString("hex");
  try { fs.writeFileSync(file, generated, { mode: 0o600 }); } catch { /* read-only fs: in-memory only */ }
  console.warn("[auth] JWT_SECRET is not set — using a generated secret. Set JWT_SECRET in your environment.");
  return generated;
};

const JWT_SECRET = resolveJwtSecret();
const JWT_EXPIRES = "7d";

export interface User {
  id: string;
  username: string;
  email: string;
  passwordHash: string;
  role: "admin" | "user";
  createdAt: string;
}

export const hashPassword = (pw: string): Promise<string> => bcrypt.hash(pw, 10);
export const checkPassword = (pw: string, hash: string): Promise<boolean> => bcrypt.compare(pw, hash);

export const signToken = (user: Omit<User, "passwordHash">) =>
  jwt.sign({ id: user.id, username: user.username, role: user.role }, JWT_SECRET, { expiresIn: JWT_EXPIRES });

export const verifyToken = (token: string): Omit<User, "passwordHash"> | null => {
  try { return jwt.verify(token, JWT_SECRET) as Omit<User, "passwordHash">; }
  catch { return null; }
};

export interface AuthRequest extends Request {
  user?: Omit<User, "passwordHash">;
}

const extractToken = (req: Request): string | undefined =>
  req.headers.authorization?.replace(/^Bearer\s+/i, "") || (req.cookies as any)?.token;

export const requireAuth = (req: AuthRequest, res: Response, next: NextFunction): void => {
  const token = extractToken(req);
  if (!token) { res.status(401).json({ error: "Not authenticated" }); return; }
  const user = verifyToken(token);
  if (!user) { res.status(401).json({ error: "Invalid or expired token" }); return; }
  req.user = user;
  next();
};

export const requireAdmin = (req: AuthRequest, res: Response, next: NextFunction): void => {
  requireAuth(req, res, () => {
    if (req.user?.role !== "admin") { res.status(403).json({ error: "Admin access required" }); return; }
    next();
  });
};

// ── Tiny in-memory rate limiter (per IP) for login / register ────────────────
const hits = new Map<string, { count: number; reset: number }>();

export const rateLimit = (max: number, windowMs: number) =>
  (req: Request, res: Response, next: NextFunction): void => {
    const key = `${req.path}:${req.ip}`;
    const now = Date.now();
    const entry = hits.get(key);
    if (!entry || entry.reset < now) {
      hits.set(key, { count: 1, reset: now + windowMs });
      next();
      return;
    }
    if (++entry.count > max) {
      res.status(429).json({ error: "Too many attempts. Try again later." });
      return;
    }
    next();
  };

setInterval(() => {
  const now = Date.now();
  for (const [k, v] of hits) if (v.reset < now) hits.delete(k);
}, 10 * 60 * 1000).unref();
