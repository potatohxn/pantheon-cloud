"use client"

import {
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react"
import { useRouter } from "next/navigation"
import { signIn } from "next-auth/react"
import { motion } from "framer-motion"
import { Eye, EyeOff, Loader2, LockKeyhole, UserRound } from "lucide-react"
import { toast } from "sonner"
import { SilverButton } from "@/components/design/surface"
import { useC } from "@/lib/design/palette"
import { Input } from "./input"

export function AuthPage({ reason }: { reason?: string } = {}) {
  const router = useRouter()
  const C = useC()
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [pinCode, setPinCode] = useState(["", "", "", ""])
  const [showPinCode, setShowPinCode] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [quoteIndex, setQuoteIndex] = useState(0)

  const isFormValid = useMemo(() => {
    const pinComplete = pinCode.every((digit) => /^\d$/.test(digit))
    return username.trim().length > 0 && password.length > 0 && pinComplete
  }, [password, pinCode, username])

  const handlePinChange = (index: number, raw: string) => {
    const digit = raw.replace(/\D/g, "").slice(0, 1)
    setPinCode((prev) => {
      const next = [...prev]
      next[index] = digit
      return next
    })
    if (digit && index < 3) {
      document.getElementById(`pin-${index + 1}`)?.focus()
    }
  }

  const handlePinKeyDown = (
    index: number,
    event: KeyboardEvent<HTMLInputElement>,
  ) => {
    if (event.key === "Backspace" && !pinCode[index] && index > 0) {
      document.getElementById(`pin-${index - 1}`)?.focus()
    }
  }

  const handleSubmit = useCallback(
    async (event: FormEvent) => {
      event.preventDefault()
      if (!isFormValid || isSubmitting) return

      setIsSubmitting(true)
      try {
        const result = await signIn("credentials", {
          username: username.trim(),
          password,
          pincode: pinCode.join(""),
          redirect: false,
        })

        if (result?.error) {
          toast.error("Invalid username, password, or PIN")
          return
        }

        router.push("/dashboard")
        router.refresh()
      } catch {
        toast.error("Something went wrong. Try again.")
      } finally {
        setIsSubmitting(false)
      }
    },
    [isFormValid, isSubmitting, password, pinCode, router, username],
  )

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      setQuoteIndex(Math.floor(Math.random() * QUOTES.length))
    })
    const interval = window.setInterval(() => {
      setQuoteIndex((current) => (current + 1) % QUOTES.length)
    }, 9000)

    return () => {
      window.cancelAnimationFrame(frame)
      window.clearInterval(interval)
    }
  }, [])

  const quote = QUOTES[quoteIndex]

  return (
    <main
      className="relative min-h-screen lg:grid lg:grid-cols-2"
      style={{ background: C.page, color: C.ink }}
    >
      <section
        className="relative hidden min-h-screen overflow-hidden border-r p-10 lg:flex lg:flex-col"
        style={{
          background: C.sunken,
          borderColor: C.border,
        }}
      >
        <div
          className="absolute inset-0 z-10"
          style={{
            background: `linear-gradient(180deg, ${C.sunken}00 0%, ${C.sunken}66 55%, ${C.sunken} 100%)`,
          }}
        />
        <p className="relative z-20 text-xl font-semibold tracking-tight">
          DualLogin
        </p>
        <div className="relative z-20 mt-auto max-w-md">
          <motion.blockquote
            key={`${quote.author}-${quote.text}`}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: "easeOut" }}
            className="space-y-3"
          >
            <p className="text-2xl font-medium leading-9">
              &ldquo;{quote.text}&rdquo;
            </p>
            <footer className="text-sm" style={{ color: C.inkMuted }}>
              {quote.author}
            </footer>
          </motion.blockquote>
        </div>
        <div className="absolute inset-0">
          <FloatingPaths position={1} />
          <FloatingPaths position={-1} />
        </div>
      </section>

      <section className="relative flex min-h-screen flex-col justify-center p-4 sm:p-8">
        <div className="mx-auto w-full max-w-sm space-y-7">
          <p className="text-xl font-semibold tracking-tight lg:hidden">DualLogin</p>

          <div className="space-y-1">
            <h1 className="text-2xl font-semibold tracking-tight">Sign In</h1>
            <p className="text-sm" style={{ color: C.inkMuted }}>
              Use your staff credentials to continue.
            </p>
          </div>

          {reason === "disabled" && (
            <div
              className="rounded-md border px-3 py-2 text-sm"
              style={{ borderColor: C.border, background: C.sunken, color: C.ink }}
              role="alert"
            >
              Your account has been disabled. Contact an administrator.
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <AuthField label="Username">
              <div className="relative">
                <Input
                  id="username-input"
                  name="username"
                  type="text"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  placeholder="Username"
                  autoComplete="username"
                  disabled={isSubmitting}
                  required
                  className="h-11 ps-10"
                />
                <div
                  className="pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3"
                  style={{ color: C.inkSubtle }}
                >
                  <UserRound className="h-4 w-4" />
                </div>
              </div>
            </AuthField>

            <AuthField label="Password">
              <div className="relative">
                <Input
                  id="password-input"
                  name="password"
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Password"
                  autoComplete="current-password"
                  disabled={isSubmitting}
                  required
                  className="h-11 ps-10"
                />
                <div
                  className="pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3"
                  style={{ color: C.inkSubtle }}
                >
                  <LockKeyhole className="h-4 w-4" />
                </div>
              </div>
            </AuthField>

            <AuthField
              label={
                <span className="inline-flex items-center gap-1.5">
                  <span>PIN</span>
                  <button
                    type="button"
                    onClick={() => setShowPinCode((value) => !value)}
                    aria-label={showPinCode ? "Hide PIN" : "Show PIN"}
                    className="inline-flex h-5 w-5 items-center justify-center"
                    style={{ color: C.inkMuted }}
                  >
                    {showPinCode ? (
                      <EyeOff className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                  </button>
                </span>
              }
            >
              <div className="grid grid-cols-4 gap-3">
                {pinCode.map((digit, index) => (
                  <input
                    key={index}
                    id={`pin-${index}`}
                    type={showPinCode ? "text" : "password"}
                    inputMode="numeric"
                    pattern="\d*"
                    value={digit}
                    onChange={(event) => handlePinChange(index, event.target.value)}
                    onKeyDown={(event) => handlePinKeyDown(index, event)}
                    className="h-11 rounded-md border bg-background text-center text-base font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                    style={{ color: C.ink }}
                    maxLength={1}
                    disabled={isSubmitting}
                    autoComplete="off"
                  />
                ))}
              </div>
            </AuthField>

            <SilverButton
              type="submit"
              disabled={!isFormValid || isSubmitting}
              className="mt-2 h-11 w-full text-sm"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="me-2 h-4 w-4 animate-spin" />
                  Signing in
                </>
              ) : (
                "Login"
              )}
            </SilverButton>
          </form>
        </div>
      </section>
    </main>
  )
}

