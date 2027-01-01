import { Upload01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useRouter } from "@tanstack/react-router"
import { type ChangeEvent, type FormEvent, useId, useState } from "react"
import { toast } from "sonner"
import { FormField } from "@/components/form-field"
import { Button } from "@/components/ui/button"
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
import { type ColumnMapping, guessMapping, mapRows, parseCsv } from "@/lib/csv-import"
import type { Category, Wallet } from "@/lib/finance-types"
import { importBankTransactions } from "@/lib/import.functions"
import { formatMoney } from "@/lib/utils"

const COLUMNS: { key: keyof ColumnMapping; label: string }[] = [
  { key: "date", label: "Kolom tanggal" },
  { key: "description", label: "Kolom keterangan" },
  { key: "amount", label: "Kolom nominal (satu kolom)" },
  { key: "direction", label: "Kolom jenis (DB/CR)" },
  { key: "debit", label: "Kolom uang keluar" },
  { key: "credit", label: "Kolom uang masuk" },
]

export function CsvImportDialog({
  wallets,
  categories,
  currency,
}: {
  wallets: Wallet[]
  categories: Category[]
  currency: string
}) {
  const router = useRouter()
  const formId = useId()
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const [table, setTable] = useState<string[][]>([])
  const [mapping, setMapping] = useState<ColumnMapping | null>(null)

  const [header = [], ...body] = table
  const result = mapping ? mapRows(body, mapping) : null

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    if (file.size > 1_000_000) {
      toast.error("File lebih dari 1 MB, bagi menjadi beberapa file")
      return
    }
    const rows = parseCsv(await file.text())
    if (rows.length < 2) {
      toast.error("File tidak berisi judul kolom dan data")
      return
    }
    setTable(rows)
    setMapping(guessMapping(rows[0]))
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!result) return
    setPending(true)
    const form = new FormData(event.currentTarget)
    try {
      const summary = await importBankTransactions({
        data: {
          walletId: String(form.get("walletId")),
          rows: result.rows,
          adjustBalance: form.get("balance") === "adjust",
          expenseCategoryId: String(form.get("expenseCategoryId")),
          incomeCategoryId: String(form.get("incomeCategoryId")),
        },
      })
      await router.invalidate()
      toast.success(
        `${summary.imported} transaksi diimpor, ${summary.duplicates} sudah tercatat sebelumnya`,
      )
      setOpen(false)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Mutasi gagal diimpor")
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog
      onOpenChange={(value) => {
        setOpen(value)
        if (value) {
          setTable([])
          setMapping(null)
        }
      }}
      open={open}
    >
      <DialogTrigger
        render={
          <Button className="sm:col-span-2" disabled={wallets.length === 0} variant="outline" />
        }
      >
        <HugeiconsIcon icon={Upload01Icon} /> Impor mutasi bank (CSV)
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Impor mutasi bank</DialogTitle>
          <DialogDescription>
            Pilih file CSV, lalu cocokkan kolomnya. Tanggal dibaca dengan urutan hari, bulan, tahun.
          </DialogDescription>
        </DialogHeader>
        <form className="grid gap-4" id={formId} onSubmit={submit}>
          <FormField label="File CSV">
            <Input accept=".csv,text/csv,text/plain" onChange={choose} type="file" />
          </FormField>
          {mapping && result && (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                {COLUMNS.map((column) => (
                  <FormField key={column.key} label={column.label}>
                    <Select
                      onChange={(event) =>
                        setMapping({ ...mapping, [column.key]: Number(event.target.value) })
                      }
                      value={mapping[column.key]}
                    >
                      <option value={-1}>Tidak ada</option>
                      {header.map((name, index) => (
                        // biome-ignore lint/suspicious/noArrayIndexKey: columns never reorder
                        <option key={index} value={index}>
                          {name || `Kolom ${index + 1}`}
                        </option>
                      ))}
                    </Select>
                  </FormField>
                ))}
              </div>
              <FormField label="Dompet">
                <Select name="walletId" required>
                  <option value="">Pilih dompet</option>
                  {wallets.map((wallet) => (
                    <option key={wallet.id} value={wallet.id}>
                      {wallet.name}
                    </option>
                  ))}
                </Select>
              </FormField>
              <div className="grid gap-3 sm:grid-cols-2">
                {(["expense", "income"] as const).map((type) => (
                  <FormField
                    key={type}
                    label={type === "expense" ? "Kategori pengeluaran" : "Kategori pemasukan"}
                  >
                    <Select name={`${type}CategoryId`}>
                      <option value="">Tanpa kategori</option>
                      {categories
                        .filter((category) => category.type === type)
                        .map((category) => (
                          <option key={category.id} value={category.id}>
                            {category.name}
                          </option>
                        ))}
                    </Select>
                  </FormField>
                ))}
              </div>
              <fieldset className="grid gap-1 border-0 p-0">
                <legend className="text-label mb-1">Saldo dompet</legend>
                <label className="flex min-h-11 items-center gap-2.5 text-sm">
                  <input
                    className="size-5 shrink-0 accent-primary"
                    defaultChecked
                    name="balance"
                    type="radio"
                    value="keep"
                  />
                  Sudah sesuai, cukup catat transaksinya
                </label>
                <label className="flex min-h-11 items-center gap-2.5 text-sm">
                  <input
                    className="size-5 shrink-0 accent-primary"
                    name="balance"
                    type="radio"
                    value="adjust"
                  />
                  Tambah dan kurangi saldo sesuai mutasi
                </label>
              </fieldset>
              <div aria-live="polite" className="grid gap-2">
                <p className="text-label tabular-nums">
                  {result.rows.length} baris siap diimpor
                  {result.invalid > 0 && `, ${result.invalid} baris dilewati karena tidak terbaca`}
                </p>
                <ul className="grid gap-1">
                  {result.rows.slice(0, 5).map((row, index) => (
                    <li
                      className="flex items-start justify-between gap-3 rounded-xl bg-secondary/55 p-3 text-sm"
                      // biome-ignore lint/suspicious/noArrayIndexKey: preview rows are static
                      key={index}
                    >
                      <span className="min-w-0 break-words">
                        {row.description || "Tanpa keterangan"}
                        <span className="text-caption block">{row.date}</span>
                      </span>
                      <span className="shrink-0 tabular-nums">
                        {row.type === "expense" ? "Keluar " : "Masuk "}
                        {formatMoney(row.amount, currency)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </>
          )}
        </form>
        <DialogFooter>
          <DialogClose render={<Button variant="ghost" />}>Batal</DialogClose>
          <Button disabled={pending || !result?.rows.length} form={formId} type="submit">
            {pending ? "Mengimpor…" : "Impor transaksi"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
