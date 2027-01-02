export const badgeColors = Object.freeze({
  Yellow: '#f1d789', Green: '#a7e1a7', Blue: '#8bbcf0', Purple: '#dec0f4',
  Orange: '#ffc18b', Pink: '#f9bed4', Teal: '#88e3dc', 'Light blue': '#bddffd', Lime: '#dce992',
});
export const badgeIcons = Object.freeze(['Initials', 'Bolt', 'Comet', 'Rocket', 'Dice', 'Roadster', 'Headset', 'UFO', 'Flag']);
export const defaultBadge = Object.freeze({ color: 'Yellow', icon: 'Initials' });
const key = accountId => typeof accountId === 'string' && accountId.trim()
  ? 'sage:sales:badge:v1:' + encodeURIComponent(accountId) : null;
const valid = value => value && Object.hasOwn(badgeColors, value.color) && badgeIcons.includes(value.icon);
export function localBadgeIsAbsent(accountId, storage) {
  const id = key(accountId);
  if (!id) return false;
  try {
    return (storage ?? globalThis.localStorage).getItem(id) === null;
  } catch {
    return false;
  }
}
export function readBadge(accountId, storage) {
  const id = key(accountId);
  if (id) {
    try {
      const value = JSON.parse((storage ?? globalThis.localStorage).getItem(id));
      if (valid(value)) return { color: value.color, icon: value.icon };
    } catch { /* Storage may be unavailable. */ }
  }
  return defaultBadge;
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
