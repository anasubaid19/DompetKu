import {
  Alert02Icon,
  BookOpen01Icon,
  ChevronDownIcon,
  ChevronRightIcon,
  Download01Icon,
  PaintBrush01Icon,
  Upload01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { createFileRoute, Link, useRouter } from "@tanstack/react-router"
import { type ChangeEvent, type FormEvent, useEffect, useState } from "react"
import { toast } from "sonner"
import { CsvImportDialog } from "@/components/csv-import-dialog"
import { CategoryDialog } from "@/components/finance-dialogs"
import { CategoryIndicator } from "@/components/finance-visuals"
import { FormField } from "@/components/form-field"
import { PageHeader } from "@/components/page-header"
import { PushReminderCard } from "@/components/push-reminder-card"
import { ThemeSwitch } from "@/components/theme-toggle"
import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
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
import { Select } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import {
  type Category,
  type CategoryTreeNode,
  getCategoryTree,
  getFinanceData,
  importFinanceData,
  type RestoreSummary,
  resetFinanceData,
  updateSettings,
} from "@/lib/finance.functions"
import { isSeedCategory } from "@/lib/finance-options"
import { cn, today, transactionsToCsv } from "@/lib/utils"

export const Route = createFileRoute("/_app/app/settings")({
  head: () => ({ meta: [{ title: "Pengaturan · DompetKu" }] }),
  loader: () => getFinanceData(),
  component: SettingsPage,
})

function SettingsPage() {
  const data = Route.useLoaderData()
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [lastRestore, setLastRestore] = useState<RestoreSummary | null>(null)

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPending(true)
    const form = new FormData(event.currentTarget)
    try {
      await updateSettings({
        data: {
          currency: String(form.get("currency")),
          cycle_start: Number(form.get("cycleStart")),
          cycle_length: Number(form.get("cycleLength")),
          hide_balance: form.get("hideBalance") === "on" ? 1 : 0,
        },
      })
      await router.invalidate()
      toast.success("Pengaturan disimpan")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Pengaturan gagal disimpan")
    } finally {
      setPending(false)
    }
  }

  function exportBackup() {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement("a")
    anchor.href = url
    anchor.download = `dompetku-backup-${today()}.json`
    anchor.click()
    URL.revokeObjectURL(url)
    toast.success("Backup JSON diunduh")
  }

  function exportTransactions() {
    const blob = new Blob(["\uFEFF", transactionsToCsv(data.transactions)], {
      type: "text/csv;charset=utf-8",
    })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement("a")
    anchor.href = url
    anchor.download = `dompetku-transaksi-${today()}.csv`
    anchor.click()
    URL.revokeObjectURL(url)
    toast.success("CSV transaksi diunduh")
  }

  async function importBackup(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ""
    if (!file) return
    try {
      const summary = await importFinanceData({ data: { json: await file.text() } })
      await router.invalidate()
      setLastRestore(summary)
      toast.success("Backup berhasil dipulihkan")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Backup gagal dipulihkan")
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6">
      <PageHeader
        action={
          <Button render={<Link to="/help" />} variant="outline">
            <HugeiconsIcon icon={BookOpen01Icon} /> Tutorial & FAQ
          </Button>
        }
        description="Atur mata uang, tanggal siklus, kategori, dan backup data."
        eyebrow="Preferensi akun"
        title="Pengaturan"
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Tampilan & privasi</CardTitle>
              <CardDescription>Preferensi finansial berlaku pada akunmu.</CardDescription>
            </div>
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
              <HugeiconsIcon icon={PaintBrush01Icon} />
            </span>
          </CardHeader>
          <CardContent className="pt-4 sm:pt-5">
            <form className="grid gap-3 sm:gap-5" onSubmit={save}>
              <div className="flex items-center justify-between gap-4 rounded-xl bg-secondary/55 px-3 py-2 sm:p-3">
                <div>
                  <p className="text-sm font-medium">Tema aplikasi</p>
                  <p className="text-caption mt-0.5">Tema terang atau gelap di perangkat ini</p>
                </div>
                <ThemeSwitch />
              </div>
              <div className="flex items-center justify-between gap-4 rounded-xl bg-secondary/55 px-3 py-2 sm:p-3">
                <div>
                  <p className="text-sm font-medium">Sembunyikan saldo</p>
                  <p className="text-caption mt-0.5">Sembunyikan nominal di seluruh aplikasi.</p>
                </div>
                <Switch
                  aria-label="Sembunyikan saldo"
                  defaultChecked={Boolean(data.settings.hide_balance)}
                  name="hideBalance"
                />
              </div>
              <FormField label="Mata uang">
                <Select defaultValue={data.settings.currency} name="currency">
                  <option value="IDR">Rupiah (IDR)</option>
                  <option value="USD">US Dollar (USD)</option>
                  <option value="MYR">Ringgit (MYR)</option>
                  <option value="JPY">Yen (JPY)</option>
                  <option value="EUR">Euro (EUR)</option>
                  <option value="GBP">Pound (GBP)</option>
                  <option value="SAR">Riyal (SAR)</option>
                </Select>
              </FormField>
              <FormField hint="Gunakan tanggal 1–28" label="Tanggal mulai siklus">
                <Input
                  defaultValue={data.settings.cycle_start}
                  max="28"
                  min="1"
                  name="cycleStart"
                  required
                  type="number"
                />
              </FormField>
              <FormField label="Rentang laporan">
                <Select defaultValue={data.settings.cycle_length} name="cycleLength">
                  <option value="1">1 bulan</option>
                  <option value="3">3 bulan</option>
                  <option value="6">6 bulan</option>
                </Select>
              </FormField>
              <Button disabled={pending} type="submit">
                {pending ? "Menyimpan…" : "Simpan pengaturan"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Kategori kustom</CardTitle>
              <CardDescription>
                Kategori bawaan dan milikmu sendiri. Gunakan kategori induk untuk membuat
                sub-kategori.
              </CardDescription>
            </div>
            <CategoryDialog categories={data.categories} />
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4">
            <div className="min-w-0">
              <p className="text-caption mb-2 uppercase tracking-wider">Pengeluaran</p>
              <CategoryTree
                categories={data.categories.filter((item) => item.type === "expense")}
                allCategories={data.categories}
                label="Kategori pengeluaran"
              />
            </div>
            <div className="min-w-0">
              <p className="text-caption mb-2 uppercase tracking-wider">Pemasukan</p>
              <CategoryTree
                categories={data.categories.filter((item) => item.type === "income")}
                allCategories={data.categories}
                label="Kategori pemasukan"
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Backup & restore</CardTitle>
              <CardDescription>JSON mencakup seluruh data finansial akunmu.</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            <Button onClick={exportBackup} variant="outline">
              <HugeiconsIcon icon={Download01Icon} /> Export JSON
            </Button>
            <label
              className={cn(
                buttonVariants({ variant: "outline" }),
                "relative focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 focus-within:ring-offset-background",
              )}
            >
              <HugeiconsIcon className="size-4" icon={Upload01Icon} /> Import JSON
              <input
                accept="application/json,.json"
                className="absolute inset-0 cursor-pointer opacity-0"
                onChange={importBackup}
                type="file"
              />
            </label>
            <Button className="sm:col-span-2" onClick={exportTransactions} variant="outline">
              <HugeiconsIcon icon={Download01Icon} /> Export CSV transaksi
            </Button>
            <CsvImportDialog
              categories={data.categories}
              currency={data.settings.currency}
              wallets={data.wallets}
            />
            <p className="text-caption sm:col-span-2">
              JSON untuk backup lengkap. CSV untuk membaca transaksi di aplikasi spreadsheet. Import
              JSON mengganti seluruh data finansial setelah file berhasil divalidasi.
            </p>
            {lastRestore && <RestoreSummaryView summary={lastRestore} />}
          </CardContent>
        </Card>

        <PushReminderCard />

        <Card className="ring-destructive/20">
          <CardHeader>
            <div>
              <CardTitle>Zona berbahaya</CardTitle>
              <CardDescription>
                Operasi ini tidak dapat dibatalkan tanpa file backup.
              </CardDescription>
            </div>
            <HugeiconsIcon className="size-5 text-destructive" icon={Alert02Icon} />
          </CardHeader>
          <CardContent>
            <ResetDialog />
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

// Shared by the expense and income trees so one does not overwrite the other,
// and mirrored to localStorage so expansion choices survive a reload.
const EXPANSION_KEY = "dompetku:category-expansion"
const categoryExpansion = new Map<string, boolean>(readStoredExpansion())

function readStoredExpansion(): [string, boolean][] {
  if (typeof window === "undefined") return []
  try {
    const stored = JSON.parse(window.localStorage.getItem(EXPANSION_KEY) ?? "{}")
    return Object.entries(stored).filter(
      (entry): entry is [string, boolean] => typeof entry[1] === "boolean",
    )
  } catch {
    return []
  }
}

function CategoryTree({
  categories,
  allCategories,
  label,
  level = 0,
}: {
  categories: Category[]
  allCategories: Category[]
  label?: string
  level?: number
}) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const tree = getCategoryTree(categories)

  useEffect(() => {
    setExpanded(Object.fromEntries(categoryExpansion))
  }, [])

  function toggleExpanded(id: string, next: boolean) {
    categoryExpansion.set(id, next)
    try {
      window.localStorage.setItem(
        EXPANSION_KEY,
        JSON.stringify(Object.fromEntries(categoryExpansion)),
      )
    } catch {
      // Storage unavailable; the in-memory map still covers this visit.
    }
    setExpanded((prev) => ({ ...prev, [id]: next }))
  }

  function renderNode(node: CategoryTreeNode, depth: number) {
    const hasChildren = node.children.length > 0
    const isExpanded = expanded[node.id] ?? true
    const seed = isSeedCategory(node.name, node.type)

    return (
      <li
        key={node.id}
        className={cn("min-w-0", depth > 0 && "ml-3 border-l border-border/70 pl-5")}
      >
        <div className="flex items-center gap-2">
          {hasChildren && (
            <button
              type="button"
              onClick={() => toggleExpanded(node.id, !isExpanded)}
              aria-label={`${isExpanded ? "Sembunyikan" : "Tampilkan"} sub-kategori ${node.name} (${node.children.length})`}
              className="relative inline-flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors before:absolute before:-inset-1.5 before:content-[''] hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/20 pointer-coarse:before:-inset-2.5"
              aria-expanded={isExpanded}
              aria-controls={`${node.id}-children`}
            >
              <HugeiconsIcon
                className="size-4 transition-transform"
                icon={isExpanded ? ChevronDownIcon : ChevronRightIcon}
              />
            </button>
          )}
          <span className="inline-flex min-w-0 max-w-full items-center gap-1">
            <Badge className="min-w-0 max-w-full gap-1.5">
              <CategoryIndicator category={node} />
              <span className="min-w-0 truncate" title={node.name}>
                {node.name}
              </span>
              {hasChildren && !isExpanded && (
                <span className="shrink-0 font-normal tabular-nums">({node.children.length})</span>
              )}
              {seed && <span className="sr-only">, kategori bawaan</span>}
            </Badge>
            {!seed && <CategoryDialog category={node} categories={allCategories} />}
          </span>
        </div>
        {hasChildren && (
          <ul id={`${node.id}-children`} className={cn("mt-1", !isExpanded && "hidden")}>
            {node.children.map((child) => renderNode(child, depth + 1))}
          </ul>
        )}
      </li>
    )
  }

  if (categories.length === 0) {
    return <p className="text-caption text-muted-foreground">Belum ada kategori</p>
  }

  return (
    <ul aria-label={label} className="grid gap-2">
      {tree.map((node) => renderNode(node, level))}
    </ul>
  )
}

function RestoreSummaryView({ summary }: { summary: RestoreSummary }) {
  const labels: Record<string, string> = {
    wallets: "Dompet",
    categories: "Kategori",
    transactions: "Transaksi",
    debts: "Hutang & piutang",
    budgets: "Anggaran",
    walletBudgets: "Anggaran dompet",
    savings: "Tabungan",
    subscriptions: "Langganan",
    shoppingItems: "Daftar belanja",
    favorites: "Favorit",
  }
  const skipped = summary.skipped.transactions
  return (
    <div className="grid gap-2 rounded-xl bg-secondary/55 p-4 sm:col-span-2">
      <p className="text-label">Hasil pemulihan terakhir</p>
      <ul className="grid gap-1 text-sm tabular-nums">
        {Object.entries(labels).map(([key, label]) => (
          <li className="flex items-center justify-between gap-3" key={key}>
            <span className="text-muted-foreground">{label}</span>
            <span className="font-medium">{summary.imported[key] ?? 0} dipulihkan</span>
          </li>
        ))}
      </ul>
      <p className="text-caption">
        {skipped > 0
          ? `${skipped} transaksi dilewati karena dompet tidak dikenal atau jenis tidak valid.`
          : "Tidak ada baris yang dilewati."}
      </p>
    </div>
  )
}

function ResetDialog() {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  async function reset() {
    try {
      await resetFinanceData()
      setOpen(false)
      await router.invalidate()
      toast.success("Data finansial telah direset")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Reset gagal")
    }
  }
  return (
    <Dialog onOpenChange={setOpen} open={open}>
      <DialogTrigger render={<Button variant="destructive" />}>
        Reset semua data finansial
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reset semua data?</DialogTitle>
          <DialogDescription>
            Dompet, transaksi, anggaran, tabungan, hutang/piutang, langganan, dan daftar belanja
            akan dihapus permanen. Akunmu tetap aktif.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button variant="ghost" />}>Batal</DialogClose>
          <Button onClick={reset} variant="destructive">
            Hapus semua data
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
