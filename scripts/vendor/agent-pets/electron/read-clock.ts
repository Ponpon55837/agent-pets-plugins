/** 時鐘拋錯或回傳不是非負安全整數時回 null，由呼叫端決定怎麼失敗。 */
export function readClock(now: () => number): number | null {
  try {
    const value = now()
    return Number.isSafeInteger(value) && value >= 0 ? value : null
  } catch {
    return null
  }
}
