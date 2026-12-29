import {
  Add01Icon,
  Delete02Icon,
  Edit02Icon,
  ShoppingBag01Icon,
  Tick02Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useRouter } from "@tanstack/react-router"
import { type FormEvent, type ReactNode, useId, useRef, useState } from "react"
import { toast } from "sonner"
import { EmptyState } from "@/components/empty-state"
import { WalletDialog } from "@/components/finance-dialogs"
import {
  CategoryLabel,
  CategorySelect,
  WalletLabel,
  WalletSelect,
} from "@/components/finance-visuals"
import { FormField } from "@/components/form-field"
import { MoneyInput } from "@/components/money-input"
import { SectionHeading } from "@/components/section-heading"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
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
import type { FinanceData, ShoppingItem } from "@/lib/finance-types"
import {
  buyShoppingItem,
  clearBoughtItems,
  createShoppingItem,
  deleteShoppingItem,
  unbuyShoppingItem,
  updateShoppingItem,
} from "@/lib/shopping.functions"
import { cn, parseNumberInput, today } from "@/lib/utils"

type Money = (value: number) => string

type ActionOptions = {
  success: string
  failure: string
  undo?: () => Promise<void>
  onDone?: () => void
  /** Check control to focus once it mounts, as `open:id` or `bought:id`. */
  focusNext?: string
}

// Ticking moves the row to the other group and mounts a new control, so focus has to follow it.
let pendingFocus: string | null = null

function focusWhenMoved(key: string) {
  return (mark: HTMLSpanElement | null) => {
    if (!mark || pendingFocus !== key) return
    pendingFocus = null
    // The closing dialog also restores focus, so wait until it is done.
    setTimeout(() => {
      const control = mark.closest("button")
      control?.focus({ preventScroll: true })
      // Only keyboard users need the page to follow; for touch it would jump.
      if (control?.matches(":focus-visible")) control.scrollIntoView({ block: "center" })
    }, 50)
  }
}

function useShoppingAction() {
  const router = useRouter()
  const busy = useRef(false)
  const [pending, setPending] = useState(false)

  async function run(action: () => Promise<void>, options: ActionOptions) {
    if (busy.current) return
    busy.current = true
    setPending(true)
    try {
      await action()
      options.onDone?.()
      pendingFocus = options.focusNext ?? null
      await router.invalidate()
      const { undo } = options
      toast.success(options.success, {
        action: undo
          ? {
              label: "Urungkan",
              onClick: () =>
                void run(undo, {
                  success: "Perubahan diurungkan",
                  failure: "Perubahan gagal diurungkan",
                }),
            }
          : undefined,
      })
    } catch (error) {
      toast.error(error instanceof Error ? error.message : options.failure)
    } finally {
      busy.current = false
      setPending(false)
    }
  }

  return { pending, run }
}

export function ShoppingList({
  data,
  money,
  query,
}: {
  data: FinanceData
  money: Money
  query: string
}) {
  const items = data.shoppingItems.filter((item) => item.name.toLowerCase().includes(query))
  const open = items.filter((item) => !item.transaction_id)
  const bought = items.filter((item) => item.transaction_id)
  const boughtCount = data.shoppingItems.filter((item) => item.transaction_id).length
  const unpriced = open.filter((item) => !item.planned_amount).length
  const estimate = open.reduce((sum, item) => sum + (item.planned_amount ?? 0), 0)
  const spent = bought.reduce((sum, item) => sum + (item.amount ?? 0), 0)

  return (
    <section className="grid grid-cols-1 gap-4">
      <SectionHeading
        action={
          <ItemDialog
            data={data}
            trigger={
              <DialogTrigger render={<Button />}>
                <HugeiconsIcon icon={Add01Icon} /> Tambah barang
              </DialogTrigger>
            }
          />
        }
        description="Centang barang saat dibeli. Saldo dompet sumbernya langsung terpotong."
        title="Daftar belanja"
      />

      {items.length === 0 && (
        <EmptyState
          description={
            query ? "Coba kata lain atau kosongkan pencarian." : "Tambahkan barang pertama di atas."
          }
          icon={ShoppingBag01Icon}
          text={query ? `Tidak ada barang yang cocok dengan “${query}”.` : "Daftar masih kosong."}
        />
      )}

      {open.length > 0 && (
        <ItemGroup
          summary={
            <>
              {estimate > 0 && <>Perkiraan {money(estimate)}</>}
              {estimate > 0 && unpriced > 0 && " · "}
              {unpriced > 0 && `${unpriced} tanpa harga`}
            </>
          }
          title={`Belum dibeli (${open.length})`}
        >
          {open.map((item) => (
            <ItemRow data={data} item={item} key={item.id} money={money} />
          ))}
        </ItemGroup>
      )}

      {bought.length > 0 && (
        <ItemGroup
          action={<ClearDialog count={boughtCount} />}
          summary={<>Total {money(spent)}</>}
          title={`Sudah dibeli (${bought.length})`}
        >
          {bought.map((item) => (
            <ItemRow data={data} item={item} key={item.id} money={money} />
          ))}
        </ItemGroup>
      )}
    </section>
  )
}

