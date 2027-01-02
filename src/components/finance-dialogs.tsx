import { Add01Icon, Cancel01Icon, Delete02Icon, Edit02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useRouter } from "@tanstack/react-router"
import { type FormEvent, useId, useRef, useState } from "react"
import { toast } from "sonner"
import {
  CategorySelect,
  categoryIcons,
  InstitutionSelect,
  WalletSelect,
} from "@/components/finance-visuals"
import { FormField } from "@/components/form-field"
import { MoneyInput } from "@/components/money-input"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogFooterActions,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { SegmentedControl } from "@/components/ui/segmented-control"
import { Select } from "@/components/ui/select"
import { deleteFavorite, saveFavorite } from "@/lib/favorites.functions"
import {
  createCategory,
  createTransaction,
  createWallet,
  deleteCategory,
  deleteWallet,
  updateCategory,
  updateTransaction,
  updateWallet,
} from "@/lib/finance.functions"
import { CATEGORY_COLORS, CATEGORY_ICONS } from "@/lib/finance-options"
import type {
  Category as CategoryType,
  Favorite,
  FinanceTransaction as FinanceTransactionType,
  Wallet as WalletType,
} from "@/lib/finance-types"
import { cn, dateKey, formatNumberInput, parseNumberInput, today } from "@/lib/utils"

