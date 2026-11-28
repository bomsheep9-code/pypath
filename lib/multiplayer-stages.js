export const MULTIPLAYER_STAGE_NAMES = {
  1: "พื้นฐาน (Foundation)",
  2: "ประยุกต์ (Application)",
  3: "สรุปบท (Final)",
};

export function getMultiplayerStageName(stage) {
  return MULTIPLAYER_STAGE_NAMES[Number(stage) || 1] || "Practice";
}
