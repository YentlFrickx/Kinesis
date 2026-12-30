/** Keeps the screen on until the returned function is called. Does nothing where wake locks are not supported. */
export function holdWakeLock(): () => void {
  if (!('wakeLock' in navigator)) return () => {}
  let lock: WakeLockSentinel | null = null
  let pending = false
  let done = false
  // The browser drops the lock when the page is hidden, so it is requested again on return. One request at a time: with
  // two under way only the last lock was remembered, and the other kept the screen on after leaving the player.
  const acquire = async () => {
    if (pending || (lock && !lock.released)) return
    pending = true
    try {
      lock = await navigator.wakeLock.request('screen')
      if (done) void lock.release() // the session finished or the player closed meanwhile
    } catch { /* refused, e.g. low battery or already hidden again */ }
    pending = false
  }
  void acquire()
  const onVis = () => { if (document.visibilityState === 'visible') void acquire() }
  document.addEventListener('visibilitychange', onVis)
  return () => {
    done = true
    document.removeEventListener('visibilitychange', onVis)
    void lock?.release()
  }
}
