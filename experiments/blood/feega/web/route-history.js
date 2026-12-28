export function browseHistory(onRoute = () => {}) {
  let routes = []
  let at = -1

  const move = (step) => {
    const next = at + step
    if (next < 0 || next >= routes.length) return false
    at = next
    onRoute(routes[at])
    return true
  }

  return {
    visited(route) {
      if (!route || routes[at] === route) return
      routes = [...routes.slice(0, at + 1), route]
      at = routes.length - 1
    },
    back: () => move(-1),
    forward: () => move(1),
    canBack: () => at > 0,
    canForward: () => at < routes.length - 1,
    current: () => routes[at] ?? '/'
  }
}
