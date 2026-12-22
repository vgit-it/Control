// Orb: time since the last orb, against a goal gap that slowly grows.
// Your numbers. A day runs from 4 am to 4 am, so a late night belongs to the day before.
const PER_DAY = 20, DAY_START = 4, WAKE = 8, SLEEP = 25.5; // hours. 25.5 is 1:30 am
const RISE = (WAKE - DAY_START) * 60, REST = (SLEEP - DAY_START) * 60, AWAKE = REST - RISE; // minutes into the day

const M = Modifier, MIN = 60000, HOUR = 3600000, DAY = 86400000, P = ColorProvider;
const K = { ground: P("#03642B", "#01421A"), ink: P("#FFFFFF", "#FFFFFF"), soft: P("#C8DDD0", "#B8CABF"), line: P("#639F7C", "#628A71"), accent: P("#EFDD71", "#EFDD71"), onAccent: P("#01421A", "#01421A"), track: P("#2E7E4F", "#3E6F51"), mate: P("#A5DDFE", "#A5DDFE"), onMate: P("#01421A", "#01421A") };
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const sayDay = (day, locale, options) => formatOf(locale, { ...options, timeZone: "UTC" }).format(new Date(day * DAY));
const daysFrom = (first, n) => Array.from({ length: n }, (_, i) => first + i);
const count = (n, one, many = one + "s") => n + " " + (+n === 1 ? one : many);
const edge = ctx => (ctx.width < 150 || ctx.height < 130 ? 16 : 20);
const say = (text, size, weight, color, m = M, more) => Text(String(text), m, { fontSize: size, fontWeight: weight, color, letterSpacing: 0, maxLines: 1, overflow: TextOverflow.Ellipsis, ...(more?.maxLines > 1 && size < 20 ? { lineHeight: size * 1.3 } : {}), ...more });
const heroSize = (value, room, most = 34) => [48, 34, 28].find(s => s <= most && [...String(value)].reduce((w, c) => w + (/[a-z .,:]/.test(c) ? 0.52 : c > '\u2E7F' ? 1 : 0.6), 0) * s <= room * 0.92) ?? 20;

// THE RULES
const five = n => Math.max(5, Math.round(n / 5) * 5);
const clock = ms => { const d = new Date(ms - DAY_START * HOUR); return { day: dayAt(d.getFullYear(), d.getMonth() + 1, d.getDate()), min: d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60 }; };
const goalAt = (last, gap) => { // when the gap is reached. Hours asleep do not count
  let t = last, left = gap;
  for (let i = 0; i < 400; i++) {
    const { min } = clock(t);
    if (min < RISE) { t += (RISE - min) * MIN; continue; }
    if (min >= REST) { t += (1440 - min + RISE) * MIN; continue; }
    if (left <= REST - min) return t + left * MIN;
    left -= REST - min;
    t += (1440 - min + RISE) * MIN;
  }
  return t;
};
const tapsOf = (s, day) => s.log[day] ?? [];
const settle = (s, now) => { // once a day: learn the start, then let the goal grow
  const today = clock(now).day;
  if (s.seen === today) return;
  s.seen = today;
  s.undo = [];
  if (s.from !== null && s.start === null) {
    const full = Object.keys(s.log).map(Number).filter(d => d >= s.from && d < today && tapsOf(s, d).length);
    if (full.length >= 3) {
      s.start = full.reduce((sum, d) => sum + tapsOf(s, d).length, 0) / full.length;
      s.gap = Math.max(five(AWAKE / s.start) + 5, five(AWAKE / s.start * 1.1));
      s.since = today; s.hits = 0; s.gaps = 0;
    }
  } else if (s.start !== null && today - s.since >= 2 && s.gaps >= 3) {
    if (s.hits / s.gaps >= 0.6) s.gap += five(s.gap * 0.05);
    s.since = today; s.hits = 0; s.gaps = 0;
  }
  for (const d of Object.keys(s.log)) if (+d < today - 14) delete s.log[d];
};

