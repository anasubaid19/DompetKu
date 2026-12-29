// db.ts opens dompetku.sqlite by default, so tests must never fall back to it.
process.env.DATABASE_PATH = ":memory:"
