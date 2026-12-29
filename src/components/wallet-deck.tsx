import { ChevronDownIcon, PlusIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { Link } from "@tanstack/react-router"
import { type CSSProperties, useEffect, useState } from "react"
import { WalletDialog } from "@/components/finance-dialogs"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { walletCardFace } from "@/lib/finance-options"
import type { Wallet } from "@/lib/finance-types"
import { cn, formatMoney } from "@/lib/utils"

const CARD_H = 96
const PEEK = 36
const SPREAD = 64
const POCKET_H = 112
const LIFT = SPREAD - PEEK
const TOP = 8
const MAX_CARDS = 4

const FRAME = "ring-2 ring-zinc-900/70 dark:ring-zinc-700"
const FACE = "absolute inset-x-2 flex flex-col overflow-hidden rounded-2xl border text-left"

type DeckCard = { kind: "wallet"; wallet: Wallet } | { kind: "seeAll"; count: number }

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  )
}

function CardFace({ label, name, value }: { label?: string; name: string; value: string }) {
  return (
    <>
      <span className="flex h-9 w-full shrink-0 items-center justify-between gap-3 px-4 text-sm font-semibold">
        <span className="min-w-0 truncate" title={name}>
          {name}
        </span>
        <span className="shrink-0 tabular-nums">{value}</span>
      </span>
      {label && <span className="px-4 text-xs font-medium">{label}</span>}
    </>
  )
}

export function WalletDeck({
  wallets,
  balance,
  currency,
  hidden,
}: {
  wallets: Wallet[]
  balance: number
  currency: string
  hidden: boolean
}) {
  const [open, setOpen] = useState(false)
  const [entered, setEntered] = useState(false)
  const reduced = prefersReducedMotion()
  const money = (value: number) => (hidden ? "••••••" : formatMoney(value, currency))

  const sorted = [...wallets].sort((a, b) => b.balance - a.balance)
  const capped = sorted.length > MAX_CARDS
  const walletCards = (capped ? sorted.slice(0, MAX_CARDS - 1) : sorted).map(
    (wallet): DeckCard => ({ kind: "wallet", wallet }),
  )
  const cards: DeckCard[] = capped
    ? [...walletCards, { kind: "seeAll", count: sorted.length }]
    : walletCards

  const n = cards.length
  const closedHeight = TOP + n * PEEK + POCKET_H
  const openHeight = closedHeight + (n - 1) * (SPREAD - PEEK) + LIFT

  useEffect(() => {
    if (reduced) {
      setEntered(true)
      return
    }
    const t = window.setTimeout(() => setEntered(true), 60)
    return () => window.clearTimeout(t)
  }, [reduced])

  function toggle() {
    if (!reduced) navigator.vibrate?.(10)
    setOpen((v) => !v)
  }

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open])

  function cardStyle(index: number): CSSProperties {
    const closedY = TOP + index * PEEK
    const y = open ? TOP + index * SPREAD : closedY
    const tilt = open ? index - (n - 1) / 2 : 0
    const scale = open ? 1 : 1 - (n - 1 - index) * 0.02
    const delay = entered ? 0 : index * 90
    return {
      height: CARD_H,
      zIndex: index + 1,
      transform: entered
        ? `translateY(${y}px) rotate(${tilt}deg) scale(${scale})`
        : `translateY(${closedY + 16}px) scale(0.92)`,
      opacity: entered ? 1 : 0,
      transformOrigin: "50% 0%",
      transition: reduced
        ? "none"
        : `transform 420ms cubic-bezier(0.32,0.72,0,1) ${delay}ms, opacity 420ms ease ${delay}ms`,
    }
  }

  return (
    <Card className={FRAME}>
      <CardHeader>
        <div>
          <CardTitle>Dompet</CardTitle>
          <CardDescription>{wallets.length} sumber dana aktif</CardDescription>
        </div>
        <WalletDialog
          trigger={
            <>
              <HugeiconsIcon icon={PlusIcon} />
              Tambah
            </>
          }
        />
      </CardHeader>
      <CardContent className="p-0 pt-2">
        <div
          className="relative w-full overflow-hidden rounded-b-3xl transition-[height] duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none"
          style={{ height: open ? openHeight : closedHeight }}
        >
          <div id="wallet-cards" inert={!open}>
            {cards.map((card, index) => {
              if (card.kind === "seeAll") {
                return (
                  <Link
                    aria-label={`Lihat semua ${card.count} dompet`}
                    className={cn(
                      FACE,
                      "border-white/30 bg-zinc-900 text-white outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white",
                    )}
                    key="see-all"
                    style={cardStyle(index)}
                    to="/app/wallets"
                  >
                    <CardFace name="Lihat semua" value={`${card.count} dompet`} />
                  </Link>
                )
              }
              const { wallet } = card
              const face = walletCardFace(wallet.icon, wallet.color)
              return (
                <WalletDialog
                  ariaLabel={`${wallet.name}, ${money(wallet.balance)}, edit dompet`}
                  className={cn(
                    FACE,
                    "items-stretch justify-start gap-0 p-0 focus-visible:ring-inset focus-visible:ring-current focus-visible:ring-offset-0",
                  )}
                  key={wallet.id}
                  style={{
                    ...cardStyle(index),
                    backgroundImage: `linear-gradient(135deg, ${face.from} 0%, ${face.to} 100%)`,
                    borderColor:
                      face.ink === "#FFFFFF" ? "rgba(255,255,255,0.35)" : "rgba(0,0,0,0.25)",
                    color: face.ink,
                  }}
                  trigger={
                    <CardFace
                      label={wallet.type === "saving" ? "Tabungan" : "Harian"}
                      name={wallet.name}
                      value={money(wallet.balance)}
                    />
                  }
                  variant="ghost"
                  wallet={wallet}
                />
              )
            })}
          </div>

          <button
            aria-controls="wallet-cards"
            aria-expanded={open}
            aria-label={`Total saldo ${money(balance)}, ${open ? "sembunyikan kartu" : "tampilkan kartu"}`}
            className="absolute inset-x-0 bottom-0 flex flex-col items-center justify-center overflow-hidden rounded-3xl outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white"
            onClick={toggle}
            style={{
              height: POCKET_H,
              background: "linear-gradient(160deg, #1C1C1C 0%, #0A0A0A 45%, #3A1015 100%)",
              boxShadow: "inset 0 1px 0 rgba(255,255,255,0.14)",
              zIndex: MAX_CARDS + 1,
            }}
            type="button"
          >
            <span
              aria-hidden
              className="pointer-events-none absolute inset-2 rounded-2xl border border-dashed border-white/28"
            />
            <span className="relative text-sm text-[#A1A1A1]">Total saldo</span>
            <span className="relative mt-1 max-w-full px-4 text-center text-[clamp(1.5rem,6vw,1.875rem)] font-semibold leading-tight tabular-nums whitespace-nowrap text-[#EDEDED]">
              {money(balance)}
            </span>
            <span className="relative mt-1 inline-flex items-center gap-1 text-xs font-medium text-[#A1A1A1]">
              <HugeiconsIcon
                aria-hidden
                className={cn("size-3 transition-transform duration-300", open && "rotate-180")}
                icon={ChevronDownIcon}
              />
              {open ? "Sembunyikan kartu" : "Tampilkan kartu"}
            </span>
          </button>
        </div>
      </CardContent>
    </Card>
  )
}
