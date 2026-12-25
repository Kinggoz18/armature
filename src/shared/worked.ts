// Parts that were worked out, run and measured, for whoever makes one that is built like them. A small model knows what a hook is for and not how one is put together from boxes and
// cylinders: shown one, it changes the numbers. The nearest two are handed over, never all of them; test/making.test.ts makes and measures every one.
export interface Worked { name: string; /** What people call things that are built like it. */ like: RegExp; code: string }
export const WORKED: Worked[] = [
  { name: 'a case with an opening for a cable, and its lid with a rim that goes inside', like: /\b(?:box|case|enclosure|housing|lid|container|cover|project|raspberry|arduino|battery|cable|usb)\b/i, code: `const w = 80, h = 30, d = 50, t = 2;                      // outside: wide, high, deep; the wall
const box = solid('box', { size: [w, h, d], check: [{ wall: t, at: [0, 1, 0], along: 'y' }, { gap: w - 2 * t, at: [0, 20, 0], along: 'x' }], build(s) {
  const body = s.box(w, h, d, { at: [0, h / 2, 0], corners: 3, hollow: t, open: 'top' });
  return body.cut(s.box(20, 7, 12, { at: [w / 2, 10, 0] }));      // through the right wall: 12 wide (z), 7 high (y); 20 long, so that it goes past both faces
} });
const play = 0.2, lid = solid('lid', { size: [w, 6, d], at: [w + 15, 0], fits: { on: 'box', at: [0, h - 4, 0], play }, build(s) {
  const top = s.box(w, 2, d, { at: [0, 5, 0], corners: 3 });       // 4 to 6 high: it lies on the walls
  const rim = s.box(w - 2 * t - 2 * play, 4.5, d - 2 * t - 2 * play, { at: [0, 2.25, 0], corners: 1 }).cut(s.box(w - 2 * t - 5, 9, d - 2 * t - 5, { at: [0, 0, 0] }));
  return top.add(rim);
} });
photo({ of: [box, lid], fill: 0.7, height: 'high' });` },
  { name: 'a holder on a wall for something round, open in front so that it clips in, with holes for two screws', like: /\b(?:hook|clip|holder|broom|handle|pipe|tube|rod|bar|hose|tool|torch|umbrella|wall|hang|hanger|mount)\b/i, code: `const bar = 24, t = 4, high = 80;                          // what it holds; how thick it is; its back lies on the wall at z = 0 and it stands out towards z
const out = bar + 2 * t, mid = 4 + out / 2 - 1;                 // the ring round the bar, and how far its middle is from the wall
const holder = solid('holder', { size: [out, high, null], check: [{ gap: bar + 0.4, at: [0, 40, mid], along: 'x' }, { hole: 4.4, at: [0, 12, 2], along: 'z' }], build(s) {
  const plate = s.box(out, high, 4, { at: [0, high / 2, 2], corners: 3, along: 'z' });
  const ring = s.cylinder(out, 24, { at: [0, high / 2, mid] });    // upright, as the bar goes
  const room = s.cylinder(bar + 0.4, 40, { at: [0, high / 2, mid] }), mouth = s.box(bar * 0.8, 40, out, { at: [0, high / 2, mid + out / 2] });   // narrower than the bar: it snaps in
  const screw = y => s.hole(4.4, { at: [0, y, 4], along: 'z', sink: 8.4 });
  return plate.add(ring).cut(room, mouth, screw(12), screw(high - 12));
} });
photo({ of: holder, fill: 0.65, side: 35, height: 'high' });` },
  { name: 'an angle with a rib, screwed to two sides', like: /\b(?:bracket|angle|corner|shelf|support|brace|mount|l-?shape)\b/i, code: `const w = 60, h = 50, d = 30, t = 4;
const angle = solid('angle', { size: [w, h, d], check: [{ hole: 5, at: [15, 2, 0] }, { hole: 5, at: [-28, 36, 0], along: 'x' }], build(s) {
  const foot = s.box(w, t, d, { at: [0, t / 2, 0], corners: 3 }), back = s.box(t, h, d, { at: [-w / 2 + t / 2, h / 2, 0] });
  const rib = s.prism([[-w / 2 + 1, 1], [0, 1], [-w / 2 + 1, 30]], 4);   // drawn as seen from the front, 4 thick in the middle; it goes into both by 1 to 3
  return foot.add(back, rib).cut(s.hole(5, { at: [15, t, 0], sink: 9.5 }), s.hole(5, { at: [-w / 2 + t, 36, 0], along: 'x', sink: 9.5 }));
} });
photo({ of: angle, fill: 0.6, height: 'high' });` },
  { name: 'a knob with ribs all round, for a shaft with a flat', like: /\b(?:knob|dial|button|handle|grip|shaft|potentiometer|ribs?|ribbed|knurl\w*)\b/i, code: `const wide = 28, high = 15, deep = 10, shaft = 6, flat = 4.5;  // the shaft is 6 wide and 4.5 across its flat
const knob = solid('knob', { size: [wide, high, wide], check: [{ gap: shaft + 0.2, at: [0, 5, 0], along: 'x' }], build(s) {
  const body = s.cylinder(wide - 2, high, { at: [0, high / 2, 0], bevel: 1 });
  const ribs = s.cylinder(2.4, high - 2, { at: [wide / 2 - 1.2, high / 2, 0] }).ring(24);    // one at the edge, then 24 of them round the middle: they reach just as far out as it is wide
  const room = s.cylinder(shaft + 0.2, deep + 1, { at: [0, (deep - 1) / 2, 0] }).cut(s.box(9, deep + 3, 4, { at: [0, (deep - 1) / 2, flat - shaft / 2 + 0.1 + 2] }));   // from below, deep into it, with the flat left standing
  return body.add(ribs).cut(room);
} });
photo({ of: knob, fill: 0.55, height: 'high' });` },
  { name: 'a sleeve, a washer, a spacer: a ring of a certain height', like: /\b(?:spacer|washer|bush(?:ing)?|sleeve|ring|stand-?off|collar|grommet|shim|feet|foot)\b/i, code: `const ring = solid('spacer', { size: [12, 20, 12], check: [{ hole: 5.3, at: [0, 10, 0], through: true }], build: s => s.cylinder(12, 20, { at: [0, 10, 0], bevel: 0.6 }).cut(s.hole(5.3, { at: [0, 20, 0] })) });
photo({ of: ring, fill: 0.55, height: 'high' });` },
  { name: 'a neck with a thread and the cap that screws onto it', like: /\b(?:cap|thread(?:ed)?|bottle|jar|screw.?(?:cap|lid|top)|neck|plug|canister|flask)\b/i, code: `const d = 30, pitch = 3;                                    // the same thread on both; the cap's is cut a little wider by itself
const neck = solid('neck', { size: [36, 24, 36], check: [{ hole: 22, at: [0, 12, 0], through: true }], build(s) {
  return s.cylinder(36, 8, { at: [0, 4, 0] }).add(s.thread({ d, pitch, long: 17, at: [0, 15.5, 0] })).cut(s.hole(22, { at: [0, 24, 0] }));
} });
const cap = solid('cap', { size: [38, 18, 38], at: [55, 0], fits: { on: 'neck', at: [0, 8, 0], thread: true }, build(s) {
  const grip = s.cylinder(1.6, 40, { at: [19.4, 9, 0] }).ring(30);
  return s.cylinder(38, 18, { at: [0, 9, 0], bevel: 1 }).cut(s.thread({ d, pitch, long: 16, at: [0, 8, 0], inside: true }), grip);   // closed on top, 2 thick
} });
photo({ of: [neck, cap], fill: 0.7, height: 'high' });` },
  { name: 'a bolt with a hexagon head and its nut', like: /\b(?:bolt|nut|hex(?:agon)?|screw|m\d{1,2})\b/i, code: `const hex = (across) => Array.from({ length: 6 }, (_, i) => [across / Math.sqrt(3) * Math.cos(i * Math.PI / 3), across / Math.sqrt(3) * Math.sin(i * Math.PI / 3)]);   // its outline, so wide across its flats
const bolt = solid('bolt', { size: [null, 36, 17], build: s => s.prism(hex(17), 6, { at: [0, 3, 0], along: 'y' }).add(s.thread({ d: 10, pitch: 1.5, long: 31, at: [0, 20.5, 0] })) });
const nut = solid('nut', { size: [null, 8, 17], at: [35, 0], fits: { on: 'bolt', at: [0, 15, 0], thread: true }, build: s => s.prism(hex(17), 8, { at: [0, 4, 0], along: 'y' }).cut(s.thread({ d: 10, pitch: 1.5, long: 8, at: [0, 4, 0], inside: true })) });
photo({ of: [bolt, nut], fill: 0.65, height: 'high' });` },
  { name: 'two gears that run on each other', like: /\b(?:gears?|cog|teeth|tooth|sprocket|pinion|ratio)\b/i, code: `const mod = 1.5, a = 24, b = 12;                             // the same module; their middles are (24 + 12) / 2 * 1.5 = 27 apart; 24 : 12 turns it twice as fast
const large = solid('large', { size: [null, 8, null], check: [{ hole: 5.2, at: [0, 4, 0] }], build: s => s.gear({ teeth: a, mod, thick: 8, bore: 5.2, at: [0, 4, 0] }).cut(s.cylinder(7, 20, { at: [10.5, 4, 0] }).ring(5)) });
const small = solid('small', { size: [null, 8, null], at: [40, 0], check: [{ hole: 5.2, at: [0, 4, 0] }], build: s => s.gear({ teeth: b, mod, thick: 8, bore: 5.2, at: [0, 4, 0] }) });
photo({ of: [large, small], fill: 0.7, height: 'high' });` },
  { name: 'a stand with a leaning slot, one outline drawn from the side', like: /\b(?:stand|dock|phone|tablet|cradle|easel|slot|wedge|ramp|prop|card|book)\b/i, code: `const wide = 70, slot = 12;                                  // the outline is drawn from the side, [z, y]: +z is the front
const stand = solid('stand', { size: [wide, 62, 80], check: [{ wall: 8, at: [20, 4, 16], along: 'y' }], build(s) {
  const side = [[-45, 0], [35, 0], [35, 16], [22, 16], [22, 8], [22 - slot, 8], [-9.7, 62], [-16, 62], [4.4, 6], [-45, 6]];   // foot, lip, floor of the slot, and the back it leans on, 20 degrees off the upright
  return s.prism(side, wide, { along: 'x' }).cut(s.box(14, 40, 30, { at: [0, 0, 25] }));    // a way through the lip for the cable
} });
photo({ of: stand, fill: 0.6, side: 40, height: 'high' });` },
  { name: 'a tray with compartments', like: /\b(?:tray|organi[sz]er|drawer|divider|compartments?|insert|bin|rack|caddy|sorter)\b/i, code: `const w = 120, h = 30, d = 80, t = 1.6, across = 3, deep = 2;  // 3 by 2 compartments, the same wall everywhere
const a = (w - (across + 1) * t) / across, b = (d - (deep + 1) * t) / deep;
const tray = solid('tray', { size: [w, h, d], check: [{ gap: a, at: [0, 20, -20], along: 'x' }, { wall: t, at: [0, 20, 0], along: 'z' }], build(s) {
  const one = s.box(a, h, b, { at: [-w / 2 + t + a / 2, h / 2 + t, -d / 2 + t + b / 2], corners: 2 });      // the room of the first; it goes out through the top
  return s.box(w, h, d, { at: [0, h / 2, 0], corners: 3 }).cut(one.row(across, [a + t, 0, 0]).row(deep, [0, 0, b + t]));
} });
photo({ of: tray, fill: 0.7, height: 'high' });` },
];
/** The parts that are built most like what is asked for, the nearest first. */
export function nearest(request: string, most = 2): Worked[] {
  const of = (w: Worked): number => new Set((request.match(new RegExp(w.like.source, 'gi')) ?? []).map(s => s.toLowerCase())).size, first = (w: Worked): number => { const i = request.search(w.like); return i < 0 ? 1e9 : i; };
  return WORKED.map(w => ({ w, n: of(w), at: first(w) })).filter(q => q.n > 0).sort((p, q) => q.n - p.n || p.at - q.at).slice(0, most).map(q => q.w);
}
