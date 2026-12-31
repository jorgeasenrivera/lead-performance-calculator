// v108 StationRail enters from -12% and parks at 7%. Every entry jumps to
// the origin first, so this particular spring always starts at rest.
const from = -12;
const target = 7;
const mass = .89;
const damping = 34;
const stiffness = 385;
const decay = damping / (2 * mass);
const frequency = Math.sqrt(stiffness / mass - decay ** 2);
const displacement = target - from;

export function phoneRailSpring(elapsedMs) {
  const time = elapsedMs / 1000;
  const envelope = Math.exp(-decay * time);
  const sine = Math.sin(frequency * time);
  const cosine = Math.cos(frequency * time);
  const position = target - displacement * envelope * (cosine + decay / frequency * sine);
  const velocity = displacement * envelope * (frequency + decay ** 2 / frequency) * sine;
  const done = Math.abs(target - position) <= .2 && Math.abs(velocity) <= 1;
  return { position: done ? target : position, done };
}