const QUOTES = [
  {
    text: "The future depends on what you do today.",
    author: "Mahatma Gandhi",
  },
  {
    text: "Well done is better than well said.",
    author: "Benjamin Franklin",
  },
  {
    text: "It always seems impossible until it is done.",
    author: "Nelson Mandela",
  },
  {
    text: "Action is the foundational key to all success.",
    author: "Pablo Picasso",
  },
  {
    text: "Great things are done by a series of small things brought together.",
    author: "Vincent van Gogh",
  },
  {
    text: "The secret of getting ahead is getting started.",
    author: "Mark Twain",
  },
  {
    text: "Either you run the day or the day runs you.",
    author: "Jim Rohn",
  },
  {
    text: "Quality is not an act, it is a habit.",
    author: "Aristotle",
  },
  {
    text: "The only place success comes before work is in the dictionary.",
    author: "Vince Lombardi",
  },
  {
    text: "Start where you are. Use what you have. Do what you can.",
    author: "Arthur Ashe",
  },
  {
    text: "The successful warrior is the average man, with laser-like focus.",
    author: "Bruce Lee",
  },
  {
    text: "What you do today can improve all your tomorrows.",
    author: "Ralph Marston",
  },
  {
    text: "Perseverance is failing 19 times and succeeding the 20th.",
    author: "Julie Andrews",
  },
  {
    text: "Energy and persistence conquer all things.",
    author: "Benjamin Franklin",
  },
  {
    text: "The harder I work, the luckier I get.",
    author: "Samuel Goldwyn",
  },
  {
    text: "If opportunity does not knock, build a door.",
    author: "Milton Berle",
  },
  {
    text: "Nothing will work unless you do.",
    author: "Maya Angelou",
  },
  {
    text: "Do what you can, with what you have, where you are.",
    author: "Theodore Roosevelt",
  },
  {
    text: "The best way out is always through.",
    author: "Robert Frost",
  },
  {
    text: "Success is the sum of small efforts, repeated day in and day out.",
    author: "Robert Collier",
  },
  {
    text: "If you can dream it, you can do it.",
    author: "Walt Disney",
  },
  {
    text: "A goal without a plan is just a wish.",
    author: "Antoine de Saint-Exupery",
  },
  {
    text: "Believe you can and you're halfway there.",
    author: "Theodore Roosevelt",
  },
  {
    text: "The way to get started is to quit talking and begin doing.",
    author: "Walt Disney",
  },
  {
    text: "Always do your best. What you plant now, you will harvest later.",
    author: "Og Mandino",
  },
  {
    text: "The only limit to our realization of tomorrow is our doubts of today.",
    author: "Franklin D. Roosevelt",
  },
  {
    text: "Don't watch the clock; do what it does. Keep going.",
    author: "Sam Levenson",
  },
  {
    text: "Act as if what you do makes a difference. It does.",
    author: "William James",
  },
  {
    text: "Difficulties strengthen the mind, as labor does the body.",
    author: "Seneca",
  },
  {
    text: "Opportunities don't happen. You create them.",
    author: "Chris Grosser",
  },
  {
    text: "A dream does not become reality through magic; it takes sweat, determination, and hard work.",
    author: "Colin Powell",
  },
  {
    text: "He who is not courageous enough to take risks will accomplish nothing in life.",
    author: "Muhammad Ali",
  },
  {
    text: "The difference between ordinary and extraordinary is that little extra.",
    author: "Jimmy Johnson",
  },
  {
    text: "Champions keep playing until they get it right.",
    author: "Billie Jean King",
  },
  {
    text: "To begin, begin.",
    author: "William Wordsworth",
  },
  {
    text: "The future belongs to those who believe in the beauty of their dreams.",
    author: "Eleanor Roosevelt",
  },
  {
    text: "What we think, we become.",
    author: "Buddha",
  },
  {
    text: "If you want to lift yourself up, lift up someone else.",
    author: "Booker T. Washington",
  },
  {
    text: "Keep your face always toward the sunshine, and shadows will fall behind you.",
    author: "Walt Whitman",
  },
  {
    text: "Success is walking from failure to failure with no loss of enthusiasm.",
    author: "Winston Churchill",
  },
  {
    text: "Only those who dare to fail greatly can ever achieve greatly.",
    author: "Robert F. Kennedy",
  },
  {
    text: "The man who moves a mountain begins by carrying away small stones.",
    author: "Confucius",
  },
  {
    text: "What lies behind us and what lies before us are tiny matters compared to what lies within us.",
    author: "Ralph Waldo Emerson",
  },
  {
    text: "The best preparation for tomorrow is doing your best today.",
    author: "H. Jackson Brown Jr.",
  },
  {
    text: "If you fell down yesterday, stand up today.",
    author: "H. G. Wells",
  },
  {
    text: "The reward of a thing well done is to have done it.",
    author: "Ralph Waldo Emerson",
  },
  {
    text: "One never notices what has been done; one can only see what remains to be done.",
    author: "Marie Curie",
  },
  {
    text: "Do not wait to strike till the iron is hot; but make it hot by striking.",
    author: "William Butler Yeats",
  },
  {
    text: "A year from now you may wish you had started today.",
    author: "Karen Lamb",
  },
  {
    text: "Success is not final, failure is not fatal: it is the courage to continue that counts.",
    author: "Winston Churchill",
  },
] as const

