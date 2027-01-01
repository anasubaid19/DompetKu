export type ImportRow = {
  date: string
  description: string
  type: "income" | "expense"
  amount: number
}

/** Column indexes; -1 means the column is not used. */
export type ColumnMapping = {
  date: number
  description: number
  amount: number
  debit: number
  credit: number
  direction: number
}

export function parseCsv(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, "")
  const firstLine = text.slice(0, text.search(/\r?\n|$/))
  const delimiter = [";", "\t", ","].reduce((best, next) =>
    firstLine.split(next).length > firstLine.split(best).length ? next : best,
  )

  const rows: string[][] = []
  let row: string[] = []
  let cell = ""
  let quoted = false
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    if (quoted) {
      if (char !== '"') cell += char
      else if (text[index + 1] === '"') cell += text[++index]
      else quoted = false
    } else if (char === '"') quoted = true
    else if (char === delimiter) {
      row.push(cell)
      cell = ""
    } else if (char === "\n") {
      row.push(cell)
      rows.push(row)
      row = []
      cell = ""
    } else if (char !== "\r") cell += char
  }
  row.push(cell)
  rows.push(row)
  return rows.filter((cells) => cells.some((value) => value.trim() !== ""))
}

export function parseAmount(text: string) {
  const marker = /\b(db|cr)\b/i.exec(text)?.[1].toLowerCase()
  const raw = text.replace(/[^\d.,()+-]/g, "")
  const digits = raw.replace(/[^\d.,]/g, "").replace(/^[.,]+|[.,]+$/g, "")
  if (!/\d/.test(digits)) return null

  // One or two digits after the last separator are cents; anything else groups thousands.
  const decimal = /[.,](\d{1,2})$/.exec(digits)
  const whole = (decimal ? digits.slice(0, decimal.index) : digits).replace(/[.,]/g, "")
  const value = Math.round(Number(`${whole}.${decimal?.[1] ?? 0}`))
  if (!value) return null

  const negative = marker === "db" || /^\(.*\)$|^-|-$/.test(raw)
  const sign = negative ? -1 : marker === "cr" || raw.startsWith("+") ? 1 : 0
  return { value, sign }
}

const MONTHS = ["jan", "feb", "mar", "apr", "me", "jun", "jul", "ag", "sep", "ok", "nov", "de"]

function monthNumber(name: string) {
  const lower = name.toLowerCase()
  if (lower.startsWith("may")) return 5
  if (lower.startsWith("au")) return 8
  return MONTHS.findIndex((prefix) => lower.startsWith(prefix)) + 1
}

/** Day comes before month, as Indonesian banks write it. */
export function parseDate(text: string) {
  const value = text.trim()
  let year: number
  let month: number
  let day: number
  const iso = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(value)
  const local = /^(\d{1,2})[-/ ](\d{1,2}|[A-Za-z]+)[-/ ](\d{4}|\d{2})\b/.exec(value)
  if (iso) [year, month, day] = [Number(iso[1]), Number(iso[2]), Number(iso[3])]
  else if (local) {
    day = Number(local[1])
    month = Number(local[2]) || monthNumber(local[2])
    year = Number(local[3]) + (local[3].length === 2 ? 2000 : 0)
  } else return null

  const date = new Date(Date.UTC(year, month - 1, day))
  const real = date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  return real ? date.toISOString().slice(0, 10) : null
}

export function guessMapping(header: string[]): ColumnMapping {
  const find = (pattern: RegExp) => header.findIndex((name) => pattern.test(name.trim()))
  const debit = find(/^(debit|debet|keluar|mutasi debit)/i)
  const credit = find(/^(kredit|credit|masuk|mutasi kredit)/i)
  const split = debit >= 0 && credit >= 0
  return {
    date: find(/tanggal|date|^tgl/i),
    description: find(/keterangan|uraian|deskripsi|description|catatan|remark|berita/i),
    amount: split ? -1 : find(/nominal|jumlah|amount|mutasi/i),
    debit: split ? debit : -1,
    credit: split ? credit : -1,
    direction: split ? -1 : find(/^(db\/cr|d\/k|jenis|tipe|type)/i),
  }
}

export function mapRows(body: string[][], mapping: ColumnMapping) {
  const rows: ImportRow[] = []
  let invalid = 0
  for (const cells of body) {
    const date = parseDate(cells[mapping.date] ?? "")
    const debit = mapping.debit >= 0 ? parseAmount(cells[mapping.debit] ?? "") : null
    const credit = mapping.credit >= 0 ? parseAmount(cells[mapping.credit] ?? "") : null
    const single = mapping.amount >= 0 ? parseAmount(cells[mapping.amount] ?? "") : null
    const amount = debit ?? credit ?? single
    if (!date || !amount) {
      invalid += 1
      continue
    }
    const marker = (cells[mapping.direction] ?? "").trim()
    const type = debit
      ? "expense"
      : credit
        ? "income"
        : /^(db|d|debit|debet|keluar|pengeluaran)/i.test(marker)
          ? "expense"
          : /^(cr|k|c|kredit|credit|masuk|pemasukan)/i.test(marker)
            ? "income"
            : amount.sign < 0
              ? "expense"
              : "income"
    rows.push({
      date,
      description: (cells[mapping.description] ?? "").trim().slice(0, 240),
      type,
      amount: amount.value,
    })
  }
  return { rows, invalid }
}