widget = {
  // log: day -> minutes of each orb. from: first full day. start: orbs a day at the start. gap: the goal, in minutes
  initialState: { log: {}, last: null, from: null, start: null, gap: five(AWAKE / PER_DAY), since: 0, hits: 0, gaps: 0, undo: [], seen: null },
  refreshMinutes: 60,
  load(ctx) { settle(ctx.state, ctx.now); },
  actions: {
    add(ctx) {
      const s = ctx.state, { day, min } = clock(ctx.now);
      settle(s, ctx.now);
      if (tapsOf(s, day).length >= 300) return;
      s.undo = [...s.undo, [s.last, s.hits, s.gaps, s.from]].slice(-10);
      if (s.from === null) s.from = min < RISE + 120 ? day : day + 1;
      if (s.last !== null && s.start !== null) { s.gaps++; if (ctx.now >= goalAt(s.last, s.gap)) s.hits++; }
      s.log[day] = [...tapsOf(s, day), Math.floor(min)];
      s.last = ctx.now;
    },
    undo(ctx) {
      const s = ctx.state, { day } = clock(ctx.now);
      settle(s, ctx.now);
      if (!s.undo.length) return;
      [s.last, s.hits, s.gaps, s.from] = s.undo[s.undo.length - 1];
      s.undo = s.undo.slice(0, -1);
      s.log[day] = tapsOf(s, day).slice(0, -1);
    },
  },
  timeline(ctx) {
    const s = ctx.state, hour = Math.ceil((ctx.now + 1) / HOUR) * HOUR, times = [0, 1, 2, 3, 4].map(i => hour + i * HOUR);
    if (s.last !== null) times.push(goalAt(s.last, s.gap), s.last + 9.5 * HOUR, s.last + 48 * HOUR);
    return [...new Set(times)].filter(t => t > ctx.now && t < ctx.now + 3 * DAY).sort((a, b) => a - b).map(at => ({ at, state: {} }));
  },
  render(ctx) {
    const s = ctx.state, W = ctx.width, H = ctx.height, E = edge(ctx), F = ctx.fontScale, room = W - 2 * E;
    const flat = H < 160, small = ctx.size === "small", wide = ctx.size === "wide", large = ctx.size === "large";
    const { day: today, min } = clock(ctx.now), n = tapsOf(s, today).length, begun = s.last !== null, learning = s.start === null;
    const goal = begun ? goalAt(s.last, s.gap) : 0, met = begun && ctx.now >= goal, age = begun ? ctx.now - s.last : 0;
    const mid = { verticalAlignment: Alignment.CenterVertically }, gapped = d => ({ ...mid, horizontalArrangement: Arrangement.spacedBy(d) });

    // What is usual by this hour: the last 7 full days, or an even spread of the start value.
    const past = s.from === null ? [] : daysFrom(today - 7, 7).filter(d => d >= s.from);
    const usual = Math.round(past.length ? past.reduce((sum, d) => sum + tapsOf(s, d).filter(m => m <= min).length, 0) / past.length : PER_DAY * Math.min(1, Math.max(0, (min - RISE) / AWAKE)));

    // Words
    const gapWords = s.gap < 90 ? s.gap + " min" : Math.floor(s.gap / 60) + "h" + (s.gap % 60 ? " " + (s.gap % 60) + "m" : "");
    const h12 = ctx.units.hours === 12, far = goal - ctx.now > 20 * HOUR;
    let goalTime = formatOf(ctx.locale, { hour: "numeric", minute: "2-digit", hour12: h12, ...(far ? { weekday: "short" } : {}) }).format(new Date(goal));
    if (small && !far) goalTime = goalTime.replace(/\s?[AP]M$/i, "");
    const goalWords = !begun ? "Gap " + gapWords : met ? "Goal met" : "Goal " + goalTime;

    // Parts
    const title = say(!begun ? "Orb" : small || ctx.size === "tall" || room < 240 * F ? "Last orb" : "Since last orb", 15, FontWeight.Normal, K.soft);
    const heroOf = (space, most = 34) => {
      const text = !begun ? "0 today" : age >= 48 * HOUR ? count(Math.floor(age / DAY), "day") : null, size = heroSize(text ?? (age >= 9.5 * HOUR ? "00:00:00" : "0:00:00"), space, most);
      return text ? say(text, size, FontWeight.Bold, K.ink) : Chronometer({ base: s.last, fontSize: size, fontWeight: FontWeight.Bold, color: K.ink, fontFamily: FontFamily.Default });
    };
    // The lane runs to the goal: an orb that lights up when the time gets there.
    const lit = met ? K.mate : K.accent;
    const lane = d => Row(M.fillMaxWidth().semantics({ contentDescription: met ? "Goal reached" : "Time to the goal" }), gapped(4),
      LinearProgressIndicator(M.weight(1).height(12), { color: lit, trackColor: K.track, ...(begun && !met ? { during: [s.last, goal] } : { progress: met ? 1 : 0.04 }) }),
      d < 20 ? null : Box(M.size(d).background(met ? K.mate : K.track, CircleShape), { contentAlignment: Alignment.Center }, Icon(met ? "check" : "goal", M.size(20), { tint: met ? K.onMate : K.ink })));
    const canUndo = s.undo.length > 0 && s.seen === today;
    const undo = d => Box(M.size(d).border(1, K.line, CircleShape).clip(CircleShape).clickable(action("undo"), { enabled: canUndo }), { contentAlignment: Alignment.Center }, Icon("arrowBendUpLeft", M.size(20), { tint: canUndo ? K.ink : K.line, contentDescription: "Undo" }));
    const plus = (m, high) => Button(m.height(high).semantics({ contentDescription: "Add 1 orb" }), { onClick: action("add"), shape: CircleShape, colors: ButtonDefaults.buttonColors({ containerColor: K.accent, contentColor: K.onAccent }), contentPadding: PaddingValues({ horizontal: 12 }) }, say("+1", 17, FontWeight.Bold, K.onAccent));
    const keys = high => Row(M.fillMaxWidth(), gapped(8), plus(M.weight(1), high), undo(high));
    const soft = (text, m = M, more) => say(text, 13, FontWeight.Normal, K.soft, m, more), firm = (text, m = M) => say(text, 13, FontWeight.SemiBold, K.ink, m);
    const today2 = begun ? n + " today" : PER_DAY + " a day", usualWords = begun ? "usually " + usual + " by now" : "at the start";
    const root = child => MaterialTheme({ colorScheme: { primary: K.accent, onPrimary: K.onAccent } }, Surface({ color: K.ground, contentColor: K.ink }, child));
    const head = (space, most) => Column({ verticalArrangement: Arrangement.spacedBy(4) }, title, heroOf(space, most));

    if (flat && wide) return root(Row(M.fillMaxSize().padding({ horizontal: E }), gapped(12),
      Column(M.weight(1), { verticalArrangement: Arrangement.spacedBy(4) }, H >= 120 ? title : null, heroOf(room - 124), H >= 96 ? firm(today2 + (W >= 330 * F ? ", " + usualWords : "")) : null),
      plus(M.width(64), 48), undo(40)));

    if (small) {
      const both = room >= 125 * F, short = H < 176;
      return root(Column(M.fillMaxSize().padding(E), head(room, short ? 28 : 34), Spacer(M.weight(1)), lane(short ? 12 : 24),
        !short ? Row(M.fillMaxWidth().padding({ top: 4 }), both ? firm(today2, M.weight(1)) : null, soft(goalWords)) : null, Spacer(M.weight(1)), keys(40)));
    }

    if (wide) return root(Column(M.fillMaxSize().padding(E),
      Row(M.fillMaxWidth(), gapped(8), Column(M.weight(1), { verticalArrangement: Arrangement.spacedBy(4) }, title, heroOf(room - 128)), undo(40), plus(M.width(room >= 300 ? 88 : 64), 48)),
      Spacer(M.weight(1)), lane(28), Spacer(M.height(8)),
      Row(M.fillMaxWidth(), gapped(6), firm(today2), room >= 300 * F ? soft(usualWords, M.weight(1)) : Spacer(M.weight(1)), soft(goalWords))));

    // Tall and large: the last 7 days against the start, or the plan while there is no full day.
    const base = Math.round(s.start ?? PER_DAY), days = daysFrom(today - 6, 7), history = begun && Object.keys(s.log).some(d => +d < today && tapsOf(s, d).length);
    const high = large ? 48 : 44, left = H - 2 * E - 114 - (large ? 16 : 54) * F - 24 - high - (H >= 480 ? 100 : 0); // room for the week or the plan
    const line = (a, b) => large ? Row(M.fillMaxWidth(), gapped(8), firm(a, M.weight(1)), soft(b)) : Column(M.fillMaxWidth(), { verticalArrangement: Arrangement.spacedBy(4) }, firm(a), soft(b));
    const steps = [["First 3 days", "Learn your gap"], ["After that", "Gap grows"], ["In the end", "Zero orbs"]].slice(0, Math.max(0, Math.floor(left / ((large ? 28 : 52) * F))));
    const plan = Column(M.weight(1).fillMaxWidth(), { verticalArrangement: Arrangement.SpaceEvenly }, steps.map(([a, b]) => line(a, b)));
    const chart = Chart(M.weight(1).fillMaxWidth(), { type: "bar", data: days.map(d => ({ x: sayDay(d, ctx.locale, { weekday: "short" }), y: tapsOf(s, d).length })), color: K.accent, highlight: 6, goal: base, barWidth: 0.6, barRadius: 4, xAxis: false, yAxis: false });
    const names = Row(M.fillMaxWidth(), days.map((d, i) => say(sayDay(d, ctx.locale, { weekday: "narrow" }), 13, i === 6 ? FontWeight.SemiBold : FontWeight.Normal, i === 6 ? K.ink : K.soft, M.weight(1), { textAlign: TextAlign.Center })));
    const week = left < 100 * F ? [history ? Spacer(M.weight(1)) : plan] : history ? [firm("Last 7 days"), Spacer(M.height(4)), soft(room < 160 * F ? "Start " + base : "Started at " + base + " a day"), Spacer(M.height(8)), chart, Spacer(M.height(4)), names] : [plan];
    const facts = H >= 480 ? Column(M.fillMaxWidth().padding({ top: 16 }), { verticalArrangement: Arrangement.spacedBy(8) }, line(learning ? "Usual gap" : "Goal gap", gapWords), large ? line("At the start", base + " a day") : null) : null;
    return root(Column(M.fillMaxSize().padding(E), head(room), Spacer(M.height(12)), lane(28), Spacer(M.height(8)),
      large ? Row(M.fillMaxWidth(), gapped(6), firm(today2), room >= 300 * F ? soft(usualWords, M.weight(1)) : Spacer(M.weight(1)), soft(goalWords)) : [soft(goalWords), Spacer(M.height(4)), firm(today2), Spacer(M.height(4)), soft(begun ? "Usual " + usual : "at the start")],
      Spacer(M.height(16)), week, facts, Spacer(M.height(16)), keys(high)));
  },
};
