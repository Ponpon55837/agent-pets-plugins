import type { PluginResourceLimits } from './plugin.ts'

export interface PluginResourceBounds {
  default: number
  min: number
  max: number
}

export const PLUGIN_RESOURCE_BOUNDS = Object.freeze({
  maxEnabledPlugins: Object.freeze({ default: 10, min: 1, max: 50 }),
  memoryMbPerPlugin: Object.freeze({ default: 64, min: 16, max: 512 }),
  netMaxResponseBytes: Object.freeze({ default: 2 * 1024 * 1024, min: 64 * 1024, max: 20 * 1024 * 1024 }),
  netTimeoutSeconds: Object.freeze({ default: 15, min: 5, max: 60 }),
  netRequestsPerMinute: Object.freeze({ default: 30, min: 1, max: 300 }),
  storageBytesPerPlugin: Object.freeze({ default: 1024 * 1024, min: 64 * 1024, max: 50 * 1024 * 1024 }),
  globalFeedPer10Min: Object.freeze({ default: 60, min: 10, max: 300 }),
  scheduleMinIntervalSeconds: Object.freeze({ default: 60, min: 30, max: 3_600 }),
} as const satisfies Record<keyof PluginResourceLimits, PluginResourceBounds>)

/** 單一插件的通知額度（每 10 分鐘）。 */
export const PLUGIN_RATE_BOUNDS: Readonly<PluginResourceBounds> = Object.freeze({ default: 5, min: 1, max: 30 })

export function isWithinBounds(value: unknown, bounds: PluginResourceBounds): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= bounds.min && value <= bounds.max
}
