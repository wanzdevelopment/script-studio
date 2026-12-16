/**
 * Unicode-aware case-insensitive substring match for Vietnamese diacritics
 * (e.g., "đêm" vs "ĐÊM", "nắng hồng" vs "NẮNG HỒNG").
 */
export function includesViCI(
  haystack: string | null | undefined,
  needle: string
): boolean {
  if (!needle) return true;
  if (!haystack) return false;
  return haystack
    .normalize("NFC")
    .toLocaleLowerCase("vi")
    .includes(needle.normalize("NFC").toLocaleLowerCase("vi"));
}

export function matchesDateRange(
  isoTimestamp: string,
  dateFrom?: string,
  dateTo?: string
): boolean {
  if (!dateFrom && !dateTo) return true;
  const ts = new Date(isoTimestamp).getTime();
  if (Number.isNaN(ts)) return false;

  if (dateFrom) {
    const fromMs = new Date(dateFrom).getTime();
    if (!Number.isNaN(fromMs) && ts < fromMs) return false;
  }
  if (dateTo) {
    const toMs = new Date(`${dateTo}T23:59:59.999Z`).getTime();
    if (!Number.isNaN(toMs) && ts > toMs) return false;
  }
  return true;
}
