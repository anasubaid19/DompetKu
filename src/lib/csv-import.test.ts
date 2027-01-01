import { describe, expect, test } from "bun:test"
import { guessMapping, mapRows, parseAmount, parseCsv, parseDate } from "@/lib/csv-import"

describe("parseCsv", () => {
  test("detects semicolons and keeps quoted delimiters, quotes and line breaks", () => {
    const rows = parseCsv('\uFEFFTanggal;Keterangan\r\n01/01/2027;"a;b ""c""\nd"\r\n\r\n')

    expect(rows).toEqual([
      ["Tanggal", "Keterangan"],
      ["01/01/2027", 'a;b "c"\nd'],
    ])
  })

  test("detects commas and tabs", () => {
    expect(parseCsv("a,b\n1,2")).toEqual([
      ["a", "b"],
      ["1", "2"],
    ])
    expect(parseCsv("a\tb\n1\t2")[1]).toEqual(["1", "2"])
  })
})

describe("parseAmount", () => {
  test.each([
    ["1.250.000,00", 1_250_000, 0],
    ["1,250,000.00", 1_250_000, 0],
    ["Rp 50.000", 50_000, 0],
    ["-75000", 75_000, -1],
    ["(20.000)", 20_000, -1],
    ["+10.000", 10_000, 1],
    ["150,000.00 DB", 150_000, -1],
    ["150,000.00 CR", 150_000, 1],
    ["12500,50", 12_501, 0],
  ])("reads %s", (text, value, sign) => {
    expect(parseAmount(text)).toEqual({ value, sign })
  })

  test("rejects text without digits and zero", () => {
    expect(parseAmount("-")).toBeNull()
    expect(parseAmount("0,00")).toBeNull()
  })
})

describe("parseDate", () => {
  test.each([
    ["2027-01-05", "2027-01-05"],
    ["05/01/2027", "2027-01-05"],
    ["5-1-27", "2027-01-05"],
    ["05 Jan 2027", "2027-01-05"],
    ["17 Agustus 2027", "2027-08-17"],
    ["2027-01-05 13:45:00", "2027-01-05"],
  ])("reads %s day first", (text, expected) => {
    expect(parseDate(text)).toBe(expected)
  })

  test("rejects impossible and yearless dates", () => {
    expect(parseDate("31/02/2027")).toBeNull()
    expect(parseDate("05/01")).toBeNull()
  })
})

describe("mapRows", () => {
  test("guesses Indonesian headers and splits debit and credit columns", () => {
    const [header, ...body] = parseCsv(
      "Tanggal,Uraian,Debit,Kredit\n01/01/2027,Makan,25000,\n02/01/2027,Gaji,,5000000\nx,y,1,",
    )
    const mapping = guessMapping(header)

    expect(mapping).toEqual({
      date: 0,
      description: 1,
      amount: -1,
      debit: 2,
      credit: 3,
      direction: -1,
    })
    expect(mapRows(body, mapping)).toEqual({
      rows: [
        { date: "2027-01-01", description: "Makan", type: "expense", amount: 25_000 },
        { date: "2027-01-02", description: "Gaji", type: "income", amount: 5_000_000 },
      ],
      invalid: 1,
    })
  })

  test("takes the direction from its own column, otherwise from the sign", () => {
    const body = [
      ["01/01/2027", "a", "1000", "DB"],
      ["01/01/2027", "b", "1000", "CR"],
    ]
    const mapping = { date: 0, description: 1, amount: 2, debit: -1, credit: -1, direction: 3 }

    expect(mapRows(body, mapping).rows.map((row) => row.type)).toEqual(["expense", "income"])
    expect(
      mapRows([["01/01/2027", "c", "-1000"]], { ...mapping, direction: -1 }).rows[0].type,
    ).toBe("expense")
  })
})
