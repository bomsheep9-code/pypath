// Cache is optional display data; it must never decide whether a user is signed in.
export function readCachedProfile() {
  try {
    const value = JSON.parse(globalThis.localStorage?.getItem("pylearning_player") || "{}");
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}

export function writeCachedProfile(profile) {
  try { globalThis.localStorage?.setItem("pylearning_player", JSON.stringify(profile)); } catch {}
  return profile;
}
