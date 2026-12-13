import { z } from "zod"

/**
 * Validates required environment variables at module load. Throwing here
 * fails the build (or boot) loudly instead of producing weird runtime
 * errors deep in the request lifecycle.
 *
 * Optional vars get sensible defaults or are explicitly typed nullable.
 */
const schema = z.object({
  // Database
  DATABASE_URL: z.string().url("DATABASE_URL must be a Postgres URL"),
  DIRECT_URL: z.string().url("DIRECT_URL must be a non-pooled Postgres URL"),

  // NextAuth
  AUTH_SECRET: z
    .string()
    .min(16, "AUTH_SECRET must be ≥16 chars. Generate with `openssl rand -base64 32`."),
  AUTH_URL: z.string().url().optional(),

  // Pusher (all-or-nothing; either set everything or leave them all empty)
  PUSHER_APP_ID: z.string().optional().default(""),
  PUSHER_KEY: z.string().optional().default(""),
  PUSHER_SECRET: z.string().optional().default(""),
  PUSHER_CLUSTER: z.string().optional().default(""),
  NEXT_PUBLIC_PUSHER_KEY: z.string().optional().default(""),
  NEXT_PUBLIC_PUSHER_CLUSTER: z.string().optional().default(""),

  // Vercel Cron Bearer token (set automatically by Vercel; optional locally)
  CRON_SECRET: z.string().optional(),

  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
})

const parsed = schema.safeParse(process.env)
if (!parsed.success) {
  // In production, fail loud. In dev, log a clear summary and keep going so
  // a developer can iterate without a full crash on a missing optional.
  const issues = parsed.error.issues
    .map((i) => `  - ${i.path.join(".")}: ${i.message}`)
    .join("\n")
  const msg = `Invalid environment variables:\n${issues}`
  if (process.env.NODE_ENV === "production") {
    throw new Error(msg)
  }
  console.warn(`⚠️  ${msg}`)
}

export const env = parsed.success ? parsed.data : (process.env as unknown as z.infer<typeof schema>)

export const isPusherConfigured =
  !!env.PUSHER_APP_ID &&
  !!env.PUSHER_KEY &&
  !!env.PUSHER_SECRET &&
  !!env.PUSHER_CLUSTER
