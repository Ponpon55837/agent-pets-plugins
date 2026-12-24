const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/

export function hasControlCharacter(value: string): boolean {
  return CONTROL_CHARACTERS.test(value)
}

/** NFKC、控制字元換成空白、合併空白後去頭尾。 */
export function singleLineText(value: string): string {
  return value
    .normalize('NFKC')
    .replace(/[\u0000-\u001f\u007f\s]+/g, ' ')
    .trim()
}

/** `singleLineText` 再把角括號換成空白。NFKC 會產生角括號，所以要先正規化。 */
export function cleanPlainText(value: string): string {
  return singleLineText(value.normalize('NFKC').replace(/[<>]/g, ' '))
}

/** 整理後為空或超過 `maxLength`（UTF-16 長度）回 null。 */
export function normalizePlainText(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null
  const text = cleanPlainText(value)
  return text.length > 0 && text.length <= maxLength ? text : null
}
