import { SlidingWindowLimiter, type SlidingWindowCheck } from './sliding-window-limiter.ts'

/** 每個 key 各一個滑動視窗限流器；第一次記錄時才建立。 */
export class KeyedLimiter {
  private readonly limiters = new Map<string, SlidingWindowLimiter>()
  private readonly windowMs: number
  private readonly capacity: number

  constructor(windowMs: number, capacity: number) {
    this.windowMs = windowMs
    this.capacity = capacity
  }

  size(key: string): number {
    return this.limiters.get(key)?.size ?? 0
  }

  /** 只查詢，不建立也不記錄；沒有紀錄的 key 回 undefined。 */
  check(key: string, now: number, limit: number): SlidingWindowCheck | undefined {
    return this.limiters.get(key)?.check(now, limit)
  }

  record(key: string, now: number): void {
    this.get(key, this.capacity).record(now)
  }

  consume(key: string, now: number, limit = this.capacity): boolean {
    return this.get(key, limit).consume(now, limit).allowed
  }

  prune(now: number): void {
    for (const [key, limiter] of this.limiters) {
      limiter.prune(now)
      if (limiter.size === 0) this.limiters.delete(key)
    }
  }

  forget(key: string): void {
    this.limiters.delete(key)
  }

  clear(): void {
    this.limiters.clear()
  }

  private get(key: string, capacity: number): SlidingWindowLimiter {
    let limiter = this.limiters.get(key)
    if (!limiter) {
      limiter = new SlidingWindowLimiter(this.windowMs, capacity)
      this.limiters.set(key, limiter)
    }
    return limiter
  }
}