function AuthField({
  label,
  children,
}: {
  label: ReactNode
  children: ReactNode
}) {
  const C = useC()

  return (
    <div className="space-y-2">
      <label className="block text-xs font-medium" style={{ color: C.inkMuted }}>
        {label}
      </label>
      {children}
    </div>
  )
}

function FloatingPaths({ position }: { position: number }) {
  const C = useC()
  const paths = Array.from({ length: 36 }, (_, index) => ({
    id: index,
    d: `M-${380 - index * 5 * position} -${189 + index * 6}C-${
      380 - index * 5 * position
    } -${189 + index * 6} -${312 - index * 5 * position} ${
      216 - index * 6
    } ${152 - index * 5 * position} ${343 - index * 6}C${
      616 - index * 5 * position
    } ${470 - index * 6} ${684 - index * 5 * position} ${
      875 - index * 6
    } ${684 - index * 5 * position} ${875 - index * 6}`,
    width: 0.8 + index * 0.05,
    opacity: 0.12 + index * 0.018,
  }))

  return (
    <div className="pointer-events-none absolute inset-0">
      <svg className="h-full w-full" viewBox="0 0 696 316" fill="none">
        <title>Background Paths</title>
        {paths.map((path) => (
          <motion.path
            key={path.id}
            d={path.d}
            stroke={C.ink}
            strokeWidth={path.width}
            strokeOpacity={path.opacity}
            initial={{ pathLength: 0.3, opacity: 0.6 }}
            animate={{
              pathLength: 1,
              opacity: [0.3, 0.7, 0.3],
              pathOffset: [0, 1, 0],
            }}
            transition={{
              duration: 14 + path.id * 0.2,
              repeat: Number.POSITIVE_INFINITY,
              ease: "linear",
            }}
          />
        ))}
      </svg>
    </div>
  )
}
