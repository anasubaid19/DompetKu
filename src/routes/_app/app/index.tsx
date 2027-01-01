import {
  ArrowDown01Icon,
  ArrowDownLeft01Icon,
  ArrowUp01Icon,
  ArrowUpRight01Icon,
  CalendarDaysIcon,
  CalendarRangeIcon,
  Cancel01Icon,
  ChevronRightIcon,
  HandshakeIcon,
  Invoice01Icon,
  ShoppingBag01Icon,
  TransactionHistoryIcon,
  UserIcon,
  Wallet01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react"
import { createFileRoute, Link } from "@tanstack/react-router"
import { useState } from "react"
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { average, CycleCompare, percentChange } from "@/components/cycle-compare"
import { EmptyState } from "@/components/empty-state"
import { TransactionDialog, WalletDialog } from "@/components/finance-dialogs"
import { CategoryIndicator } from "@/components/finance-visuals"
import { PageHeader } from "@/components/page-header"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { SegmentedControl } from "@/components/ui/segmented-control"
import { WalletDeck } from "@/components/wallet-deck"
import { useHideOnScroll } from "@/hooks/use-hide-on-scroll"
import { getFinanceData, getRootCategory } from "@/lib/finance.functions"
import { assessFinancialHealth, type HealthStatus } from "@/lib/health"
import { safeToSpend } from "@/lib/safe-to-spend"
import {
  cn,
  cycleRange,
  daysUntil,
  formatCompactNumber,
  formatMoney,
  formatRelativeDate,
  formatTransactionAmount,
  recentCycles,
  recentDays,
  TRANSACTION_TYPE_LABELS,
  today,
} from "@/lib/utils"

export const Route = createFileRoute("/_app/app/")({
  head: () => ({ meta: [{ title: "Ringkasan · DompetKu" }] }),
  loader: () => getFinanceData(),
  component: DashboardPage,
})

const chartRangeOptions = [
  {
    label: (
      <span className="inline-flex items-center gap-1.5">
        <HugeiconsIcon aria-hidden className="size-4" icon={CalendarRangeIcon} />
        Siklus
      </span>
    ),
    value: "cycle",
  },
  {
    label: (
      <span className="inline-flex items-center gap-1.5">
        <HugeiconsIcon aria-hidden className="size-4" icon={CalendarDaysIcon} />
        Mingguan
      </span>
    ),
    value: "weekly",
  },
] as const

const healthTone: Record<HealthStatus, { box: string; badge: string }> = {
  sehat: { box: "border-success/25 bg-success/[0.06]", badge: "bg-success/10 text-success" },
  perlu_perhatian: {
    box: "border-warning/30 bg-warning/[0.07]",
    badge: "bg-warning/10 text-warning",
  },
  berisiko: {
    box: "border-destructive/25 bg-destructive/[0.06]",
    badge: "bg-destructive/10 text-destructive",
  },
  data_belum_cukup: { box: "border-border bg-muted/40", badge: "bg-muted text-muted-foreground" },
}

function AttentionRow({
  detail,
  icon,
  tab,
  title,
  tone,
}: {
  detail: string
  icon: IconSvgElement
  tab: "debt" | "shopping" | "subscription"
  title: string
  tone: string
}) {
  return (
    <Link
      className="flex items-center gap-3 rounded-2xl p-2 outline-none transition-colors hover:bg-secondary/55 focus-visible:ring-2 focus-visible:ring-ring"
      search={{ tab }}
      to="/app/planning"
    >
      <span className={cn("grid size-11 shrink-0 place-items-center rounded-xl", tone)}>
        <HugeiconsIcon icon={icon} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{title}</span>
        <span className="text-caption mt-0.5 block">{detail}</span>
      </span>
      <HugeiconsIcon
        aria-hidden
        className="size-4 shrink-0 text-muted-foreground"
        icon={ChevronRightIcon}
      />
    </Link>
  )
}

function DashboardPage() {
  const data = Route.useLoaderData()
  const [chartRange, setChartRange] = useState<"cycle" | "weekly">("cycle")
  const [healthExpanded, setHealthExpanded] = useState(false)
  const [healthDismissed, setHealthDismissed] = useState(false)
  const fabHidden = useHideOnScroll()
  const currency = data.settings.currency
  const cycle = cycleRange(data.settings)
  const periodTransactions = data.transactions.filter(
    (item) => item.transaction_date >= cycle.start && item.transaction_date <= cycle.end,
  )
  const income = periodTransactions
    .filter((item) => item.type === "income")
    .reduce((sum, item) => sum + item.amount, 0)
  const expense = periodTransactions.reduce(
    (sum, item) =>
      sum + (item.type === "expense" ? item.amount : item.type === "transfer" ? item.fee : 0),
    0,
  )
  const elapsedDays = Math.max(1, 1 - daysUntil(cycle.start))
  const remainingDays = Math.max(0, daysUntil(cycle.end))
  const projectedExpense = Math.round((expense / elapsedDays) * (elapsedDays + remainingDays))
  const health = assessFinancialHealth(data)
  const safe = safeToSpend({
    wallets: data.wallets,
    subscriptions: data.subscriptions,
    debts: data.debts,
    today: today(),
    cycleEnd: cycle.end,
  })
  const balance = data.wallets.reduce((sum, wallet) => sum + wallet.balance, 0)
  const hide = Boolean(data.settings.hide_balance)
  const money = (value: number) => (hide ? "••••••" : formatMoney(value, currency))
  const categoriesById = new Map(data.categories.map((category) => [category.id, category]))
  const walletsById = new Map(data.wallets.map((wallet) => [wallet.id, wallet]))
  const overdueDebts = data.debts.filter(
    (debt) => debt.status === "active" && debt.due_date && debt.due_date < today(),
  )
  const dueSubscriptions = data.subscriptions.filter(
    (subscription) => subscription.next_due_date && daysUntil(subscription.next_due_date) <= 7,
  )
  const toBuy = data.shoppingItems.filter((item) => !item.transaction_id)
  const toBuyEstimate = toBuy.reduce((sum, item) => sum + (item.planned_amount ?? 0), 0)
  const expenseByCategory = new Map<string, number>()
  for (const item of data.transactions) {
    if (
      item.type === "expense" &&
      item.category_id &&
      item.transaction_date >= cycle.start &&
      item.transaction_date <= cycle.end
    ) {
      // Roll up to root parent category
      const rootCategory = getRootCategory(data.categories, item.category_id)
      const key = rootCategory?.id ?? item.category_id
      expenseByCategory.set(key, (expenseByCategory.get(key) ?? 0) + item.amount)
    }
  }
  const budgetAlerts = data.budgets
    .map((budget) => {
      const rootCategory = getRootCategory(data.categories, budget.category_id)
      const key = rootCategory?.id ?? budget.category_id
      const spent = expenseByCategory.get(key) ?? 0
      return { ...budget, spent, percent: Math.round((spent / budget.amount) * 100) }
    })
    .filter((budget) => budget.percent >= 80)
    .sort((a, b) => b.percent - a.percent)
  const activeDebts = data.debts.filter((debt) => debt.status === "active")
  const outstanding = (type: "hutang" | "piutang") =>
    activeDebts
      .filter((debt) => debt.type === type)
      .reduce((sum, debt) => sum + Math.max(0, debt.amount - debt.paid_amount), 0)
  const netWorth = balance - outstanding("hutang") + outstanding("piutang")

  const chartRanges = chartRange === "weekly" ? recentDays(7) : recentCycles(data.settings, 6)
  const chart = chartRanges.map(({ start, end, shortLabel }) => {
    const transactions = data.transactions.filter(
      (item) => item.transaction_date >= start && item.transaction_date <= end,
    )
    return {
      label: shortLabel,
      masuk: transactions
        .filter((item) => item.type === "income")
        .reduce((sum, item) => sum + item.amount, 0),
      keluar: transactions.reduce(
        (sum, item) =>
          sum + (item.type === "expense" ? item.amount : item.type === "transfer" ? item.fee : 0),
        0,
      ),
    }
  })
  const hasCashFlow = chart.some((item) => item.masuk > 0 || item.keluar > 0)
  const compareRanges = recentCycles(data.settings, 4).map(({ start, end }) => {
    const transactions = data.transactions.filter(
      (item) => item.transaction_date >= start && item.transaction_date <= end,
    )
    return {
      masuk: transactions
        .filter((item) => item.type === "income")
        .reduce((sum, item) => sum + item.amount, 0),
      keluar: transactions.reduce(
        (sum, item) =>
          sum + (item.type === "expense" ? item.amount : item.type === "transfer" ? item.fee : 0),
        0,
      ),
    }
  })
  const currentCycle = compareRanges[compareRanges.length - 1]
  const previousCycle = compareRanges[compareRanges.length - 2]
  const priorThreeCycles = compareRanges.slice(
    Math.max(0, compareRanges.length - 4),
    compareRanges.length - 1,
  )
  const hasCompare = compareRanges.some((item) => item.masuk > 0 || item.keluar > 0)
  const hasCurrentCycleData = currentCycle.masuk > 0 || currentCycle.keluar > 0

  return (
    // Di bawah xl kedua kolom melebur (contents) dan order-* menjaga urutan versi HP.
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-[24rem_minmax(0,1fr)] xl:items-start">
      <div className="order-1 xl:order-none xl:col-span-2">
        <PageHeader
          action={
            <div className="hidden lg:flex">
              <TransactionDialog
                categories={data.categories}
                favorites={data.favorites}
                recentTransactions={data.transactions}
                wallets={data.wallets}
              />
            </div>
          }
          description="Saldo, pemasukan, dan pengeluaran siklus ini."
          eyebrow="Ringkasan"
          title={cycle.label}
        />
      </div>

      {data.wallets.length === 0 && (
        <Card className="order-1 border border-primary/15 bg-primary/[0.04] xl:order-none xl:col-span-2">
          <CardContent className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
            <span className="grid size-12 place-items-center rounded-xl bg-primary text-primary-foreground">
              <HugeiconsIcon icon={Wallet01Icon} className="size-5" />
            </span>
            <div className="flex-1">
              <h2 className="font-semibold">Mulai dari dompet pertamamu</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Tambahkan rekening atau uang tunai sebelum mencatat transaksi.
              </p>
            </div>
            <WalletDialog />
          </CardContent>
        </Card>
      )}

      <div className="contents xl:flex xl:min-w-0 xl:flex-col xl:gap-5">
        {data.wallets.length > 0 && (
          <div className="order-2 min-w-0">
            <WalletDeck
              balance={balance}
              currency={currency}
              hidden={hide}
              wallets={data.wallets}
            />
          </div>
        )}

        <Card className="order-3">
          <CardContent>
            <div className="grid grid-cols-2 gap-3">
              <div className="min-w-0 rounded-xl bg-secondary/40 p-3">
                <p className="flex items-center gap-1 text-xs text-muted-foreground">
                  <HugeiconsIcon icon={ArrowDownLeft01Icon} className="size-3.5 text-success" />
                  Pemasukan
                </p>
                <p className="mt-1 text-base font-semibold tabular-nums break-words text-success sm:text-lg">
                  {money(income)}
                </p>
              </div>
              <div className="min-w-0 rounded-xl bg-secondary/40 p-3">
                <p className="flex items-center gap-1 text-xs text-muted-foreground">
                  <HugeiconsIcon icon={ArrowUpRight01Icon} className="size-3.5 text-destructive" />
                  Pengeluaran
                </p>
                <p className="mt-1 text-base font-semibold tabular-nums break-words text-destructive sm:text-lg">
                  {money(expense)}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {data.wallets.some((wallet) => wallet.type === "daily") && (
          <Card className="order-3">
            <CardContent>
              <h2 className="text-sm text-muted-foreground">Aman dibelanjakan per hari</h2>
              <p className="mt-1 text-2xl font-semibold tabular-nums break-words">
                {money(safe.perDay)}
              </p>
              {safe.available < 0 && (
                <p className="mt-1 text-sm font-medium text-destructive">
                  Dompet harian kurang {money(-safe.available)} untuk tagihan siklus ini.
                </p>
              )}
              <p className="text-caption mt-1 tabular-nums">
                {safe.days} hari lagi · saldo harian {money(safe.balance)}
                {safe.bills + safe.debts > 0 &&
                  ` dikurangi tagihan dan hutang ${money(safe.bills + safe.debts)}`}
              </p>
            </CardContent>
          </Card>
        )}

        {!healthDismissed && (
          <section
            aria-labelledby="health-heading"
            className={cn(
              "relative order-4 grid gap-2 rounded-3xl border p-4 text-sm",
              healthTone[health.status].box,
            )}
          >
            <div className="pr-10">
              <h2 className="font-semibold leading-tight" id="health-heading">
                {health.headline}
              </h2>
              {health.reasons.length > 0 && (
                <p className="mt-1 text-muted-foreground">{health.reasons[0]}</p>
              )}
            </div>
            <Button
              aria-label="Tutup peringatan"
              className="absolute right-2 top-2 size-11 rounded-2xl text-muted-foreground"
              onClick={() => setHealthDismissed(true)}
              size="icon"
              variant="ghost"
            >
              <HugeiconsIcon icon={Cancel01Icon} />
            </Button>

            <div className="flex flex-wrap items-center gap-x-5">
              {health.nextStep && (
                <Link
                  className="inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4"
                  to={health.nextStep.to}
                >
                  {health.nextStep.label}
                </Link>
              )}
              {health.metrics.length > 0 && (
                <button
                  aria-expanded={healthExpanded}
                  className="inline-flex min-h-11 items-center font-medium text-muted-foreground underline underline-offset-4 hover:text-foreground"
                  onClick={() => setHealthExpanded((value) => !value)}
                  type="button"
                >
                  {healthExpanded ? "Sembunyikan detail" : "Lihat detail"}
                </button>
              )}
            </div>

            {healthExpanded && (
              <>
                {health.metrics.length > 0 && (
                  <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-2">
                    {health.metrics.map((metric) => (
                      <div
                        key={metric.key}
                        className="min-w-0 rounded-xl bg-background/70 px-3 py-2 ring-1 ring-foreground/5"
                      >
                        <dt className="text-xs text-muted-foreground">{metric.label}</dt>
                        <dd className="mt-0.5 text-sm font-medium tabular-nums">{metric.detail}</dd>
                      </div>
                    ))}
                  </dl>
                )}

                {health.reasons.length > 1 && (
                  <ul className="grid gap-1 text-muted-foreground">
                    {health.reasons.slice(1).map((reason) => (
                      <li key={reason}>{reason}</li>
                    ))}
                  </ul>
                )}

                {health.basisNote && (
                  <p className="text-xs text-muted-foreground">{health.basisNote}</p>
                )}

                {expense > 0 && remainingDays > 0 && (
                  <p className="tabular-nums text-xs text-muted-foreground">
                    Dengan laju {money(expense / elapsedDays)} per hari, pengeluaran siklus ini
                    diperkirakan {money(projectedExpense)}.
                  </p>
                )}
              </>
            )}
          </section>
        )}

        {activeDebts.length > 0 && (
          <Card className="order-9">
            <CardContent className="flex items-start gap-4 sm:items-center">
              <span
                className={cn(
                  "hidden size-11 shrink-0 place-items-center rounded-xl sm:grid xl:hidden",
                  outstanding("hutang") > balance
                    ? "bg-destructive/10 text-destructive"
                    : "bg-secondary text-muted-foreground",
                )}
              >
                <HugeiconsIcon icon={HandshakeIcon} />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="font-semibold">Kewajiban aktif</h2>
                <p className="mt-1 text-sm text-muted-foreground">Kekayaan bersih</p>
                <p className="text-xl font-semibold tabular-nums break-words">{money(netWorth)}</p>
                <p className="text-caption mt-1 tabular-nums">
                  Hutang {money(outstanding("hutang"))} · Piutang {money(outstanding("piutang"))}
                </p>
                {outstanding("hutang") > balance && (
                  <p className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-destructive">
                    <HugeiconsIcon icon={Invoice01Icon} className="size-3.5" />
                    Hutang melebihi saldo
                  </p>
                )}
              </div>
              <Button
                aria-label="Lihat kewajiban di Rencana"
                render={<Link search={{ tab: "debt" }} to="/app/planning" />}
                size="sm"
                variant="outline"
              >
                Lihat
              </Button>
            </CardContent>
          </Card>
        )}

        {hasCompare && hasCurrentCycleData && (
          <Card className="order-11">
            <CardHeader>
              <div>
                <CardTitle>Dibanding siklus lalu</CardTitle>
                <CardDescription>Pemasukan dan pengeluaran vs siklus sebelumnya.</CardDescription>
              </div>
              <Button render={<Link to="/app/reports" />} size="sm" variant="ghost">
                Laporan
              </Button>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1">
              <CycleCompare
                average={money(average(priorThreeCycles.map((item) => item.masuk)))}
                delta={percentChange(currentCycle.masuk, previousCycle.masuk)}
                goodWhenUp
                label="Pemasukan"
                value={money(currentCycle.masuk)}
              />
              <CycleCompare
                average={money(average(priorThreeCycles.map((item) => item.keluar)))}
                delta={percentChange(currentCycle.keluar, previousCycle.keluar)}
                label="Pengeluaran"
                value={money(currentCycle.keluar)}
              />
            </CardContent>
          </Card>
        )}
      </div>

      <div className="contents xl:flex xl:min-w-0 xl:flex-col xl:gap-5">
        {(overdueDebts.length > 0 || dueSubscriptions.length > 0) && (
          <Card className="order-5">
            <CardHeader>
              <CardTitle>Perlu perhatian</CardTitle>
            </CardHeader>
            <CardContent className="grid p-2">
              {overdueDebts.length > 0 && (
                <AttentionRow
                  detail="Tinjau sebelum menumpuk."
                  icon={UserIcon}
                  tab="debt"
                  title={`${overdueDebts.length} kewajiban lewat jatuh tempo`}
                  tone="bg-destructive/10 text-destructive"
                />
              )}
              {dueSubscriptions.length > 0 && (
                <AttentionRow
                  detail="Dalam 7 hari ke depan atau sudah lewat."
                  icon={Invoice01Icon}
                  tab="subscription"
                  title={`${dueSubscriptions.length} catatan rutin jatuh tempo`}
                  tone="bg-warning/12 text-warning"
                />
              )}
            </CardContent>
          </Card>
        )}

        {toBuy.length > 0 && (
          <Card className="order-6">
            <CardContent className="p-2">
              <AttentionRow
                detail={
                  toBuyEstimate > 0 ? `Perkiraan ${money(toBuyEstimate)}` : "Harga belum diisi."
                }
                icon={ShoppingBag01Icon}
                tab="shopping"
                title={`${toBuy.length} barang belum dibeli`}
                tone="bg-primary/10 text-primary"
              />
            </CardContent>
          </Card>
        )}

        <Card className="order-7">
          <CardHeader>
            <div>
              <CardTitle>Transaksi terbaru</CardTitle>
              <CardDescription>Aktivitas terakhir dari semua dompet.</CardDescription>
            </div>
            {data.transactions.length > 0 && (
              <Button render={<Link to="/app/transactions" />} size="sm" variant="ghost">
                Lihat semua
              </Button>
            )}
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-1">
            {data.transactions.slice(0, 5).map((item) => {
              const category = item.category_id ? categoriesById.get(item.category_id) : undefined
              const wallet = walletsById.get(item.wallet_id)
              const targetWallet = item.target_wallet_id
                ? walletsById.get(item.target_wallet_id)
                : undefined
              return (
                <div
                  className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 border-b py-3 last:border-0"
                  key={item.id}
                >
                  <span
                    className={cn(
                      "grid size-10 place-items-center rounded-xl",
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
                    <p
                      className="line-clamp-2 break-words text-sm font-medium"
                      title={item.description || item.category_name || "Transfer dompet"}
                    >
                      {item.description || item.category_name || "Transfer dompet"}
                    </p>
                    <p className="text-caption mt-1 break-words">
                      {category?.name ?? TRANSACTION_TYPE_LABELS[item.type]}
                      {wallet ? ` · ${wallet.name}` : ""}
                      {targetWallet ? ` → ${targetWallet.name}` : ""}
                    </p>
                  </div>
                  <div className="text-right">
                    <p
                      className={cn(
                        "text-sm font-semibold tabular-nums",
                        item.type === "income" && "text-success",
                        item.type === "expense" && "text-destructive",
                      )}
                    >
                      {formatTransactionAmount(item.type, item.amount, currency, hide)}
                    </p>
                    <p className="text-caption mt-1">{formatRelativeDate(item.transaction_date)}</p>
                  </div>
                </div>
              )
            })}
            {data.transactions.length === 0 && (
              <EmptyState
                action={
                  // Di desktop tombol yang sama sudah ada di atas halaman.
                  <div className="lg:hidden">
                    {data.wallets.length > 0 ? (
                      <TransactionDialog
                        categories={data.categories}
                        favorites={data.favorites}
                        recentTransactions={data.transactions}
                        wallets={data.wallets}
                      />
                    ) : (
                      <WalletDialog />
                    )}
                  </div>
                }
                description="Mulai catat pemasukan atau pengeluaranmu."
                icon={TransactionHistoryIcon}
                text="Belum ada transaksi"
              />
            )}
          </CardContent>
        </Card>

        {budgetAlerts.length > 0 && (
          <Card className="order-8">
            <CardHeader>
              <div>
                <CardTitle>Anggaran hampir penuh</CardTitle>
                <CardDescription>
                  Realisasi siklus ini terhadap batas yang kamu tetapkan.
                </CardDescription>
              </div>
              <Button render={<Link to="/app/planning" />} size="sm" variant="ghost">
                Atur
              </Button>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4">
              {budgetAlerts.slice(0, 3).map((budget) => (
                <div className="grid gap-2" key={budget.id}>
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="min-w-0 truncate font-medium" title={budget.category_name}>
                      {budget.category_name}
                    </span>
                    <span
                      className={cn(
                        "shrink-0 tabular-nums font-semibold",
                        budget.percent > 100 ? "text-destructive" : "text-warning",
                      )}
                    >
                      {budget.percent}%
                    </span>
                  </div>
                  <Progress
                    aria-label={`${budget.category_name}, ${budget.percent}% dari batas siklus`}
                    value={Math.min(budget.percent, 100)}
                  />
                  <p className="text-caption tabular-nums">
                    {budget.percent > 100
                      ? `Lebih ${money(budget.spent - budget.amount)}`
                      : `Tersisa ${money(budget.amount - budget.spent)}`}
                  </p>
                </div>
              ))}
              {budgetAlerts.length > 3 && (
                <Button
                  className="justify-self-start"
                  render={<Link to="/app/planning" />}
                  size="sm"
                  variant="ghost"
                >
                  Lihat {budgetAlerts.length - 3} lainnya di Rencana
                </Button>
              )}
            </CardContent>
          </Card>
        )}

        <Card className="order-10">
          <CardHeader className="flex-col sm:flex-row">
            <div>
              <CardTitle>
                {chartRange === "weekly" ? "Arus kas mingguan" : "Arus kas 6 siklus"}
              </CardTitle>
              <CardDescription>
                {chartRange === "weekly"
                  ? "Tujuh hari terakhir, per hari."
                  : "Perbandingan sesuai rentang laporanmu."}
              </CardDescription>
            </div>
            <SegmentedControl
              ariaLabel="Rentang arus kas"
              className="w-full shrink-0 sm:w-auto"
              itemClassName="flex flex-1 items-center justify-center px-2.5 sm:flex-none"
              onChange={setChartRange}
              options={chartRangeOptions}
              value={chartRange}
            />
          </CardHeader>
          <CardContent>
            {hasCashFlow ? (
              <div
                aria-describedby="cash-flow-summary"
                aria-label={
                  chartRange === "weekly"
                    ? "Grafik arus kas tujuh hari terakhir"
                    : `Grafik arus kas enam siklus, ${data.settings.cycle_length} bulan per siklus`
                }
                className="flex h-64 w-full min-w-0 flex-col"
                role="img"
              >
                <p className="sr-only" id="cash-flow-summary">
                  {chart
                    .map(
                      (item) =>
                        `${item.label}: pemasukan ${money(item.masuk)}, pengeluaran ${money(item.keluar)}`,
                    )
                    .join(". ")}
                </p>
                <div
                  aria-hidden
                  className="mb-2 flex items-center justify-end gap-4 text-xs text-muted-foreground"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-[var(--success)]" /> Pemasukan
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-4 border-t-2 border-dashed border-[var(--destructive)]" />{" "}
                    Pengeluaran
                  </span>
                </div>
                <div className="min-h-0 min-w-0 flex-1">
                  <ResponsiveContainer height="100%" width="100%">
                    <BarChart
                      accessibilityLayer={false}
                      data={chart}
                      margin={{ left: 0, right: 0, top: 16, bottom: 0 }}
                    >
                      <CartesianGrid
                        stroke="var(--border)"
                        strokeDasharray="3 6"
                        vertical={false}
                      />
                      <XAxis
                        axisLine={false}
                        dataKey="label"
                        fontSize={11}
                        interval={chartRange === "weekly" ? "preserveStartEnd" : 0}
                        minTickGap={24}
                        padding={{ left: 12, right: 12 }}
                        tick={{ fill: "var(--muted-foreground)" }}
                        tickLine={false}
                      />
                      <Tooltip formatter={(value) => money(Number(value))} />
                      <YAxis
                        axisLine={false}
                        tick={{ fill: "var(--muted-foreground)", fontSize: 10 }}
                        tickFormatter={(value) => formatCompactNumber(Number(value))}
                        tickLine={false}
                        width={44}
                      />
                      <Bar
                        dataKey="masuk"
                        fill="var(--success)"
                        name="Pemasukan"
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="keluar"
                        fill="var(--destructive)"
                        name="Pengeluaran"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            ) : (
              <EmptyState
                description="Grafik akan terisi setelah ada transaksi."
                icon={TransactionHistoryIcon}
                text="Belum ada arus kas"
              />
            )}
          </CardContent>
        </Card>
      </div>

      {data.wallets.length > 0 && (
        <div
          className={cn(
            "fixed right-4 bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+5rem)] z-40 transition-[translate,opacity] duration-normal lg:hidden",
            fabHidden &&
              "not-focus-within:pointer-events-none not-focus-within:translate-y-4 not-focus-within:opacity-0",
          )}
        >
          <TransactionDialog
            categories={data.categories}
            fab
            favorites={data.favorites}
            recentTransactions={data.transactions}
            wallets={data.wallets}
          />
        </div>
      )}
    </div>
  )
}
