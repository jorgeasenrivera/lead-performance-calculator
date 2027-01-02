/* Made-up people and stores, in the shape of DriveCentric's two custom reports:
   a band of sections, a row of column names, a Store column and a Total row. */
const five = "Opps,Personalized Video,Personalized Video %,Canned Video,Canned Video %,No Video,No Video %";
export const VIDEO_TOP = [
  ",,BH Lead,,,,,,,Engaged,,,,,,,Appointment,,,,,,",
  `Store,User,${five},${five},${five}`,
];
const APPT_TOP = [
  ",,Appt Data,,,,Appt Video,,,",
  "Store,User,Total Created,Total Scheduled,Total Confirmed,Confirmed %,Video Day of Appt,Video Day of Appt %,Video Show,Video Show %",
];
const pct = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : "0%");
const band = (of, made) => [of, made, pct(made, of), 0, "0%", of - made, pct(of - made, of)];
export const v = (store, user, bh, eng, ao = 1) => [store, user, ...band(...bh), ...band(...eng), ...band(ao, 0)].join(",");
export const a = (store, user, [s, d]) => [store, user, s + 1, s, s, "100%", d, pct(d, s), d, pct(d, s)].join(",");

export const video = (day = "2027-01-02", k = 1) => ({ name: `Custom-Video Report - Users ${day}.csv`, text: "\ufeff" + [...VIDEO_TOP,
  v("North Store", "Pat Blue", [10 * k, 5], [8, 2]), v("North Store", "Sam Green", [10 * k, 1], [0, 0]), v("North Store", "Total", [16 * k, 6], [8, 2]),
  v("South Store", "Lee Gray", [4, 1], [2, 1], 0), v("South Store", "New Face", [2, 0], [0, 0], 0), v("South Store", "Zero Row", [0, 0], [0, 0], 0), v("South Store", "Total", [6, 1], [2, 1], 0),
  v("Somewhere Else", "Kim Red", [3, 3], [1, 1]), v("Somewhere Else", "Total", [3, 3], [1, 1]),
].join("\r\n") });
export const appt = (day = "2027-01-02") => ({ name: `Custom-Appt Report - Users ${day}.csv`, text: [...APPT_TOP,
  a("North Store", "Pat Blue", [4, 2]), a("North Store", "Sam Green", [3, 1]), a("North Store", "Total", [5, 2]),
].join("\r\n") });
