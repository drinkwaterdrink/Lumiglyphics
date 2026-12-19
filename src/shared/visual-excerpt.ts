/** Presentation only. Never mutate dialogue, narration or the speech input. */
export function visualExcerpt(text: string): string {
  return text.replace(/\[\/?orchid:bite\]|<\/?orchid:bite\s*\/?>|\{\{\/?orchid:bite\}\}/gi, '');
}
