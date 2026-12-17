// Page and chapter numbers are zero-based. Only reaching the end completes a book.
export function position(page: number, pages: number, offset: number) {
  const fraction = Math.max(0, Math.min(1, offset));
  return { page, offset: fraction, progress: Math.floor(((page + fraction) * 100) / pages) };
}
export function decodeText(data: ArrayBuffer) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(data);
  } catch {
    return new TextDecoder("gb18030").decode(data);
  }
}

export type Mark = {
  id: string;
  page: number;
  offset: number;
  start: number;
  quote: string;
  note: string;
  color: "gold" | "mint" | "sky" | "line";
};
// Never silently move an excerpt to an ambiguous match after editing the document.
export function locate(text: string, mark: Pick<Mark, "start" | "quote">) {
  const { start, quote } = mark;
  if (!quote) return -1;
  if (text.startsWith(quote, start)) return start;
  const found = text.indexOf(quote);
  return found === text.lastIndexOf(quote) ? found : -1;
}
