export interface SSELogEntry {
  type: 'info' | 'validation' | 'correction' | 'success' | 'warning' | 'error'
  message: string
  timestamp: number
}

export function useSSE(url: string | (() => string)) {
  const logs = ref<SSELogEntry[]>([])
  const latestMessage = ref('')
  const percent = ref(0)
  const isRunning = ref(false)
  const error = ref<string | null>(null)
  let eventSource: EventSource | null = null

  function addLog(type: SSELogEntry['type'], message: string) {
    logs.value.push({ type, message, timestamp: Date.now() })
    latestMessage.value = message
  }

  function start(onComplete?: () => void) {
    const resolvedUrl = typeof url === 'function' ? url() : url
    isRunning.value = true
    error.value = null
    logs.value = []
    latestMessage.value = ''
    percent.value = 0
    eventSource = new EventSource(resolvedUrl)

    eventSource.addEventListener('progress', (e: MessageEvent) => {
      const data = JSON.parse(e.data)
      addLog(data.type || 'info', data.message)
      if (typeof data.percent === 'number') {
        percent.value = data.percent
      }
    })

    eventSource.addEventListener('complete', (e: MessageEvent) => {
      const data = JSON.parse(e.data)
      percent.value = data.percent ?? 100
      addLog('success', data.message || 'Análise concluída.')
      stop()
      onComplete?.()
    })

    eventSource.addEventListener('error', (e: Event) => {
      if (e instanceof MessageEvent) {
        const data = JSON.parse(e.data)
        error.value = data.message
        addLog('error', data.message)
      }
      stop()
    })

    eventSource.onerror = () => {
      if (isRunning.value) {
        error.value = 'connection_lost'
        addLog('error', 'Ligação perdida.')
        stop()
      }
    }
  }

  function stop() {
    eventSource?.close()
    eventSource = null
    isRunning.value = false
  }

  onBeforeUnmount(() => stop())

  // Keep backward-compat: `progress` as alias for latestMessage
  const progress = latestMessage

  return { logs, progress, latestMessage, percent, isRunning, error, start, stop }
}
