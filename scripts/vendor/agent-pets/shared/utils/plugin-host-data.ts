// 宿主資料的隱私等級。衝突、儲存隔離與「資料可能送到哪裡」的提醒都由這張表推導，新增一種資料時不必各改一處。
import type { TranslationKey } from '../i18n.ts'
import type { AppLocale } from '../types/locale.ts'
import { coversHost } from './plugin-hosts.ts'

/**
 * isolated：內容可能認得出人、專案或程序。這種資料不能和對外連線出現在同一個版本，
 * 寫下的東西也要放在能連網的版本讀不到的地方。
 */
export const PLUGIN_HOST_DATA = {
  agentStatus: { isolated: false },
  usage: { isolated: false },
  quota: { isolated: false },
  turns: { isolated: false },
  // 說明文字是使用者或第三方寫的，常含客戶、專案或內部系統的名稱。
  skills: { isolated: true },
  localPorts: { isolated: true },
} as const satisfies Record<string, { isolated: boolean }>

export type PluginHostDataKind = keyof typeof PLUGIN_HOST_DATA

export const PLUGIN_HOST_DATA_KINDS: readonly PluginHostDataKind[] = Object.freeze(Object.keys(PLUGIN_HOST_DATA) as PluginHostDataKind[])

type HostDataPermissions = Readonly<Partial<Record<PluginHostDataKind, unknown>>>

export function hostDataKindsOf(permissions: HostDataPermissions): PluginHostDataKind[] {
  return PLUGIN_HOST_DATA_KINDS.filter(kind => Boolean(permissions[kind]))
}

export function readsIsolatedHostData(permissions: HostDataPermissions): boolean {
  return hostDataKindsOf(permissions).some(kind => PLUGIN_HOST_DATA[kind].isolated)
}

const unitReads = (unit: string, kind: PluginHostDataKind) => unit === kind || unit.startsWith(`${kind}:`)

/**
 * 新版本接手舊版本的儲存資料：兩版都有 storage，且同屬隔離或同屬不隔離（目錄才相同）。
 * 只看授權就能判斷；磁碟上的檔案會晚一秒才寫入，計畫建立後也還會變。
 */
export function inheritsStoredData(next: readonly string[], previous: readonly string[]): boolean {
  const isolated = (units: readonly string[]) => PLUGIN_HOST_DATA_KINDS
    .some(kind => PLUGIN_HOST_DATA[kind].isolated && units.some(unit => unitReads(unit, kind)))
  return next.includes('storage') && previous.includes('storage') && isolated(next) === isolated(previous)
}

export type PluginEgressSource = PluginHostDataKind | 'stored'

/** 插件拿得到的資料；引數是 `grantedPermissionUnits()` 的授權單位。 */
export function egressSourcesOf(units: readonly string[], hasStoredData: boolean): PluginEgressSource[] {
  return [
    ...PLUGIN_HOST_DATA_KINDS.filter(kind => units.some(unit => unitReads(unit, kind))),
    ...hasStoredData && units.includes('storage') ? ['stored' as const] : [],
  ]
}

const DATA_NAMES: Readonly<Record<PluginEgressSource, TranslationKey>> = {
  agentStatus: 'plugins.dataAgentStatus',
  usage: 'plugins.dataUsage',
  quota: 'plugins.dataQuota',
  turns: 'plugins.dataTurns',
  skills: 'plugins.dataSkills',
  localPorts: 'plugins.dataLocalPorts',
  stored: 'plugins.dataStored',
}

export function joinNames(names: readonly string[], locale: AppLocale): string {
  return new Intl.ListFormat(locale, { type: 'conjunction' }).format(names)
}

export function hostDataNames(sources: readonly PluginEgressSource[], t: (key: TranslationKey) => string, locale: AppLocale): string {
  return joinNames(sources.map(source => t(DATA_NAMES[source])), locale)
}

/** 插件拿得到的資料可能送到哪裡。 */
export interface PluginDataEgress {
  /** `stored` 是同一個插件先前寫下、還留著的資料。 */
  data: PluginEgressSource[]
  hosts: string[]
  /** 使用者已經或之後還能核准任何網站。 */
  anySite: boolean
}

const ANY_SITE = 'userGranted'

/** 連結要使用者每次點，連線可以在背景送，所以是不同的目的地。 */
interface Destination { background: boolean, host: string }

function destinationsOf(units: readonly string[]): Destination[] {
  return units.flatMap(unit => {
    const [, kind, host] = /^(network|links):(.+)$/.exec(unit) ?? []
    return host ? [{ background: kind === 'network', host }] : []
  })
}

const reaches = (from: Destination, to: Destination): boolean => (from.background || !to.background) && coversHost(from.host, to.host)

/**
 * 資料 × 目的地的組合中，舊版沒有的那些；沒有就是 null。引數是 `grantedPermissionUnits()` 的授權單位，
 * 首次安裝時舊的是空的，全部都算新的。
 */
export function newDataEgress(next: readonly string[], previous: readonly string[], hasStoredData: boolean): PluginDataEgress | null {
  const oldSources = egressSourcesOf(previous, hasStoredData)
  const oldDestinations = destinationsOf(previous)
  const pairs = egressSourcesOf(next, hasStoredData).flatMap(source => destinationsOf(next)
    .filter(destination => !oldSources.includes(source) || !oldDestinations.some(old => reaches(old, destination)))
    .map(({ host }) => ({ source, host })))
  if (pairs.length === 0) return null
  const destinations = [...new Set(pairs.map(pair => pair.host))]
  return {
    data: [...new Set(pairs.map(pair => pair.source))],
    hosts: destinations.filter(destination => destination !== ANY_SITE),
    anySite: destinations.includes(ANY_SITE),
  }
}
