export function recentPages(current: string, saved: unknown, isAdmin: boolean) {
  const paths = new Set([current]);
  if (Array.isArray(saved)) {
    for (const path of saved) {
      if (paths.size >= 5) break;
      if (typeof path !== "string" || !/^\/[\w-]*(?:\/[\w-]+)*$/.test(path))
        continue;
      if (
        path === "/login" ||
        path === "/signup" ||
        (!isAdmin && path === "/users")
      )
        continue;
      paths.add(path);
    }
  }
  return [...paths];
}
