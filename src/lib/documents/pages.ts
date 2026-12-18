export function sourcePages(text: string) {
  return text
    .split("\f")
    .map((text, i) => ({ page: i + 1, text }))
    .filter((p) => p.text.trim());
}
