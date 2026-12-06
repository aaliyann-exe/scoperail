import type { ClientRequest } from '../types/scope.js'

function download(text: string, filename: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function exportCsv(requests: ClientRequest[], filename?: string) {
  const keys = ['id','projectId','channel','message','hours','burnPkr','verdict','resolution'] as const
  function escape(value: unknown) {
    let text = String(value ?? '')
    if (/^[=+\-@\t\r]/.test(text) && !/^-?\d+(\.\d+)?$/.test(text)) text = "'" + text
    return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text
  }
  const content = [keys.join(','), ...requests.map(req => keys.map(key => escape(req[key])).join(','))].join('\r\n')
  if (filename) download(content, filename, 'text/csv;charset=utf-8')
  return content
}

export function exportJson(data: { goodwillCutoffHours: number; minMarginFloorPct: number; requests?: ClientRequest[] }, filename?: string) {
  const content = JSON.stringify(data, null, 2)
  if (filename) download(content, filename, 'application/json')
  return content
}

