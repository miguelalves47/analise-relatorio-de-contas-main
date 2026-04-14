const dateFormatter = new Intl.DateTimeFormat('pt-PT', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
})

const timeFormatter = new Intl.DateTimeFormat('pt-PT', {
  hour: '2-digit',
  minute: '2-digit',
})

export function useDateFormat() {
  function formatDateTime(value: string | number | Date) {
    const d = value instanceof Date ? value : new Date(value)
    return {
      date: dateFormatter.format(d),
      time: timeFormatter.format(d),
    }
  }

  return { formatDateTime }
}
