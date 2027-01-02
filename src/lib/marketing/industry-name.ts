/** An industry name for use mid-sentence. Acronyms keep their capitals: "NDIS and disability". */
export function industryNameInSentence(name: string): string {
  return name
    .split(' ')
    .map((word) => (/^[A-Z]{2,}$/.test(word) ? word : word.toLowerCase()))
    .join(' ');
}
