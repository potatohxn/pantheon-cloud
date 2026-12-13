"use client"

import { useMemo, useState, useTransition, type FormEvent } from "react"
import { useRouter } from "next/navigation"
import {
  Check,
  RefreshCw,
  Search,
  ShieldCheck,
  UserPlus,
  X,
} from "lucide-react"
import { toast } from "sonner"
import { FacebookPageIcon } from "@/components/design/facebook-page-icon"
import {
  Banner,
  Field,
  FlatCard,
  SilverButton,
} from "@/components/design/surface"
import { Input } from "@/components/ui/input"
import { useC } from "@/lib/design/palette"
import { capitalizeWords } from "@/lib/utils"
import { isExecutive } from "@/lib/permission-types"
import type { AccessibleFacebookPage } from "@/lib/facebook-page-access"
import {
  createPlayer,
  generatePlayerUsername,
} from "../actions"

export function AddPlayerPageClient({
  pages,
  role,
}: {
  pages: AccessibleFacebookPage[]
  role: string
}) {
  const C = useC()
  const router = useRouter()
  const [playerName, setPlayerName] = useState("")
  const [selectedPageId, setSelectedPageId] = useState("")
  const [searchTerm, setSearchTerm] = useState("")
  const [showAllPages, setShowAllPages] = useState(false)
  const [generatedUsername, setGeneratedUsername] = useState<string | null>(null)
  const [skippedUsernames, setSkippedUsernames] = useState<string[]>([])
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [isPending, startTransition] = useTransition()
  const [isGenerating, startGenerating] = useTransition()

  const selectedPage = pages.find((page) => page.id === selectedPageId)
  const filteredPages = useMemo(() => {
    const query = searchTerm.trim().toLowerCase()
    if (query.length < 2) return []
    return pages.filter((page) => page.name.toLowerCase().includes(query))
  }, [pages, searchTerm])
  const visiblePages = showAllPages ? pages : pages.slice(0, 5)

  const resetGeneratedUsername = () => {
    setGeneratedUsername(null)
    setSkippedUsernames([])
  }

  const handleNameChange = (value: string) => {
    setPlayerName(capitalizeWords(value))
    resetGeneratedUsername()
  }

  const handlePageSelect = (page: AccessibleFacebookPage) => {
    setSelectedPageId(page.id)
    setSearchTerm("")
    resetGeneratedUsername()
  }

  const handleGenerate = (extraSkippedUsernames = skippedUsernames) => {
    if (!playerName.trim() || !selectedPageId) {
      toast.error("Enter a player name and choose a Facebook page first.")
      return
    }

    startGenerating(async () => {
      const result = await generatePlayerUsername({
        name: playerName.trim(),
        facebookPageId: selectedPageId,
        skipUsernames: extraSkippedUsernames,
      })
      if ("error" in result) {
        toast.error(result.error)
        return
      }
      setGeneratedUsername(result.username)
    })
  }

  const handleGenerateNext = () => {
    if (!generatedUsername) return
    const nextSkipped = [...skippedUsernames, generatedUsername]
    setSkippedUsernames(nextSkipped)
    handleGenerate(nextSkipped)
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!playerName.trim()) {
      toast.error("Please enter the player name.")
      return
    }
    if (!selectedPageId) {
      toast.error("Please select a Facebook page.")
      return
    }
    if (!generatedUsername) {
      toast.error("Generate a username first.")
      return
    }
    setConfirmOpen(true)
  }

  const handleConfirm = () => {
    if (!generatedUsername || !selectedPageId) return
    startTransition(async () => {
      const result = await createPlayer({
        name: playerName.trim(),
        username: generatedUsername,
        facebookPageId: selectedPageId,
      })
      if ("error" in result) {
        toast.error(result.error)
        setConfirmOpen(false)
        return
      }
      toast.success(`${playerName.trim()} has been added. Now assign a game.`)
      // Land on the profile with the "add game" form already open — assigning
      // a game account is the next step for every new player.
      router.push(`/playerbase/${result.playerId}?addGame=1`)
      router.refresh()
    })
  }

  return (
    <>
      <div className="mx-auto max-w-2xl space-y-4">
        <div className="flex flex-col items-center gap-2 text-center">
          <div className="flex flex-col items-center justify-center gap-3 sm:flex-row">
            <div
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border"
              style={{
                background: C.elevated,
                borderColor: C.border,
                color: C.elevatedInk,
                boxShadow: C.activeShadow,
              }}
            >
              <UserPlus className="h-5 w-5" />
            </div>
            <h1 className="text-2xl font-semibold tracking-tight" style={{ color: C.ink }}>
              Add New Player
            </h1>
          </div>
          <p className="text-sm" style={{ color: C.inkMuted }}>
            Create a new player profile
          </p>
        </div>

        {pages.length > 0 && (
          <FlatCard>
            <div className="space-y-3 text-center">
              <div className="flex items-center justify-center gap-2">
                <ShieldCheck className="h-4 w-4" style={{ color: C.inkMuted }} />
                <span className="text-sm font-medium" style={{ color: C.inkMuted }}>
                  Searching across {pages.length}{" "}
                  {isExecutive(role) ? "whitelisted" : "active"} page
                  {pages.length === 1 ? "" : "s"}:
                </span>
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                {visiblePages.map((page) => (
                  <span
                    key={page.id}
                    className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs"
                    style={{
                      background: C.sunken,
                      borderColor: C.border,
                      color: C.inkMuted,
                    }}
                  >
                    <FacebookPageIcon size="xs" />
                    {page.name}
                  </span>
                ))}
                {!showAllPages && pages.length > 5 && (
                  <button
                    type="button"
                    onClick={() => setShowAllPages(true)}
                    className="inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium transition-transform duration-150 ease-out hover:-translate-y-px active:translate-y-0"
                    style={{
                      background: C.elevated,
                      borderColor: C.borderStrong,
                      color: C.elevatedInk,
                      boxShadow: C.activeShadow,
                    }}
                  >
                    +{pages.length - 5} more
                  </button>
                )}
              </div>
            </div>
          </FlatCard>
        )}

        <FlatCard title="Player Information">
          {pages.length === 0 ? (
            <Banner tone="warn">
              No accessible Facebook pages found. Contact an administrator before adding players.
            </Banner>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6">
              <Field label="Player name" required>
                <Input
                  value={playerName}
                  onChange={(event) => handleNameChange(event.target.value)}
                  placeholder="Enter player's full name"
                  autoFocus
                />
              </Field>

              <Field label="Facebook page" required>
                {pages.length <= 5 ? (
                  <div
                    className="space-y-2 rounded-lg border p-3"
                    style={{ background: C.sunken, borderColor: C.border }}
                  >
                    {pages.map((page) => {
                      const selected = page.id === selectedPageId
                      return (
                        <button
                          key={page.id}
                          type="button"
                          onClick={() => handlePageSelect(page)}
                          className="flex w-full items-center gap-3 rounded-lg border p-3 text-left transition-transform duration-150 ease-out hover:-translate-y-px active:translate-y-0"
                          style={
                            selected
                              ? {
                                  background: C.elevated,
                                  borderColor: C.borderStrong,
                                  boxShadow: C.activeShadow,
                                }
                              : {
                                  background: C.surface,
                                  borderColor: C.border,
                                }
                          }
                        >
                          <FacebookPageIcon size="md" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold" style={{ color: C.ink }}>
                              {page.name}
                            </p>
                            {selected && (
                              <p className="text-xs" style={{ color: C.inkMuted }}>
                                Selected
                              </p>
                            )}
                          </div>
                          {selected && <Check className="h-4 w-4" style={{ color: C.pos }} />}
                        </button>
                      )
                    })}
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="relative">
                      <Search
                        className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
                        style={{ color: C.inkSubtle }}
                      />
                      <Input
                        value={searchTerm}
                        onChange={(event) => {
                          setSearchTerm(event.target.value)
                          if (!event.target.value) {
                            setSelectedPageId("")
                            resetGeneratedUsername()
                          }
                        }}
                        placeholder="Search Facebook pages (min 2 chars)..."
                        className="pl-9"
                      />
                    </div>

                    {searchTerm.trim().length >= 2 && (
                      <div
                        className="max-h-60 overflow-y-auto rounded-lg border"
                        style={{ background: C.surface, borderColor: C.border }}
                      >
                        {filteredPages.length > 0 ? (
                          filteredPages.map((page) => (
                            <button
                              key={page.id}
                              type="button"
                              onClick={() => handlePageSelect(page)}
                              className="flex w-full items-center gap-3 border-b px-3 py-2 text-left last:border-b-0"
                              style={{ borderColor: C.border }}
                            >
                              <FacebookPageIcon size="sm" />
                              <span className="text-sm font-medium" style={{ color: C.ink }}>
                                {page.name}
                              </span>
                            </button>
                          ))
                        ) : (
                          <div className="p-3 text-center text-sm" style={{ color: C.inkSubtle }}>
                            No pages found matching &quot;{searchTerm}&quot;
                          </div>
                        )}
                      </div>
                    )}

                    {selectedPage && (
                      <Banner tone="pos" icon={<Check className="h-4 w-4" />}>
                        Selected: <span className="font-medium">{selectedPage.name}</span>
                      </Banner>
                    )}
                  </div>
                )}
              </Field>

              <Field label="Player username" required>
                {!generatedUsername ? (
                  <div className="space-y-3">
                    <SilverButton
                      type="button"
                      onClick={() => handleGenerate()}
                      disabled={!playerName.trim() || !selectedPageId || isGenerating}
                      className="w-full gap-2 py-2 text-sm"
                    >
                      <RefreshCw className={`h-4 w-4 ${isGenerating ? "animate-spin" : ""}`} />
                      {isGenerating ? "Generating username..." : "Generate Username"}
                    </SilverButton>
                    <p className="text-center text-xs" style={{ color: C.inkSubtle }}>
                      Username is generated from the player name and Facebook page.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="relative">
                      <Input value={generatedUsername} readOnly className="pr-10" />
                      <Check
                        className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2"
                        style={{ color: C.pos }}
                      />
                    </div>
                    <Banner tone="pos" icon={<Check className="h-4 w-4" />}>
                      Username is unique.
                    </Banner>
                    <div className="grid grid-cols-2 gap-2">
                      <SilverButton
                        type="button"
                        onClick={handleGenerateNext}
                        disabled={isGenerating}
                        className="gap-2 py-2 text-sm"
                      >
                        <RefreshCw className={`h-4 w-4 ${isGenerating ? "animate-spin" : ""}`} />
                        Generate Next
                      </SilverButton>
                      <SilverButton
                        type="button"
                        onClick={resetGeneratedUsername}
                        disabled={isGenerating}
                        className="gap-2 py-2 text-sm"
                      >
                        <X className="h-4 w-4" />
                        Clear
                      </SilverButton>
                    </div>
                  </div>
                )}
              </Field>

              <SilverButton
                type="submit"
                disabled={!generatedUsername || !selectedPageId || isPending}
                className="w-full py-2 text-sm"
              >
                Add Player
              </SilverButton>
            </form>
          )}
        </FlatCard>
      </div>

      {confirmOpen && generatedUsername && selectedPage && (
        <div
          className="fixed inset-0 z-50 flex items-stretch justify-center p-2 sm:items-center sm:p-4"
          style={{ background: "rgba(0,0,0,0.45)" }}
          onClick={() => !isPending && setConfirmOpen(false)}
        >
          <div
            className="flex max-h-[calc(100dvh-1rem)] w-full max-w-md flex-col overflow-hidden rounded-xl border"
            style={{
              background: C.surface,
              borderColor: C.border,
              boxShadow: C.tooltipShadow,
            }}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="border-b px-4 py-4 sm:px-5" style={{ borderColor: C.border }}>
              <h2 className="text-base font-semibold" style={{ color: C.ink }}>
                Confirm Player Details
              </h2>
            </div>
            <div className="space-y-3 p-5">
              <ConfirmRow label="Player Name" value={playerName.trim()} />
              <ConfirmRow label="Username" value={generatedUsername} />
              <ConfirmRow label="Facebook Page" value={selectedPage.name} />
            </div>
            <div
              className="flex flex-col gap-2 border-t px-4 py-3 sm:flex-row sm:px-5 [&>*]:flex-1"
              style={{ borderColor: C.border, background: C.sunken }}
            >
              <SilverButton
                type="button"
                onClick={() => setConfirmOpen(false)}
                disabled={isPending}
                className="w-full py-2 text-sm"
              >
                Cancel
              </SilverButton>
              <SilverButton
                type="button"
                onClick={handleConfirm}
                disabled={isPending}
                className="w-full py-2 text-sm"
              >
                {isPending ? "Creating..." : "Confirm & Add"}
              </SilverButton>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

function ConfirmRow({ label, value }: { label: string; value: string }) {
  const C = useC()
  return (
    <div
      className="rounded-lg border p-3"
      style={{ background: C.sunken, borderColor: C.border }}
    >
      <p className="text-xs" style={{ color: C.inkSubtle }}>
        {label}
      </p>
      <p className="mt-1 text-sm font-medium" style={{ color: C.ink }}>
        {value}
      </p>
    </div>
  )
}
