import { badgeIcons } from "./sales-badge-choice.mjs";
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
export function badgeMask(icon) {
  if (!badgeIcons.includes(icon) || icon === 'Initials') return undefined;
  const slug = icon === 'Bolt' ? 'bolt-mark' : icon.toLowerCase();
  return `url("/sales-badge-masks/badge-${slug}.png")`;
}