export function WalletDialog({
  wallet,
  className,
  variant,
  size,
  trigger,
  style,
  ariaLabel,
}: {
  wallet?: WalletType
  className?: string
  variant?: "default" | "outline" | "ghost" | "destructive"
  size?: "default" | "sm" | "lg" | "icon"
  trigger?: React.ReactNode
  style?: React.CSSProperties
  ariaLabel?: string
} = {}) {
  const router = useRouter()
  const formId = useId()
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const [confirmingDelete, setConfirmingDelete] = useState(false)

  function changeOpen(nextOpen: boolean) {
    setOpen(nextOpen)
    if (!nextOpen) setConfirmingDelete(false)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPending(true)
    const form = new FormData(event.currentTarget)
    try {
      const name = String(form.get("name"))
      const icon = String(form.get("icon"))
      const actual = String(form.get("actualBalance") ?? "").trim()
      if (wallet) {
        await updateWallet({
          data: {
            id: wallet.id,
            name,
            icon,
            balance: actual ? parseNumberInput(actual) : undefined,
            recordAdjustment: form.get("record") === "on",
          },
        })
      } else {
        await createWallet({
          data: {
            name,
            icon,
            type: form.get("type") === "saving" ? "saving" : "daily",
            balance: parseNumberInput(form.get("balance")),
          },
        })
      }
      toast.success(wallet ? "Dompet diperbarui" : "Dompet dibuat")
      setOpen(false)
      await router.invalidate()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Dompet gagal disimpan")
    } finally {
      setPending(false)
    }
  }

  async function remove() {
    if (!wallet) return
    setPending(true)
    try {
      await deleteWallet({ data: { id: wallet.id } })
      changeOpen(false)
      await router.invalidate()
      toast.success("Dompet dihapus", {
        action: {
          label: "Urungkan",
          onClick: () => {
            void createWallet({
              data: {
                name: wallet.name,
                type: wallet.type,
                balance: wallet.balance,
                color: wallet.color,
                icon: wallet.icon,
              },
            }).then(() => router.invalidate())
          },
        },
      })
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Dompet gagal dihapus")
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog onOpenChange={changeOpen} open={open}>
      <DialogTrigger
        render={
          <Button
            aria-label={ariaLabel ?? (wallet && !trigger ? `Edit ${wallet.name}` : undefined)}
            className={className}
            size={size ?? (wallet && !trigger ? "icon" : "default")}
            style={style}
            variant={variant ?? (wallet && !trigger ? "ghost" : "outline")}
          />
        }
      >
        {trigger ?? (
          <>
            <HugeiconsIcon icon={wallet ? Edit02Icon : Add01Icon} /> {!wallet && "Tambah dompet"}
          </>
        )}
      </DialogTrigger>
      <DialogContent>
        {confirmingDelete && wallet ? (
          <>
            <DialogHeader>
              <DialogTitle>Hapus dompet?</DialogTitle>
              <DialogDescription>
                Dompet {wallet.name} akan dihapus permanen. Dompet yang masih memiliki transaksi
                tidak dapat dihapus.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button
                autoFocus
                disabled={pending}
                onClick={() => setConfirmingDelete(false)}
                variant="ghost"
              >
                Kembali
              </Button>
              <Button disabled={pending} onClick={remove} variant="destructive">
                <HugeiconsIcon icon={Delete02Icon} />
                {pending ? "Menghapus…" : "Hapus dompet"}
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>{wallet ? "Edit dompet" : "Dompet baru"}</DialogTitle>
              <DialogDescription>
                {wallet
                  ? "Ubah nama atau logo, atau sesuaikan saldo dengan rekening."
                  : "Tambahkan rekening, uang tunai, atau dompet khusus tabungan."}
              </DialogDescription>
            </DialogHeader>
            <form className="grid gap-5" id={formId} onSubmit={submit}>
              <FormField label="Nama dompet">
                <Input
                  autoFocus
                  defaultValue={wallet?.name}
                  maxLength={60}
                  name="name"
                  placeholder="Contoh: BCA Utama"
                  required
                />
              </FormField>
              <FormField hint="Opsional" label="Bank atau e-wallet">
                <InstitutionSelect defaultValue={wallet?.icon} />
              </FormField>
              {wallet && (
                <div className="grid gap-2">
                  <FormField hint="Kosongkan jika saldo sudah benar" label="Saldo sebenarnya">
                    <Input
                      inputMode="numeric"
                      name="actualBalance"
                      onInput={(event) => {
                        event.currentTarget.value = formatNumberInput(event.currentTarget.value)
                      }}
                      pattern="[0-9.]*"
                      placeholder="Sesuai rekening"
                    />
                  </FormField>
                  <label className="flex min-h-11 items-center gap-2.5 text-sm">
                    <input
                      className="size-5 shrink-0 accent-primary"
                      defaultChecked
                      name="record"
                      type="checkbox"
                    />
                    Catat selisihnya sebagai transaksi
                  </label>
                </div>
              )}
              {!wallet && (
                <>
                  <FormField label="Jenis">
                    <Select defaultValue="daily" name="type">
                      <option value="daily">Dompet harian</option>
                      <option value="saving">Dompet tabungan</option>
                    </Select>
                  </FormField>
                  <FormField hint="Tidak boleh negatif" label="Saldo awal">
                    <MoneyInput defaultValue={0} min="0" name="balance" required />
                  </FormField>
                </>
              )}
            </form>
            <DialogFooter
              className={wallet ? "max-sm:flex-col-reverse sm:justify-between" : undefined}
            >
              {wallet && (
                <Button
                  className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                  disabled={pending}
                  onClick={() => setConfirmingDelete(true)}
                  variant="ghost"
                >
                  <HugeiconsIcon icon={Delete02Icon} />
                  Hapus dompet
                </Button>
              )}
              <DialogFooterActions>
                <DialogClose render={<Button variant="ghost" />}>Batal</DialogClose>
                <Button disabled={pending} form={formId} type="submit">
                  {pending ? "Menyimpan…" : wallet ? "Simpan perubahan" : "Simpan dompet"}
                </Button>
              </DialogFooterActions>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

export function CategoryDialog({
  type,
  category,
  categories: allCategories = [],
}: {
  type?: "expense" | "income"
  category?: CategoryType
  categories?: CategoryType[]
} = {}) {
  const router = useRouter()
  const formId = useId()
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const [color, setColor] = useState(category?.color ?? "violet")
  const [icon, setIcon] = useState(category?.icon ?? "receipt")
  const [parentId, setParentId] = useState(category?.parent_id ?? "")
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [categoryType, setCategoryType] = useState<"expense" | "income">(
    category?.type ?? type ?? "expense",
  )

  // Only root categories can become parents, so nesting stays one level deep
  const potentialParents = allCategories.filter(
    (c) => c.type === categoryType && !c.parent_id && c.id !== category?.id,
  )

  function changeOpen(nextOpen: boolean) {
    setOpen(nextOpen)
    if (nextOpen) {
      setColor(category?.color ?? "violet")
      setIcon(category?.icon ?? "receipt")
      setParentId(category?.parent_id ?? "")
      setCategoryType(category?.type ?? type ?? "expense")
    } else {
      setConfirmingDelete(false)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    event.stopPropagation()
    setPending(true)
    const form = new FormData(event.currentTarget)
    try {
      if (category) {
        await updateCategory({
          data: {
            id: category.id,
            name: String(form.get("name")),
            color,
            icon,
            parentId: parentId || null,
          },
        })
      } else {
        await createCategory({
          data: {
            name: String(form.get("name")),
            type: categoryType,
            color,
            icon,
            parentId: parentId || undefined,
          },
        })
      }
      setOpen(false)
      await router.invalidate()
      toast.success(category ? "Kategori diperbarui" : "Kategori ditambahkan")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Kategori gagal disimpan")
    } finally {
      setPending(false)
    }
  }

  async function remove() {
    if (!category) return
    setPending(true)
    try {
      await deleteCategory({ data: { id: category.id } })
      changeOpen(false)
      await router.invalidate()
      toast.success("Kategori dihapus", {
        action: {
          label: "Urungkan",
          onClick: () => {
            void createCategory({
              data: {
                name: category.name,
                type: category.type,
                color: category.color,
                icon: category.icon,
                parentId: category.parent_id ?? undefined,
              },
            }).then(() => router.invalidate())
          },
        },
      })
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Kategori gagal dihapus")
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog onOpenChange={changeOpen} open={open}>
      <DialogTrigger
        render={
          <Button
            aria-label={
              category
                ? `Edit ${category.name}`
                : type
                  ? `Tambah kategori ${type === "income" ? "pemasukan" : "pengeluaran"}`
                  : "Tambah kategori"
            }
            size="icon"
            variant={category ? "ghost" : "outline"}
          />
        }
      >
        <HugeiconsIcon icon={category ? Edit02Icon : Add01Icon} />
      </DialogTrigger>
      <DialogContent>
        {confirmingDelete && category ? (
          <>
            <DialogHeader>
              <DialogTitle>Hapus kategori?</DialogTitle>
              <DialogDescription>
                Kategori {category.name} akan dihapus permanen. Kategori yang masih dipakai
                transaksi, anggaran, atau langganan tidak dapat dihapus.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button
                autoFocus
                disabled={pending}
                onClick={() => setConfirmingDelete(false)}
                variant="ghost"
              >
                Kembali
              </Button>
              <Button disabled={pending} onClick={remove} variant="destructive">
                <HugeiconsIcon icon={Delete02Icon} />
                {pending ? "Menghapus…" : "Hapus kategori"}
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>{category ? "Edit kategori" : "Kategori baru"}</DialogTitle>
              <DialogDescription>
                {category
                  ? "Perbarui nama, warna, ikon, dan kategori induk tanpa mengubah jenis kategori."
                  : "Gunakan nama singkat yang mudah ditemukan saat mencatat transaksi."}
              </DialogDescription>
            </DialogHeader>
            <form className="grid gap-5" id={formId} onSubmit={submit}>
              <FormField label="Nama kategori">
                <Input
                  autoFocus
                  defaultValue={category?.name}
                  maxLength={50}
                  name="name"
                  required
                />
              </FormField>
              {!type && !category && (
                <FormField label="Jenis">
                  <Select
                    name="type"
                    onChange={(event) => {
                      setCategoryType(event.target.value as "expense" | "income")
                      setParentId("")
                    }}
                    value={categoryType}
                  >
                    <option value="expense">Pengeluaran</option>
                    <option value="income">Pemasukan</option>
                  </Select>
                </FormField>
              )}
              {potentialParents.length > 0 && (
                <FormField label="Kategori induk" hint="Opsional, untuk membuat sub-kategori">
                  <Select
                    name="parentId"
                    value={parentId}
                    onChange={(e) => {
                      setParentId(e.target.value)
                      const parent = allCategories.find((c) => c.id === e.target.value)
                      if (parent) {
                        setColor(parent.color)
                        setIcon(parent.icon)
                      }
                    }}
                  >
                    <option value="">Tidak ada (kategori utama)</option>
                    {potentialParents.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                </FormField>
              )}
              <fieldset className="grid gap-2">
                <legend className="text-label">Warna aksen</legend>
                <div className="flex flex-wrap gap-2">
                  {CATEGORY_COLORS.map((option) => (
                    <button
                      aria-label={option.label}
                      aria-pressed={color === option.value}
                      className={cn(
                        "grid size-11 place-items-center rounded-xl border transition-[border-color,box-shadow] focus-visible:ring-3 focus-visible:ring-ring/20",
                        color === option.value
                          ? "border-ring ring-2 ring-ring/20"
                          : "border-border",
                      )}
                      key={option.value}
                      onClick={() => setColor(option.value)}
                      title={option.label}
                      type="button"
                    >
                      <span className={cn("size-3 rounded-full", option.className)} />
                    </button>
                  ))}
                </div>
              </fieldset>
              <fieldset className="grid gap-2">
                <legend className="text-label">Ikon</legend>
                <div className="grid grid-cols-[repeat(auto-fill,2.75rem)] gap-2">
                  {CATEGORY_ICONS.map((option) => (
                    <button
                      aria-label={option.label}
                      aria-pressed={icon === option.value}
                      className={cn(
                        "grid size-11 place-items-center rounded-xl border text-muted-foreground transition-[border-color,color,box-shadow] focus-visible:ring-3 focus-visible:ring-ring/20",
                        icon === option.value
                          ? "border-ring bg-primary/10 text-primary ring-2 ring-ring/20"
                          : "border-border hover:bg-secondary",
                      )}
                      key={option.value}
                      onClick={() => setIcon(option.value)}
                      title={option.label}
                      type="button"
                    >
                      <HugeiconsIcon className="size-5" icon={categoryIcons[option.value]} />
                    </button>
                  ))}
                </div>
              </fieldset>
            </form>
            <DialogFooter
              className={category ? "max-sm:flex-col-reverse sm:justify-between" : undefined}
            >
              {category && (
                <Button
                  className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                  disabled={pending}
                  onClick={() => setConfirmingDelete(true)}
                  variant="ghost"
                >
                  <HugeiconsIcon icon={Delete02Icon} />
                  Hapus kategori
                </Button>
              )}
              <DialogFooterActions>
                <DialogClose render={<Button variant="ghost" />}>Batal</DialogClose>
                <Button disabled={pending} form={formId} type="submit">
                  {pending
                    ? category
                      ? "Menyimpan…"
                      : "Menambahkan…"
                    : category
                      ? "Simpan perubahan"
                      : "Tambah kategori"}
                </Button>
              </DialogFooterActions>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

export function TransactionDialog({
  wallets,
  categories,
  recentTransactions = [],
  favorites = [],
  transaction,
  fab = false,
}: {
  wallets: WalletType[]
  categories: CategoryType[]
  favorites?: Favorite[]
  recentTransactions?: FinanceTransactionType[]
  transaction?: FinanceTransactionType
  fab?: boolean
}) {
  const router = useRouter()
  const formId = useId()
  const categoryFieldId = useId()
  const amountRef = useRef<HTMLInputElement>(null)
  const dateRef = useRef<HTMLInputElement>(null)
  const descriptionRef = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const [type, setType] = useState<"expense" | "income" | "transfer">(
    transaction?.type ?? "expense",
  )
  const [preset, setPreset] = useState<Favorite | null>(null)
  const initial = preset ?? transaction

  const favoriteName = (favorite: Favorite) =>
    favorite.description ||
    categories.find((category) => category.id === favorite.category_id)?.name ||
    "Transfer"

  async function removeFavorite(favorite: Favorite) {
    try {
      await deleteFavorite({ data: { id: favorite.id } })
      await router.invalidate()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Favorit gagal dihapus")
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPending(true)
    const form = new FormData(event.currentTarget)
    try {
      const data = {
        type,
        amount: parseNumberInput(form.get("amount")),
        fee: parseNumberInput(form.get("fee")),
        walletId: String(form.get("walletId")),
        targetWalletId: String(form.get("targetWalletId") ?? ""),
        categoryId: String(form.get("categoryId") ?? ""),
        description: String(form.get("description") ?? ""),
        date: String(form.get("date")),
      }
      if (transaction) await updateTransaction({ data: { ...data, id: transaction.id } })
      else await createTransaction({ data })
      toast.success(transaction ? "Transaksi diperbarui" : "Transaksi dicatat")
      if (form.get("favorite") === "on") {
        // The transaction is already saved, so a failure here must not look like one.
        await saveFavorite({ data }).catch((error) =>
          toast.error(error instanceof Error ? error.message : "Favorit gagal disimpan"),
        )
      }
      setOpen(false)
      await router.invalidate()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Transaksi gagal disimpan")
    } finally {
      setPending(false)
    }
  }

  const validCategories = categories.filter((category) => category.type === type)
  const recentForType = recentTransactions.filter((item) => item.type === type)
  const quickAmounts = [
    ...new Set(recentForType.map((item) => item.amount)),
    50_000,
    100_000,
    250_000,
  ].slice(0, 3)
  const quickNotes = [
    ...new Set(recentForType.map((item) => item.description.trim()).filter(Boolean)),
  ].slice(0, 3)

  function setYesterday() {
    const yesterday = new Date()
    yesterday.setDate(yesterday.getDate() - 1)
    if (dateRef.current) dateRef.current.value = dateKey(yesterday)
  }

  return (
    <Dialog
      onOpenChange={(value) => {
        setOpen(value)
        if (value) {
          setType(transaction?.type ?? "expense")
          setPreset(null)
        }
      }}
      open={open}
    >
      <DialogTrigger
        render={
          <Button
            aria-label={transaction ? "Edit transaksi" : "Catat transaksi"}
            className={
              fab && !transaction ? "size-14 rounded-full shadow-xl shadow-primary/25" : undefined
            }
            disabled={wallets.length === 0}
            size={transaction ? "icon" : fab ? "icon" : "default"}
            variant={transaction ? "ghost" : "default"}
          />
        }
      >
        <HugeiconsIcon
          className={fab && !transaction ? "size-6" : undefined}
          icon={transaction ? Edit02Icon : Add01Icon}
        />
        {!transaction && !fab && "Catat transaksi"}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{transaction ? "Edit transaksi" : "Catat transaksi"}</DialogTitle>
          <DialogDescription>
            Saldo dompet akan diperbarui langsung setelah transaksi tersimpan.
          </DialogDescription>
        </DialogHeader>
        {transaction?.shopping_item_id ? (
          <p className="rounded-xl bg-secondary p-3 text-sm">
            Pengeluaran dari daftar belanja, jadi jenisnya tidak bisa diganti.
          </p>
        ) : (
          <SegmentedControl
            ariaLabel="Jenis transaksi"
            className="grid grid-cols-3"
            itemClassName="w-full px-2"
            onChange={setType}
            options={[
              { label: "Pengeluaran", value: "expense" },
              { label: "Pemasukan", value: "income" },
              { label: "Transfer", value: "transfer" },
            ]}
            value={type}
          />
        )}
        {!transaction && favorites.length > 0 && (
          <div className="grid gap-2">
            <p className="text-label">Favorit</p>
            <ul className="flex flex-wrap gap-2">
              {favorites.map((favorite) => (
                <li className="flex min-w-0 max-w-full items-center gap-0.5" key={favorite.id}>
                  <Button
                    aria-pressed={preset?.id === favorite.id}
                    className="h-auto min-h-9 min-w-0 whitespace-normal py-2 text-left pointer-coarse:min-h-11"
                    onClick={() => {
                      setType(favorite.type)
                      setPreset(favorite)
                    }}
                    size="sm"
                    type="button"
                    variant={preset?.id === favorite.id ? "default" : "outline"}
                  >
                    {favoriteName(favorite)} · {formatNumberInput(favorite.amount)}
                  </Button>
                  <Button
                    aria-label={`Hapus favorit ${favoriteName(favorite)}`}
                    className="shrink-0 text-muted-foreground pointer-coarse:size-11"
                    onClick={() => removeFavorite(favorite)}
                    size="icon"
                    type="button"
                    variant="ghost"
                  >
                    <HugeiconsIcon icon={Cancel01Icon} />
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )}
        {/* Remounts so the uncontrolled fields pick up the chosen favorite. */}
        <form className="grid gap-5" id={formId} key={preset?.id} onSubmit={submit}>
          <div className="grid gap-2">
            <FormField label="Nominal">
              <Input
                defaultValue={formatNumberInput(initial?.amount)}
                inputMode="numeric"
                name="amount"
                onInput={(event) => {
                  event.currentTarget.value = formatNumberInput(event.currentTarget.value)
                }}
                pattern="[0-9.]*"
                placeholder="0"
                ref={amountRef}
                required
              />
            </FormField>
            {!transaction && (
              <fieldset className="flex flex-wrap gap-2 border-0 p-0">
                <legend className="sr-only">Nominal cepat</legend>
                {quickAmounts.map((amount) => (
                  <Button
                    className="h-9 tabular-nums"
                    key={amount}
                    onClick={() => {
                      if (amountRef.current) amountRef.current.value = formatNumberInput(amount)
                    }}
                    size="sm"
                    type="button"
                    variant="outline"
                  >
                    {formatNumberInput(amount)}
                  </Button>
                ))}
              </fieldset>
            )}
          </div>
          <FormField label={type === "income" ? "Dompet tujuan" : "Dompet sumber"}>
            <WalletSelect
              defaultValue={initial?.wallet_id}
              name="walletId"
              required
              wallets={wallets}
            />
          </FormField>
          {type === "expense" && (
            <FormField hint="Isi jika kirim uang dan kena biaya" label="Biaya transfer">
              <Input
                defaultValue={formatNumberInput(initial?.fee ?? 0)}
                inputMode="numeric"
                name="fee"
                onInput={(event) => {
                  event.currentTarget.value = formatNumberInput(event.currentTarget.value)
                }}
                pattern="[0-9.]*"
              />
            </FormField>
          )}
          {type === "transfer" ? (
            <>
              <FormField label="Dompet tujuan">
                <WalletSelect
                  defaultValue={initial?.target_wallet_id ?? ""}
                  name="targetWalletId"
                  required
                  wallets={wallets}
                />
              </FormField>
              <FormField label="Biaya transfer">
                <Input
                  defaultValue={formatNumberInput(initial?.fee ?? 0)}
                  inputMode="numeric"
                  name="fee"
                  onInput={(event) => {
                    event.currentTarget.value = formatNumberInput(event.currentTarget.value)
                  }}
                  pattern="[0-9.]*"
                />
              </FormField>
            </>
          ) : (
            <div className="grid gap-2">
              <label className="text-label" htmlFor={categoryFieldId}>
                Kategori
              </label>
              <div className="flex gap-2">
                <div className="min-w-0 flex-1">
                  <CategorySelect
                    categories={validCategories}
                    defaultValue={initial?.category_id}
                    id={categoryFieldId}
                    key={type}
                    name="categoryId"
                    required
                  />
                </div>
                <CategoryDialog categories={validCategories} type={type} />
              </div>
            </div>
          )}
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="grid gap-2">
              <FormField label="Tanggal">
                <Input
                  defaultValue={transaction?.transaction_date ?? today()}
                  name="date"
                  ref={dateRef}
                  required
                  type="date"
                />
              </FormField>
              {!transaction && (
                <Button
                  className="h-9 justify-self-start"
                  onClick={setYesterday}
                  size="sm"
                  type="button"
                  variant="outline"
                >
                  Kemarin
                </Button>
              )}
            </div>
            <div className="grid gap-2">
              <FormField label="Catatan">
                <Input
                  defaultValue={initial?.description}
                  maxLength={240}
                  name="description"
                  placeholder="Opsional"
                  ref={descriptionRef}
                />
              </FormField>
              {!transaction && quickNotes.length > 0 && (
                <fieldset className="flex flex-wrap gap-2 border-0 p-0">
                  <legend className="sr-only">Catatan terakhir</legend>
                  {quickNotes.map((note) => (
                    <Button
                      className="h-auto min-h-9 max-w-full whitespace-normal py-2 text-left"
                      key={note}
                      onClick={() => {
                        if (descriptionRef.current) descriptionRef.current.value = note
                      }}
                      size="sm"
                      title={note}
                      type="button"
                      variant="outline"
                    >
                      {note}
                    </Button>
                  ))}
                </fieldset>
              )}
            </div>
          </div>
          <label className="flex min-h-11 items-center gap-2.5 text-sm">
            <input className="size-5 accent-primary" name="favorite" type="checkbox" />
            Simpan sebagai favorit
          </label>
        </form>
        <DialogFooter>
          <DialogClose render={<Button variant="ghost" />}>Batal</DialogClose>
          <Button disabled={pending} form={formId} type="submit">
            {pending ? "Menyimpan…" : transaction ? "Simpan perubahan" : "Simpan transaksi"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
