import { onBeforeUnmount, onMounted, ref, toValue, watch, type ComputedRef, type Ref } from 'vue'

export function useCountUp(source: Ref<number> | ComputedRef<number> | (() => number), durationMs = 900): Ref<number> {
  const value = ref(0)
  let raf = 0
  const reduced = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const stop = () => { if (raf) cancelAnimationFrame(raf); raf = 0 }
  function tween(to: number) {
    stop()
    const from = value.value
    if (reduced() || from === to || typeof requestAnimationFrame === 'undefined') { value.value = to; return }
    const start = performance.now()
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs)
      const e = t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)
      value.value = from + (to - from) * e
      if (t < 1) raf = requestAnimationFrame(step)
      else { raf = 0; value.value = to }
    }
    raf = requestAnimationFrame(step)
  }
  let mounted = false
  onMounted(() => { mounted = true; tween(toValue(source)) })
  watch(() => toValue(source), n => { if (mounted) tween(n) })
  onBeforeUnmount(stop)
  return value
}
