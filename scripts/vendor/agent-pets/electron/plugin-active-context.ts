interface PluginSwitches {
  enabled: boolean
  pluginsEnabled: boolean
}

/** 總開關與插件本身都啟用才算數。 */
export function isPluginActive<Context extends PluginSwitches>(context: Context | null | undefined): context is Context {
  return Boolean(context?.pluginsEnabled && context.enabled)
}

/** 查不到、查詢拋錯或任一開關關閉都回 null，呼叫端一律回報 `disabled`。 */
export function enabledContext<Context extends PluginSwitches>(
  getContext: (pluginId: string) => Context | null,
  pluginId: string,
): Context | null {
  try {
    const context = getContext(pluginId)
    return isPluginActive(context) ? context : null
  } catch {
    return null
  }
}