function ItemGroup({
  title,
  summary,
  action,
  children,
}: {
  title: string
  summary: ReactNode
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="grid grid-cols-1 gap-2">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 px-1">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold">{title}</h3>
          <p className="text-caption tabular-nums">{summary}</p>
        </div>
        {action}
      </div>
      <Card>
        <CardContent className="p-2">
          <ul className="grid grid-cols-1 gap-1">{children}</ul>
        </CardContent>
      </Card>
    </div>
  )
}

function ItemRow({ item, data, money }: { item: ShoppingItem; data: FinanceData; money: Money }) {
  const isBought = Boolean(item.transaction_id)
  const price = item.amount ?? item.planned_amount
  const wallet = data.wallets.find((entry) => entry.id === item.wallet_id)
  const category = data.categories.find((entry) => entry.id === item.category_id)

  return (
    <li className="flex items-center gap-2 rounded-2xl p-1 transition-colors hover:bg-secondary/55">
      {isBought ? (
        <UnbuyButton data={data} item={item} />
      ) : (
        <BuyDialog data={data} item={item} money={money} />
      )}
      <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 gap-y-0.5 py-1">
        <div className="min-w-0 flex-[1_1_7rem]">
          <p
            className={cn(
              "break-words text-sm font-medium",
              isBought && "text-muted-foreground line-through",
            )}
          >
            {item.name}
          </p>
          <div className="text-caption mt-0.5 flex flex-wrap gap-x-3">
            {wallet ? <WalletLabel wallet={wallet} /> : <span>Dompet dipilih saat beli</span>}
            {category && <CategoryLabel category={category} />}
          </div>
        </div>
        {price ? (
          <p className="text-sm font-semibold tabular-nums">{money(price)}</p>
        ) : (
          <p className="text-caption">Belum ada harga</p>
        )}
      </div>
      <ItemDialog
        data={data}
        item={item}
        trigger={
          <DialogTrigger
            render={
              <Button
                aria-label={`Edit ${item.name}`}
                className="size-11 text-muted-foreground"
                size="icon"
                variant="ghost"
              />
            }
          >
            <HugeiconsIcon icon={Edit02Icon} />
          </DialogTrigger>
        }
      />
    </li>
  )
}

function UnbuyButton({ item, data }: { item: ShoppingItem; data: FinanceData }) {
  const { pending, run } = useShoppingAction()
  const purchase = data.transactions.find((entry) => entry.id === item.transaction_id)

  function unbuy() {
    void run(() => unbuyShoppingItem({ data: { id: item.id } }), {
      success: `Pembelian ${item.name} dibatalkan, saldo dikembalikan`,
      failure: "Pembelian gagal dibatalkan",
      focusNext: `open:${item.id}`,
      undo: purchase
        ? () =>
            buyShoppingItem({
              data: {
                id: item.id,
                amount: purchase.amount,
                walletId: purchase.wallet_id,
                categoryId: purchase.category_id,
                date: purchase.transaction_date,
              },
            })
        : undefined,
    })
  }

  return (
    <Button
      aria-label={`Batalkan pembelian ${item.name}`}
      className="size-11"
      aria-disabled={pending}
      onClick={unbuy}
      size="icon"
      variant="ghost"
    >
      <span
        className="grid size-6 place-items-center rounded-full bg-primary text-primary-foreground"
        ref={focusWhenMoved(`bought:${item.id}`)}
      >
        <HugeiconsIcon icon={Tick02Icon} strokeWidth={2.5} />
      </span>
    </Button>
  )
}

