/**
 * Interactive CLI: create a new user (typically the first admin).
 * Run with: pnpm create-admin
 */
import { createInterface, Interface } from "node:readline/promises"
import { hash } from "@node-rs/argon2"
import { PrismaClient } from "@prisma/client"

const VALID_ROLES = ["SUPER_ADMIN", "ADMIN", "MANAGER", "SUPERVISOR", "FINANCE", "EXECUTIVE"] as const
type Role = (typeof VALID_ROLES)[number]

const CTRL_C = ""
const BACKSPACE = ""

const prisma = new PrismaClient()

function readSecret(prompt: string): Promise<string> {
  return new Promise((resolve) => {
    const stdin = process.stdin
    const stdout = process.stdout
    stdout.write(prompt)
    stdin.setRawMode(true)
    stdin.resume()
    stdin.setEncoding("utf8")
    let value = ""
    const onData = (key: string) => {
      if (key === "\n" || key === "\r") {
        stdin.setRawMode(false)
        stdin.pause()
        stdin.removeListener("data", onData)
        stdout.write("\n")
        resolve(value)
      } else if (key === CTRL_C) {
        stdout.write("\n")
        process.exit(130)
      } else if (key === BACKSPACE) {
        if (value.length > 0) {
          value = value.slice(0, -1)
          stdout.write("\b \b")
        }
      } else {
        value += key
        stdout.write("*")
      }
    }
    stdin.on("data", onData)
  })
}

async function main() {
  const rl: Interface = createInterface({ input: process.stdin, output: process.stdout })

  console.log("\n— DualLogin: create user —\n")

  const username = (await rl.question("Username: ")).trim().toLowerCase()
  if (!username) throw new Error("Username is required")

  const existing = await prisma.user.findUnique({ where: { username } })
  if (existing) throw new Error(`User '${username}' already exists`)

  rl.pause() // hand stdin to readSecret
  const password = await readSecret("Password: ")
  if (password.length < 6) throw new Error("Password must be at least 6 characters")

  const pincode = await readSecret("4-digit PIN: ")
  if (!/^\d{4}$/.test(pincode)) throw new Error("PIN must be exactly 4 digits")

  rl.resume()
  const roleInput = (await rl.question(`Role [${VALID_ROLES.join(" / ")}]: `))
    .trim()
    .toUpperCase()
  if (!VALID_ROLES.includes(roleInput as Role)) {
    throw new Error(`Role must be one of: ${VALID_ROLES.join(", ")}`)
  }
  const role = roleInput as Role

  const shift = (await rl.question("Shift (optional, e.g. morning/night): ")).trim() || null

  rl.close()

  const passwordHash = await hash(password)
  const pincodeHash = await hash(pincode)

  const user = await prisma.user.create({
    data: {
      username,
      passwordHash,
      pincodeHash,
      role,
      shift,
    },
  })

  console.log(`\n✓ Created user ${user.username} (${user.role}) — id: ${user.id}\n`)
}

main()
  .catch((err) => {
    console.error(`\n✗ ${err instanceof Error ? err.message : String(err)}\n`)
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
