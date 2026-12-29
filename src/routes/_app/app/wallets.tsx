import { Wallet01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { createFileRoute, Link } from "@tanstack/react-router"
import { WalletDialog } from "@/components/finance-dialogs"
import { WalletLogo } from "@/components/finance-visuals"
import { PageHeader } from "@/components/page-header"
import { Card, CardContent } from "@/components/ui/card"
import { getFinanceData } from "@/lib/finance.functions"
import { isFinancialInstitution, walletCardFace } from "@/lib/finance-options"
import { formatMoney } from "@/lib/utils"

export const Route = createFileRoute("/_app/app/wallets")({
  head: () => ({ meta: [{ title: "Dompet · DompetKu" }] }),
  loader: () => getFinanceData(),
  component: WalletsPage,
})

function WalletsPage() {
  const data = Route.useLoaderData()
  const currency = data.settings.currency
  const hide = Boolean(data.settings.hide_balance)
  const money = (value: number) => (hide ? "••••••" : formatMoney(value, currency))

  return (
    <div className="grid grid-cols-1 gap-5">
      <PageHeader
        action={<WalletDialog />}
        description="Kelola semua sumber danamu."
        eyebrow="Dompet"
        title="Daftar dompet"
      />
      {data.wallets.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <span className="grid size-12 place-items-center rounded-xl bg-secondary text-muted-foreground">
              <HugeiconsIcon icon={Wallet01Icon} />
            </span>
            <p className="text-sm font-medium">Belum ada dompet</p>
            <WalletDialog />
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {data.wallets
            .slice()
            .sort((a, b) => b.balance - a.balance)
            .map((wallet) => {
              const face = walletCardFace(wallet.icon, wallet.color)
              // Bank logos use the brand colour itself, so they vanish on a brand-coloured tile.
              const branded = isFinancialInstitution(wallet.icon)
              return (
                <Card key={wallet.id}>
                  <CardContent className="flex items-center gap-3 p-4">
                    <span
                      className="grid size-11 shrink-0 place-items-center rounded-xl ring-1 ring-foreground/10"
                      style={
                        branded
                          ? { backgroundColor: "#FFFFFF" }
                          : { backgroundColor: face.from, color: face.ink }
                      }
                    >
                      <WalletLogo
                        className={branded ? "size-8" : "size-5"}
                        onWhite
                        wallet={wallet}
                      />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-sm font-medium">{wallet.name}</p>
                      <p className="text-caption">
                        {wallet.type === "saving" ? "Tabungan" : "Harian"}
                      </p>
                      <p className="mt-1 text-base font-semibold tabular-nums break-words">
                        {money(wallet.balance)}
                      </p>
                    </div>
                    <WalletDialog wallet={wallet} />
                  </CardContent>
                </Card>
              )
            })}
        </div>
      )}
      <Link
        className="inline-flex min-h-11 items-center justify-self-start text-sm font-medium text-primary underline underline-offset-4"
        to="/app"
      >
        Kembali ke Beranda
      </Link>
    </div>
  )
}