function BuyDialog({ item, data, money }: { item: ShoppingItem; data: FinanceData; money: Money }) {
  const formId = useId()
  const { pending, run } = useShoppingAction()
  const [open, setOpen] = useState(false)
  const [walletId, setWalletId] = useState(item.wallet_id ?? "")
  const wallet = data.wallets.find((entry) => entry.id === walletId)
  const hasWallets = data.wallets.length > 0

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    void run(
      () =>
        buyShoppingItem({
          data: {
            id: item.id,
            amount: parseNumberInput(form.get("amount")),
            walletId,
            categoryId: String(form.get("categoryId")),
            date: today(),
          },
        }),
      {
        success: `${item.name} dibeli, saldo ${wallet?.name ?? "dompet"} terpotong`,
        failure: "Pembelian gagal dicatat",
        focusNext: `bought:${item.id}`,
        onDone: () => setOpen(false),
        undo: () => unbuyShoppingItem({ data: { id: item.id } }),
      },
    )
  }

  return (
    <Dialog
      onOpenChange={(next) => {
        setOpen(next)
        if (next) setWalletId(item.wallet_id ?? "")
      }}
      open={open}
    >
      <DialogTrigger
        render={
          <Button
            aria-label={`Tandai ${item.name} sudah dibeli`}
            className="group size-11"
            size="icon"
            variant="ghost"
          />
        }
      >
        <span
          className="size-6 rounded-full border-2 border-muted-foreground transition-colors group-hover:border-primary"
          ref={focusWhenMoved(`open:${item.id}`)}
        />
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Beli {item.name}</DialogTitle>
          <DialogDescription>
            {hasWallets
              ? "Sesuaikan harga jika berbeda. Pembelian dicatat sebagai pengeluaran hari ini."
              : "Buat dompet dulu supaya ada saldo yang bisa dipakai."}
          </DialogDescription>
        </DialogHeader>
        {hasWallets ? (
          <>
            <form className="grid gap-5" id={formId} onSubmit={submit}>
              <FormField label="Harga dibayar">
                <MoneyInput
                  autoFocus={!item.planned_amount}
                  defaultValue={item.planned_amount ?? ""}
                  name="amount"
                  required
                />
              </FormField>
              <FormField
                hint={wallet ? `Saldo ${money(wallet.balance)}` : undefined}
                label="Dompet sumber"
              >
                <WalletSelect
                  name="walletId"
                  onChange={(event) => setWalletId(event.target.value)}
                  required
                  value={walletId}
                  wallets={data.wallets}
                />
              </FormField>
              <FormField label="Kategori">
                <CategorySelect
                  categories={data.categories.filter((entry) => entry.type === "expense")}
                  defaultValue={item.category_id}
                  name="categoryId"
                  required
                />
              </FormField>
            </form>
            <DialogFooter>
              <DialogClose render={<Button variant="ghost" />}>Batal</DialogClose>
              <Button aria-disabled={pending} form={formId} type="submit">
                {pending ? "Mencatat…" : "Beli"}
              </Button>
            </DialogFooter>
          </>
        ) : (
          <WalletDialog />
        )}
      </DialogContent>
    </Dialog>
  )
}

