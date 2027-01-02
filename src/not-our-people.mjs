/**
 * Does this Appointment or Video report list this store's people?
 * -------------------------------------------------------------------------
 * A Standard export has no store name anywhere in it, and DriveCentric will
 * break the same report out by lead source in place of user, under the same
 * file name. Either one dropped here updated nobody, held or passed over every
 * row, and still checked the report off for the day, so the store's figures sat
 * still and looked done. The names are the only thing in the file that can say.
 */
import { admitsEveryone } from "../api/_people-status.mjs";

const norm = (s) => String(s || "").trim().toLowerCase().replace(/\s+/g, " ");

/**
 * `rows` is the file as read: two header rows, and a name first on every other.
 * Returns the names that give it away, or null when the file can go in.
 *
 * It isn't ours when nobody in it works here, or when half or more of the names
 * are new. Two kinds of name are not evidence:
 *
 *   already turned away   a store's own export can be close to half names it has
 *                         already said aren't its people
 *   new, all zeros        an account nobody has used says nothing either way
 *
 * A store with nobody on it yet takes its first report whole.
 */
export function notOurPeople(rows, data) {
  if (!data || admitsEveryone(data)) return null;
  const aliases = data.aliases || {};
  const here = new Set((data.roster || []).map((a) => norm(a && a.name)));
  const away = new Set([...(data.excluded || []).map(norm), ...(data.departed || []).map((d) => norm(d && d.name))]);
  let ours = 0;
  const turned = [], fresh = [];
  for (const row of (rows || []).slice(2)) {
    const name = String((row && row[0]) || "").trim(), key = norm(name);
    if (!key) continue;
    if (away.has(key)) turned.push(name);
    else if (here.has(key) || here.has(norm(aliases[key]))) ours++;
    else if (row.slice(1).some((v) => /[1-9]/.test(String(v ?? "")))) fresh.push(name);
  }
  if (!ours) return fresh.length + turned.length ? [...fresh, ...turned] : null;
  return fresh.length >= ours ? fresh : null;
}
