// Tokens measured in the v108 badge editor.
export const badgePalettes = Object.freeze({
  Yellow: Object.freeze({ fill: '#f1d789', rim: '#fff0bb', ink: '#3b2b13', night: '#352819' }),
  Green: Object.freeze({ fill: '#a7e1a7', rim: '#e1ffd7', ink: '#123b27', night: '#163324' }),
  Blue: Object.freeze({ fill: '#8bbcf0', rim: '#dcecff', ink: '#173955', night: '#172f46' }),
  Purple: Object.freeze({ fill: '#dec0f4', rim: '#f6e5ff', ink: '#3f215a', night: '#322043' }),
  Orange: Object.freeze({ fill: '#ffc18b', rim: '#ffead6', ink: '#51251f', night: '#422922' }),
  Pink: Object.freeze({ fill: '#f9bed4', rim: '#ffedf5', ink: '#542539', night: '#411f34' }),
  Teal: Object.freeze({ fill: '#88e3dc', rim: '#dcfff8', ink: '#103932', night: '#112f32' }),
  'Light blue': Object.freeze({ fill: '#bddffd', rim: '#eef7ff', ink: '#22415c', night: '#1b2b40' }),
  Lime: Object.freeze({ fill: '#dce992', rim: '#fcffd0', ink: '#343a15', night: '#30351b' }),
});
export const badgeColors = Object.freeze(Object.fromEntries(
  Object.entries(badgePalettes).map(([name, palette]) => [name, palette.fill]),
));
export const badgeIcons = Object.freeze(['Initials', 'Bolt', 'Comet', 'Rocket', 'Dice', 'Roadster', 'Headset', 'UFO', 'Flag']);
export const defaultBadge = Object.freeze({ color: 'Yellow', icon: 'Initials' });
const key = accountId => typeof accountId === 'string' && accountId.trim()
  ? 'sage:sales:badge:v1:' + encodeURIComponent(accountId) : null;
export function badgeMask(icon) {
  if (!badgeIcons.includes(icon) || icon === 'Initials') return undefined;
  const slug = icon === 'Bolt' ? 'bolt-mark' : icon.toLowerCase();
  return `url("/sales-badge-masks/badge-${slug}.png")`;
}
const valid = value => value && Object.hasOwn(badgeColors, value.color) && badgeIcons.includes(value.icon);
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
