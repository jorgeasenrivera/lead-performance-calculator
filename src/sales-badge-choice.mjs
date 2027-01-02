export const badgeColors = Object.freeze({
  Yellow: '#f1d789', Green: '#a7e1a7', Blue: '#8bbcf0', Purple: '#dec0f4',
  Orange: '#ffc18b', Pink: '#f9bed4', Teal: '#88e3dc', 'Light blue': '#bddffd', Lime: '#dce992',
});
export const badgeIcons = Object.freeze(['Initials', 'Bolt', 'Comet', 'Rocket', 'Dice', 'Roadster', 'Headset', 'UFO', 'Flag']);
export const defaultBadge = Object.freeze({ color: 'Yellow', icon: 'Initials' });
// Proposed rollout boundary. Confirm before release; keep the V1 mapping fixed.
export const badgeDefaultCutoffV1 = '2027-01-02T14:56:00Z';
const defaultIconsV1 = Object.freeze(['Bolt', 'Comet', 'Rocket', 'Dice', 'Roadster', 'Headset', 'UFO', 'Flag']);
const defaultColorsV1 = Object.freeze(['Yellow', 'Green', 'Blue', 'Purple', 'Orange', 'Pink', 'Teal', 'Light blue', 'Lime']);
const accountUuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const authTimestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

function assignedDefault(accountId, createdAt) {
  if (typeof accountId !== 'string' || !accountUuid.test(accountId) ||
      typeof createdAt !== 'string' || !authTimestamp.test(createdAt)) return defaultBadge;
  const timestamp = Date.parse(createdAt);
  const day = createdAt.slice(0, 10);
  const calendarDay = new Date(day + 'T00:00:00Z');
  if (!Number.isFinite(timestamp) || timestamp < Date.parse(badgeDefaultCutoffV1) ||
      !Number.isFinite(calendarDay.getTime()) || calendarDay.toISOString().slice(0, 10) !== day) return defaultBadge;

  // Stable V1 distribution across the fixed list of combinations.
  let hash = 2166136261;
  for (const char of 'sales-badge-v1:' + accountId.toLowerCase()) {
    hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  }
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
  const pair = ((hash ^ (hash >>> 13)) >>> 0) % (defaultIconsV1.length * defaultColorsV1.length);
  return {
    icon: defaultIconsV1[pair % defaultIconsV1.length],
    color: defaultColorsV1[Math.floor(pair / defaultIconsV1.length)],
  };
}

const key = accountId => typeof accountId === 'string' && accountId.trim()
  ? 'sage:sales:badge:v1:' + encodeURIComponent(accountId) : null;
const valid = value => value && Object.hasOwn(badgeColors, value.color) && badgeIcons.includes(value.icon);
export function readBadge(accountId, storage, createdAt) {
  const id = key(accountId);
  if (id) {
    try {
      const value = JSON.parse((storage ?? globalThis.localStorage).getItem(id));
      if (valid(value)) return { color: value.color, icon: value.icon };
    } catch { /* Storage may be unavailable. */ }
  }
  return assignedDefault(accountId, createdAt);
}
export function saveBadge(accountId, choice, storage) {
  const id = key(accountId);
  if (!id || !valid(choice)) return false;
  try {
    (storage ?? globalThis.localStorage).setItem(id, JSON.stringify({ color: choice.color, icon: choice.icon }));
    return true;
  } catch {
    return false;
  }
}
