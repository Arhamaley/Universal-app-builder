const PLACEHOLDER_DB_MARKERS = [
  "johndoe:randompassword@localhost:5432/mydb",
  "postgres:postgres@localhost:5432/universal_app_builder",
];

/**
 * Returns true when DATABASE_URL is set to a real PostgreSQL connection string
 * rather than the initial .env placeholder.
 */
export function isPostgresConfigured(rawUrl = process.env.DATABASE_URL): boolean {
  const trimmed = rawUrl?.trim();
  if (!trimmed) return false;
  if (!trimmed.startsWith("postgres://") && !trimmed.startsWith("postgresql://")) {
    return false;
  }
  return !PLACEHOLDER_DB_MARKERS.some((marker) => trimmed.includes(marker));
}

export function isGeminiConfigured(apiKey = process.env.GEMINI_API_KEY): boolean {
  return Boolean(apiKey?.trim());
}

export function getActiveGeminiModel(): string {
  return process.env.GEMINI_MODEL?.trim() || "gemini-flash-lite-latest";
}
