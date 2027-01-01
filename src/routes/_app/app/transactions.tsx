import {
  ArrowDown01Icon,
  ArrowUp01Icon,
  Delete02Icon,
  Search02Icon,
  TransactionHistoryIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { createFileRoute, useRouter } from "@tanstack/react-router"
import { useDeferredValue, useState } from "react"
import { toast } from "sonner"
import { TransactionDialog, WalletDialog } from "@/components/finance-dialogs"
import { CategoryIndicator, CategoryLabel } from "@/components/finance-visuals"
import { PageHeader } from "@/components/page-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { SegmentedControl } from "@/components/ui/segmented-control"
import { Select } from "@/components/ui/select"
import {
  createTransaction,
  deleteTransaction,
  type FinanceTransaction,
  getFinanceData,
} from "@/lib/finance.functions"
import {
  cn,
  cycleRange,
  formatMoney,
  formatRelativeDate,
  formatTransactionAmount,
  TRANSACTION_TYPE_LABELS,
} from "@/lib/utils"

export const Route = createFileRoute("/_app/app/transactions")({
  head: () => ({ meta: [{ title: "Transaksi · DompetKu" }] }),
  loader: () => getFinanceData(),
  component: TransactionsPage,
})

function TransactionsPage() {
  const data = Route.useLoaderData()
  const [query, setQuery] = useState("")
  const deferredQuery = useDeferredValue(query.toLowerCase())
  const [filter, setFilter] = useState<"all" | "income" | "expense" | "transfer">("all")
  const [period, setPeriod] = useState<"cycle" | "all">("cycle")
  const cycle = cycleRange(data.settings)
  const categoriesById = new Map(data.categories.map((category) => [category.id, category]))
  const walletsById = new Map(data.wallets.map((wallet) => [wallet.id, wallet]))
  const money = (value: number) =>
    data.settings.hide_balance ? "••••••" : formatMoney(value, data.settings.currency)

  const transactions = data.transactions.filter((item) => {
    const matchesType = filter === "all" || item.type === filter
    const matchesPeriod =
      period === "all" ||
      (item.transaction_date >= cycle.start && item.transaction_date <= cycle.end)
    const haystack =
      `${item.description} ${item.category_name} ${item.wallet_name} ${item.target_wallet_name} ${item.amount} ${item.fee}`.toLowerCase()
    return matchesType && matchesPeriod && haystack.includes(deferredQuery)
  })

  const emptyCycle =
    data.transactions.length > 0 && filter === "all" && !deferredQuery && period === "cycle"

  function resetFilters() {
    setQuery("")
    setFilter("all")
    setPeriod("all")
  }

  return (
    <div className="grid grid-cols-1 gap-6">
      <PageHeader
        action={
          <TransactionDialog
            categories={data.categories}
            favorites={data.favorites}
            recentTransactions={data.transactions}
            wallets={data.wallets}
          />
        }
        description={
          period === "cycle" ? (
            <>
              Siklus <span className="whitespace-nowrap">{cycle.label}</span>
            </>
          ) : (
            "Semua catatan pemasukan dan pengeluaran."
          )
        }
        eyebrow="Catatan keuangan"
        title="Transaksi"
      />

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex max-w-2xl flex-1 gap-2 max-[389px]:flex-col">
          <div className="relative min-w-0 flex-1">
            <HugeiconsIcon
              className="absolute left-3.5 top-1/2 z-10 size-4 -translate-y-1/2 text-muted-foreground"
              icon={Search02Icon}
            />
            <Input
              aria-label="Cari transaksi"
              className="pl-10"
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Cari transaksi"
              value={query}
            />
          </div>
          <Select
            aria-label="Rentang transaksi"
            className="w-auto max-w-full max-[389px]:w-full"
            onChange={(event) => setPeriod(event.target.value === "all" ? "all" : "cycle")}
            value={period}
          >
            <option value="cycle">Siklus ini</option>
            <option value="all">Semua periode</option>
          </Select>
        </div>
        <SegmentedControl
          ariaLabel="Filter jenis transaksi"
          className="max-[389px]:grid max-[389px]:grid-cols-2"
          itemClassName="flex-auto"
          onChange={setFilter}
          options={[
            { label: "Semua", value: "all" },
            { label: "Pemasukan", value: "income" },
            { label: "Pengeluaran", value: "expense" },
            { label: "Transfer", value: "transfer" },
          ]}
          value={filter}
        />
      </div>

      <Card>
        <CardContent className="p-2">
          <div className="grid grid-cols-1 gap-1">
            {(() => {
              const groups: { date: string; items: typeof transactions }[] = []
              for (const item of transactions) {
                const last = groups.at(-1)
                if (last && last.date === item.transaction_date) last.items.push(item)
                else groups.push({ date: item.transaction_date, items: [item] })
              }
              return groups.map((group) => (
                <div className="grid grid-cols-1 gap-1" key={group.date}>
                  <div className="sticky top-16 z-10 rounded-2xl bg-card px-3 py-2">
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                      {formatRelativeDate(group.date)}
                    </p>
                  </div>
                  {group.items.map((item) => {
                    const category = item.category_id
                      ? categoriesById.get(item.category_id)
                      : undefined
                    const wallet = walletsById.get(item.wallet_id)
                    const targetWallet = item.target_wallet_id
                      ? walletsById.get(item.target_wallet_id)
                      : undefined
                    return (
                      <article
                        className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-3 rounded-2xl p-3 transition-colors hover:bg-secondary/55 sm:grid-cols-[auto_minmax(0,1fr)_auto]"
                        key={item.id}
                      >
                        <span
                          className={cn(
                            "grid size-11 place-items-center rounded-lg",
                            item.type === "income"
                              ? "bg-success/10 text-success"
                              : item.type === "expense"
                                ? "bg-destructive/10 text-destructive"
                                : "bg-primary/10 text-primary",
                          )}
                        >
                          {category ? (
                            <CategoryIndicator category={category} />
                          ) : (
                            <HugeiconsIcon
                              icon={
                                item.type === "income"
                                  ? ArrowDown01Icon
                                  : item.type === "expense"
                                    ? ArrowUp01Icon
                                    : TransactionHistoryIcon
                              }
                            />
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="flex min-w-0 items-center gap-2">
                            <p
                              className="line-clamp-2 break-words text-sm font-medium"
                              title={
                                item.description || item.category_name || "Transfer antar-dompet"
                              }
                            >
                              {item.description || item.category_name || "Transfer antar-dompet"}
                            </p>
                            {category &&
                            item.description.trim() &&
                            item.description.trim() !== category.name ? (
                              <Badge className="hidden min-w-0 max-w-full gap-1.5 sm:inline-flex">
                                <CategoryLabel category={category} />
                              </Badge>
                            ) : !category ? (
                              <Badge className="hidden min-w-0 max-w-full gap-1.5 sm:inline-flex">
                                {TRANSACTION_TYPE_LABELS[item.type]}
                              </Badge>
                            ) : null}
                          </div>
                          <p className="text-caption mt-1 break-words">
                            {category?.name ?? TRANSACTION_TYPE_LABELS[item.type]}
                            {wallet ? ` · ${wallet.name}` : ""}
                            {targetWallet ? ` → ${targetWallet.name}` : ""}
                          </p>
                        </div>
                        <div className="col-start-2 flex min-w-0 items-center justify-between gap-3 sm:col-start-3 sm:row-start-1">
                          <div className="min-w-0 text-right">
                            <p
                              className={cn(
                                "text-sm font-semibold tabular-nums break-words",
                                item.type === "income" && "text-success",
                                item.type === "expense" && "text-destructive",
                              )}
                            >
                              {formatTransactionAmount(
                                item.type,
                                item.amount,
                                data.settings.currency,
                                Boolean(data.settings.hide_balance),
                              )}
                            </p>
                            {item.type === "transfer" && item.fee > 0 && (
                              <p className="text-caption mt-0.5 tabular-nums break-words">
                                Biaya transfer {money(item.fee)}
                              </p>
                            )}
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            {item.saving_id ? (
                              <Badge>Target tabungan</Badge>
                            ) : (
                              <>
                                <TransactionDialog
                                  categories={data.categories}
                                  recentTransactions={data.transactions}
                                  transaction={item}
                                  wallets={data.wallets}
                                />
                                <DeleteTransactionDialog transaction={item} />
                              </>
                            )}
                          </div>
                        </div>
                      </article>
                    )
                  })}
                </div>
              ))
            })()}
            {transactions.length === 0 && (
              <div className="grid place-items-center py-12 text-center sm:py-16">
                <span className="grid size-12 place-items-center rounded-xl bg-secondary text-muted-foreground">
                  <HugeiconsIcon icon={TransactionHistoryIcon} />
                </span>
                <p className="mt-4 text-sm font-medium">
                  {data.transactions.length === 0
                    ? "Belum ada transaksi"
                    : emptyCycle
                      ? "Belum ada transaksi di siklus ini"
                      : "Tidak ada transaksi yang cocok"}
                </p>
                <p className="text-caption mt-1">
                  {data.transactions.length === 0
                    ? "Catat transaksi pertama untuk mulai melihat arus kas."
                    : emptyCycle
                      ? "Transaksi lama tetap tersimpan di semua periode."
                      : "Reset filter untuk menampilkan seluruh transaksi."}
                </p>
                <div className="mt-4">
                  {data.transactions.length === 0 ? (
                    data.wallets.length > 0 ? (
                      <TransactionDialog
                        categories={data.categories}
                        favorites={data.favorites}
                        recentTransactions={data.transactions}
                        wallets={data.wallets}
                      />
                    ) : (
                      <WalletDialog />
                    )
                  ) : (
                    <Button onClick={resetFilters} variant="outline">
                      {emptyCycle ? "Lihat semua periode" : "Reset filter"}
                    </Button>
                  )}
                </div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

function DeleteTransactionDialog({ transaction }: { transaction: FinanceTransaction }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)

  async function remove() {
    setPending(true)
    try {
      await deleteTransaction({ data: { id: transaction.id } })
      setOpen(false)
      await router.invalidate()
      toast.success("Transaksi dihapus dan saldo dikembalikan", {
        action: {
          label: "Urungkan",
          onClick: () => {
            void createTransaction({
              data: {
                type: transaction.type,
                amount: transaction.amount,
                fee: transaction.fee,
                walletId: transaction.wallet_id,
                targetWalletId: transaction.target_wallet_id ?? "",
                categoryId: transaction.category_id ?? "",
                description: transaction.description,
                date: transaction.transaction_date,
                shoppingItemId: transaction.shopping_item_id,
              },
            })
              .then(() => router.invalidate())
              .catch((error) => {
                toast.error(error instanceof Error ? error.message : "Transaksi gagal dipulihkan")
              })
          },
        },
      })
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Transaksi gagal dihapus")
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog onOpenChange={setOpen} open={open}>
      <DialogTrigger
        render={
          <Button
            aria-label="Hapus transaksi"
            className="text-muted-foreground hover:text-destructive"
            size="icon"
            variant="ghost"
          />
        }
      >
        <HugeiconsIcon icon={Delete02Icon} />
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Hapus transaksi?</DialogTitle>
          <DialogDescription>
            Saldo dompet akan dikembalikan ke kondisi sebelum transaksi ini.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button variant="ghost" />}>Batal</DialogClose>
          <Button disabled={pending} onClick={remove} variant="destructive">
            {pending ? "Menghapus…" : "Hapus transaksi"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