function ItemDialog({
  item,
  data,
  trigger,
}: {
  item?: ShoppingItem
  data: FinanceData
  trigger: ReactNode
}) {
  const formId = useId()
  const { pending, run } = useShoppingAction()
  const [open, setOpen] = useState(false)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const isBought = Boolean(item?.transaction_id)
  const categories = data.categories.filter((entry) => entry.type === "expense")
  const defaultCategory = categories.find((entry) => entry.name === "Belanja")?.id
  const defaultWallet = data.shoppingItems.at(-1)?.wallet_id

  function changeOpen(next: boolean) {
    setOpen(next)
    if (!next) setConfirmingDelete(false)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const name = String(form.get("name"))
    const amount = parseNumberInput(form.get("amount")) || null
    const walletId = String(form.get("walletId")) || null
    const categoryId = String(form.get("categoryId")) || null
    void run(
      () =>
        item
          ? updateShoppingItem({ data: { id: item.id, name, amount, walletId, categoryId } })
          : createShoppingItem({ data: { name, plannedAmount: amount, walletId, categoryId } }),
      {
        success: item ? "Barang diperbarui" : "Barang ditambahkan",
        failure: "Barang gagal disimpan",
        onDone: () => changeOpen(false),
      },
    )
  }

  function remove() {
    if (!item) return
    void run(() => deleteShoppingItem({ data: { id: item.id } }), {
      success: `${item.name} dihapus dari daftar`,
      failure: "Barang gagal dihapus",
      onDone: () => changeOpen(false),
      undo: isBought
        ? undefined
        : () =>
            createShoppingItem({
              data: {
                name: item.name,
                plannedAmount: item.planned_amount,
                walletId: item.wallet_id,
                categoryId: item.category_id,
              },
            }),
    })
  }

  return (
    <Dialog onOpenChange={changeOpen} open={open}>
      {trigger}
      <DialogContent>
        {confirmingDelete && item ? (
          <>
            <DialogHeader>
              <DialogTitle>Hapus {item.name} dari daftar?</DialogTitle>
              <DialogDescription>
                Transaksi pembeliannya tetap tercatat dan saldo dompet tidak berubah. Untuk
                mengembalikan saldo, batalkan centangnya.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button autoFocus onClick={() => setConfirmingDelete(false)} variant="ghost">
                Kembali
              </Button>
              <Button aria-disabled={pending} onClick={remove} variant="destructive">
                <HugeiconsIcon icon={Delete02Icon} />
                {pending ? "Menghapus…" : "Hapus barang"}
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>{item ? "Edit barang" : "Tambah barang"}</DialogTitle>
              <DialogDescription>
                {isBought
                  ? "Transaksi dan saldo dompet ikut disesuaikan."
                  : "Harga dan dompet boleh dikosongkan, lalu diisi saat membeli."}
              </DialogDescription>
            </DialogHeader>
            <form className="grid gap-5" id={formId} onSubmit={submit}>
              <FormField label="Nama barang">
                <Input
                  autoFocus={!item}
                  defaultValue={item?.name}
                  maxLength={80}
                  name="name"
                  placeholder="Contoh: Beras 5 kg"
                  required
                />
              </FormField>
              <FormField
                hint={isBought ? undefined : "Opsional"}
                label={isBought ? "Harga dibayar" : "Perkiraan harga"}
              >
                <MoneyInput
                  defaultValue={item?.amount ?? item?.planned_amount ?? ""}
                  name="amount"
                  required={isBought}
                />
              </FormField>
              <FormField hint={isBought ? undefined : "Opsional"} label="Dompet sumber">
                <WalletSelect
                  defaultValue={item ? item.wallet_id : defaultWallet}
                  name="walletId"
                  required={isBought}
                  wallets={data.wallets}
                />
              </FormField>
              <FormField label="Kategori">
                <CategorySelect
                  categories={categories}
                  defaultValue={item?.category_id ?? defaultCategory}
                  name="categoryId"
                  required
                />
              </FormField>
            </form>
            <DialogFooter
              className={item ? "max-sm:flex-col-reverse sm:justify-between" : undefined}
            >
              {item && (
                <Button
                  className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                  aria-disabled={pending}
                  onClick={() => (isBought ? setConfirmingDelete(true) : remove())}
                  variant="ghost"
                >
                  <HugeiconsIcon icon={Delete02Icon} />
                  Hapus barang
                </Button>
              )}
              <DialogFooterActions>
                <DialogClose render={<Button variant="ghost" />}>Batal</DialogClose>
                <Button aria-disabled={pending} form={formId} type="submit">
                  {pending ? "Menyimpan…" : item ? "Simpan perubahan" : "Simpan barang"}
                </Button>
              </DialogFooterActions>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

function ClearDialog({ count }: { count: number }) {
  const { pending, run } = useShoppingAction()
  const [open, setOpen] = useState(false)

  return (
    <Dialog onOpenChange={setOpen} open={open}>
      <DialogTrigger render={<Button className="h-11 px-3" variant="ghost" />}>
        Bersihkan
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Bersihkan {count} barang yang sudah dibeli?</DialogTitle>
          <DialogDescription>
            Barangnya hilang dari daftar ini. Transaksi tetap tercatat dan saldo dompet tidak
            berubah.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button variant="ghost" />}>Batal</DialogClose>
          <Button
            aria-disabled={pending}
            onClick={() =>
              void run(() => clearBoughtItems(), {
                success: "Barang yang sudah dibeli dibersihkan",
                failure: "Daftar gagal dibersihkan",
                onDone: () => setOpen(false),
              })
            }
            variant="destructive"
          >
            <HugeiconsIcon icon={Delete02Icon} />
            {pending ? "Membersihkan…" : "Bersihkan daftar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
