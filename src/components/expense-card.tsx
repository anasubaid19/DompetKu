import { ArrowDown01Icon, ChevronRightIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useState } from "react"
import { Cell, Pie, PieChart, ResponsiveContainer } from "recharts"
import { ExpenseDetailDialog } from "@/components/expense-detail-dialog"
import { ExpenseTreemap } from "@/components/expense-treemap"
import { CategoryLabel } from "@/components/finance-visuals"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { SegmentedControl } from "@/components/ui/segmented-control"
import { Select } from "@/components/ui/select"
import { type ExpenseSlice, expenseBreakdown, shadeColor } from "@/lib/expense-breakdown"
import { categoryChartColor } from "@/lib/finance-options"
import type { FinanceData } from "@/lib/finance-types"
import { cn, recentCycles } from "@/lib/utils"

const VISIBLE_GROUPS = 6

export function ExpenseCard({
  data,
  money,
}: {
  data: FinanceData
  money: (value: number) => string
}) {
  const [period, setPeriod] = useState<"cycle" | "3" | "6">("cycle")
  const [view, setView] = useState<"donut" | "map">("donut")
  const [detail, setDetail] = useState<ExpenseSlice | null>(null)
  const [openKeys, setOpenKeys] = useState<ReadonlySet<string>>(new Set())

  const cycles = recentCycles(data.settings, period === "cycle" ? 1 : Number(period))
  const groups = expenseBreakdown(
    data.transactions,
    data.categories,
    cycles[0].start,
    cycles[cycles.length - 1].end,
  )
  const visible = groups.slice(0, VISIBLE_GROUPS)
  const largest = groups[0]?.value ?? 1
  const total = groups.reduce((sum, group) => sum + group.value, 0)

  const slices = visible.flatMap((group) => {
    const color = categoryChartColor(group.category?.color)
    if (!openKeys.has(group.key) || group.children.length === 0) {
      return [{ key: group.key, value: group.value, color }]
    }
    return group.children.map((child, index) => ({
      key: child.key,
      value: child.value,
      color: shadeColor(color, index),
    }))
  })

  const toggle = (key: string) =>
    setOpenKeys((current) => {
      const next = new Set(current)
      if (!next.delete(key)) next.add(key)
      return next
    })

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Pengeluaran terbesar</CardTitle>
          <CardDescription>Akumulasi menurut kategori pada periode terpilih.</CardDescription>
        </div>
        <Select
          aria-label="Periode pengeluaran"
          className="w-auto min-w-32 max-w-full"
          onChange={(event) =>
            setPeriod(event.target.value === "3" ? "3" : event.target.value === "6" ? "6" : "cycle")
          }
          value={period}
        >
          <option value="cycle">Siklus ini</option>
          <option value="3">3 siklus</option>
          <option value="6">6 siklus</option>
        </Select>
      </CardHeader>
      <CardContent className="grid grid-cols-1 gap-5">
        {groups.length > 0 && (
          <SegmentedControl
            ariaLabel="Bentuk grafik"
            className="justify-self-center"
            onChange={setView}
            options={[
              { label: "Donat", value: "donut" },
              { label: "Peta", value: "map" },
            ]}
            value={view}
          />
        )}
        {groups.length > 0 && view === "map" && (
          <>
            <ExpenseTreemap groups={visible} />
            <p className="-mt-2 text-center text-xs text-muted-foreground tabular-nums">
              Total {money(total)}
            </p>
          </>
        )}
        {groups.length > 0 && view === "donut" && (
          <div aria-hidden className="pointer-events-none relative mx-auto h-40 w-40">
            <ResponsiveContainer height="100%" width="100%">
              <PieChart>
                <Pie
                  data={slices}
                  dataKey="value"
                  innerRadius="64%"
                  isAnimationActive={false}
                  nameKey="key"
                  outerRadius="100%"
                  stroke="none"
                >
                  {slices.map((slice) => (
                    <Cell fill={slice.color} key={slice.key} />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
              <div>
                <p className="text-caption">Total</p>
                <p className="text-sm font-semibold tabular-nums">{money(total)}</p>
              </div>
            </div>
          </div>
        )}
        {groups.length > VISIBLE_GROUPS && (
          <p className="-mt-2 text-center text-xs text-muted-foreground tabular-nums">
            Grafik menampilkan {VISIBLE_GROUPS} terbesar · +{groups.length - VISIBLE_GROUPS}{" "}
            kategori lainnya
          </p>
        )}
        {visible.map((group) => {
          const color = categoryChartColor(group.category?.color)
          const expandable = group.children.length > 0
          const open = expandable && openKeys.has(group.key)
          const listId = `expense-children-${group.key}`
          const row = (
            <>
              <span className="flex min-w-0 items-center gap-1.5">
                {group.category ? (
                  <CategoryLabel category={group.category} />
                ) : (
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span
                      aria-hidden
                      className="size-2 shrink-0 rounded-full bg-muted-foreground"
                    />
                    {group.name}
                  </span>
                )}
                <HugeiconsIcon
                  aria-hidden
                  className={cn(
                    "size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none",
                    open && "rotate-180",
                  )}
                  icon={expandable ? ArrowDown01Icon : ChevronRightIcon}
                />
              </span>
              <strong className="min-w-0 tabular-nums break-words text-right">
                {money(group.value)}
              </strong>
            </>
          )
          const rowClass =
            "flex w-full min-w-0 cursor-pointer items-center justify-between gap-3 rounded-md text-left text-sm pointer-coarse:min-h-11"

          return (
            <div className="grid min-w-0 gap-2" key={group.key}>
              <button
                aria-controls={expandable ? listId : undefined}
                aria-expanded={expandable ? open : undefined}
                aria-haspopup={expandable ? undefined : "dialog"}
                className={rowClass}
                onClick={() => (expandable ? toggle(group.key) : setDetail(group))}
                type="button"
              >
                {row}
              </button>
              <Progress
                aria-label={`${group.name}, ${money(group.value)}`}
                indicatorStyle={{ backgroundColor: color }}
                value={(group.value / largest) * 100}
              />
              {expandable && (
                <ul className={cn("grid gap-2 pt-1 pl-3.5", !open && "hidden")} id={listId}>
                  {group.children.map((child, index) => (
                    <li key={child.key}>
                      <button
                        aria-haspopup="dialog"
                        className={rowClass}
                        onClick={() =>
                          setDetail({ ...child, name: `${group.name} · ${child.name}` })
                        }
                        type="button"
                      >
                        <span className="flex min-w-0 items-center gap-1.5">
                          <span
                            aria-hidden
                            className="size-2 shrink-0 rounded-full"
                            style={{ backgroundColor: shadeColor(color, index) }}
                          />
                          <span className="min-w-0 break-words">{child.name}</span>
                        </span>
                        <span className="shrink-0 tabular-nums text-muted-foreground">
                          {money(child.value)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )
        })}
        {groups.length === 0 && (
          <p className="py-8 text-center text-sm text-muted-foreground">
            Belum ada pengeluaran untuk dianalisis.
          </p>
        )}
      </CardContent>
      <ExpenseDetailDialog money={money} onClose={() => setDetail(null)} slice={detail} />
    </Card>
  )
}
