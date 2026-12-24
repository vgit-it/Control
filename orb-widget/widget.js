// Orb: time since the last orb, against a goal gap that slowly grows.
// Your numbers. A day runs from 4 am to 4 am, so a late night belongs to the day before.
const PER_DAY = 20, DAY_START = 4, WAKE = 8, SLEEP = 25.5; // hours. 25.5 is 1:30 am
const RISE = (WAKE - DAY_START) * 60, REST = (SLEEP - DAY_START) * 60, AWAKE = REST - RISE; // minutes into the day
const SAVED = 20, WAITED = 5; // gold for each orb below the start, and for each goal gap that was waited out

const M = Modifier, MIN = 60000, HOUR = 3600000, DAY = 86400000, P = ColorProvider;
const K = { ground: P("#03642B", "#01421A"), ink: P("#FFFFFF", "#FFFFFF"), soft: P("#C8DDD0", "#B8CABF"), line: P("#639F7C", "#628A71"), accent: P("#EFDD71", "#EFDD71"), onAccent: P("#01421A", "#01421A"), track: P("#2E7E4F", "#3E6F51"), mate: P("#A5DDFE", "#A5DDFE"), onMate: P("#01421A", "#01421A") };
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const sayDay = (day, locale, options) => formatOf(locale, { ...options, timeZone: "UTC" }).format(new Date(day * DAY));
const daysFrom = (first, n) => Array.from({ length: n }, (_, i) => first + i);
const formatOf2 = (locale, v) => new Intl.NumberFormat(locale, v < 10000 ? {} : { notation: "compact", maximumFractionDigits: 1 }).format(v);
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
const earn = (s, gold) => { s.jar += gold; s.earned += gold; };
const remember = (s, step) => { s.short = 0; s.undo = [...s.undo, step].slice(-10); };
// Orbs that gold is counted from: your number, or the learned start if that is higher. A first day that began late counts its share.
const baseOf = (s, day) => {
  const full = Math.max(PER_DAY, Math.round(s.start ?? 0)), first = tapsOf(s, day)[0];
  return s.from !== null && day < s.from && first !== undefined ? Math.round(full * Math.min(1, Math.max(0, (REST - first) / AWAKE))) : full;
};
const payDays = (s, from, to) => { // days that are over. One with no orb is asked about first: clean, or not logged?
  for (let d = from; d <= to; d++) {
    const n = tapsOf(s, d).length;
    if (n) earn(s, Math.max(0, baseOf(s, d) - n) * SAVED);
    else if (!s.asks.includes(d) && !s.missed.includes(d)) s.asks = [...s.asks, d];
  }
};
const settle = (s, now) => { // once a day: learn the start, then let the goal grow
  const today = clock(now).day;
  if (!s.back) { // once: the first days, which an older version did not pay
    s.back = true;
    const logged = Object.keys(s.log).map(Number).filter(d => tapsOf(s, d).length).sort((a, b) => a - b);
    const end = s.start === null ? today - 1 : Math.min(today - 1, logged.filter(d => d >= s.from)[2] ?? 0);
    if (logged.length) payDays(s, logged[0], end);
    if (s.start === null || s.paid === null) s.paid = today - 1;
    s.asks = s.asks.filter(d => d >= today - 3);
  }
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
  if (s.from !== null) payDays(s, Math.max((s.paid ?? today - 1) + 1, today - 14), today - 1);
  s.paid = today - 1;
  s.asks = s.asks.filter(d => d >= today - 3);
  s.missed = s.missed.filter(d => d >= today - 14);
  for (const d of Object.keys(s.log)) if (+d < today - 14) delete s.log[d];
};

widget = {
  // log: day -> minutes of each orb. from: first full day. start: orbs a day at the start. gap: the goal, in minutes
  initialState: { log: {}, last: null, from: null, start: null, gap: five(AWAKE / PER_DAY), since: 0, hits: 0, gaps: 0, undo: [], seen: null,
    // jar: gold in it. earned: all gold ever. paid: last day paid out. asks: days with no orb, not answered. missed: days not logged. takes: what left the jar. short: an amount it could not give. back: the first days are paid
    jar: 0, earned: 0, paid: null, asks: [], missed: [], takes: [], short: 0, back: false },
  leftOut: { small: ["take", "notClean"], tall: ["notClean"] },
  refreshMinutes: 60,
  load(ctx) { ctx.state.short = 0; settle(ctx.state, ctx.now); },
  actions: {
    add(ctx) {
      const s = ctx.state, { day, min } = clock(ctx.now);
      settle(s, ctx.now);
      if (tapsOf(s, day).length >= 300) return;
      const waited = s.last !== null && ctx.now >= goalAt(s.last, s.gap), gold = waited ? WAITED : 0;
      remember(s, [s.last, s.hits, s.gaps, s.from, gold]);
      earn(s, gold);
      if (s.from === null) s.from = min < RISE + 120 ? day : day + 1;
      if (s.last !== null && s.start !== null) { s.gaps++; if (waited) s.hits++; }
      s.log[day] = [...tapsOf(s, day), Math.floor(min)];
      s.last = ctx.now;
    },
    undo(ctx) {
      const s = ctx.state, { day } = clock(ctx.now);
      settle(s, ctx.now);
      if (!s.undo.length) return;
      const step = s.undo[s.undo.length - 1];
      s.undo = s.undo.slice(0, -1);
      if (step.take) { s.jar += step.take; s.takes = s.takes.slice(1); }
      else if (step.day) { s.asks = [...s.asks, step.day].sort((a, b) => a - b); s.missed = s.missed.filter(d => d !== step.day); earn(s, -step.gold); }
      else {
        [s.last, s.hits, s.gaps, s.from] = step;
        earn(s, -(step[4] ?? 0));
        s.log[day] = tapsOf(s, day).slice(0, -1);
      }
    },
    take(ctx, a) { // "500 shoes": the amount, and what for
      const s = ctx.state, found = a.text.match(/\d[\d,]*/), n = found ? +found[0].replace(/,/g, "") : 0;
      settle(s, ctx.now);
      if (!(n > 0)) throw new Error("Type an amount, like 500 shoes");
      if (n > s.jar) { s.short = n; return; } // nothing leaves, and the jar says how much it would need
      s.jar -= n;
      s.takes = [{ n, note: a.text.replace(found[0], " ").replace(/\s+/g, " ").trim().slice(0, 40) }, ...s.takes].slice(0, 5);
      remember(s, { take: n });
    },
    clean(ctx, a) {
      const s = ctx.state, gold = baseOf(s, a.day) * SAVED;
      settle(s, ctx.now);
      if (!s.asks.includes(a.day)) return;
      s.asks = s.asks.filter(d => d !== a.day);
      earn(s, gold);
      remember(s, { day: a.day, gold });
    },
    notClean(ctx, a) {
      const s = ctx.state;
      settle(s, ctx.now);
      if (!s.asks.includes(a.day)) return;
      s.asks = s.asks.filter(d => d !== a.day);
      s.missed = [...s.missed, a.day];
      remember(s, { day: a.day, gold: 0 });
    },
  },
  timeline(ctx) {
    const s = ctx.state, hour = Math.ceil((ctx.now + 1) / HOUR) * HOUR, times = [0, 1, 2, 3, 4].map(i => hour + i * HOUR);
    if (s.last !== null) times.push(goalAt(s.last, s.gap), s.last + 9.5 * HOUR, s.last + 48 * HOUR, s.last + 10 * MIN);
    return [...new Set(times)].filter(t => t > ctx.now && t < ctx.now + 3 * DAY).sort((a, b) => a - b).map(at => ({ at, state: {} }));
  },
  render(ctx) {
    const s = ctx.state, W = ctx.width, H = ctx.height, E = edge(ctx), F = ctx.fontScale, room = W - 2 * E;
    const flat = H < 160, small = ctx.size === "small", wide = ctx.size === "wide", large = ctx.size === "large";
    const { day: today, min } = clock(ctx.now), n = tapsOf(s, today).length, begun = s.last !== null, learning = s.start === null;
    const goal = begun ? goalAt(s.last, s.gap) : 0, met = begun && ctx.now >= goal, age = begun ? ctx.now - s.last : 0;
    const mid = { verticalAlignment: Alignment.CenterVertically }, gapped = d => ({ ...mid, horizontalArrangement: Arrangement.spacedBy(d) });

    // What is usual by this hour: the last 7 full days, or an even spread of the start value.
    const past = s.from === null ? [] : daysFrom(today - 7, 7).filter(d => d >= s.from && !s.missed.includes(d));
    const usual = Math.round(past.length ? past.reduce((sum, d) => sum + tapsOf(s, d).filter(m => m <= min).length, 0) / past.length : PER_DAY * Math.min(1, Math.max(0, (min - RISE) / AWAKE)));

    // Words
    const gapWords = s.gap < 90 ? s.gap + " min" : Math.floor(s.gap / 60) + "h" + (s.gap % 60 ? " " + (s.gap % 60) + "m" : "");
    const h12 = ctx.units.hours === 12, far = goal - ctx.now > 20 * HOUR;
    let goalTime = formatOf(ctx.locale, { hour: "numeric", minute: "2-digit", hour12: h12, ...(far ? { weekday: "short" } : {}) }).format(new Date(goal));
    if (small && !far) goalTime = goalTime.replace(/\s?[AP]M$/i, "");
    const goalWords = !begun ? "Gap " + gapWords : met ? "Goal met, +" + WAITED : "Goal " + goalTime;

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
    const keys = high => Row(M.fillMaxWidth(), gapped(8), plus(M.weight(1), high), (small ? second : undo)(high));
    const soft = (text, m = M, more) => say(text, 13, FontWeight.Normal, K.soft, m, more), firm = (text, m = M) => say(text, 13, FontWeight.SemiBold, K.ink, m);
    const today2 = begun ? n + " today" : PER_DAY + " a day", usualWords = begun ? "usually " + usual + " by now" : "at the start";
    // The jar: gold, a pile that grows with it, and the way to take some out.
    const tonight = Math.max(0, baseOf(s, today) - n) * SAVED;
    const amount = v => formatOf2(ctx.locale, v), coin = Icon("token", M.size(20), { tint: K.accent });
    const quiet = (text, onClick, says) => OutlinedButton(M.height(32).semantics({ contentDescription: says }), { onClick, shape: CircleShape, border: BorderStroke(1, K.line), colors: ButtonDefaults.outlinedButtonColors({ contentColor: K.ink }), contentPadding: PaddingValues({ horizontal: 12 }) }, say(text, 13, FontWeight.SemiBold, K.ink));
    const narrow = room < 130 * F, tight = H < 340 * F; // a slim or a low cell
    const takeOut = narrow && ctx.size === "tall" ? Box(M.size(32).border(1, K.line, CircleShape).clip(CircleShape).clickable(action("take")), { contentAlignment: Alignment.Center }, Icon("minus", M.size(20), { tint: K.ink, contentDescription: "Take gold out" })) : quiet(large ? "Take out" : "Take", action("take"), "Take gold out");
    const coins = Math.ceil(30 * (1 - Math.exp(-s.jar / 3000)));
    const pile = Canvas(M.size(68, 40).semantics({ contentDescription: "Pile of gold" }), d => { for (let i = 0; i < Math.max(5, coins); i++) d.drawRoundRect({ color: i < coins ? K.accent : K.track, topLeft: Offset(i % 5 * 14, 35 - Math.floor(i / 5) * 7), size: Size(12, 5), cornerRadius: CornerRadius(2) }); });
    const ask = s.asks.length ? s.asks[s.asks.length - 1] : null, askWords = ask === null ? "" : "Clean " + sayDay(ask, ctx.locale, { weekday: "short" }) + "?";
    const yes = d => Box(M.size(d).background(K.mate, CircleShape).clip(CircleShape).clickable(action("clean", { day: ask })), { contentAlignment: Alignment.Center }, Icon("check", M.size(20), { tint: K.onMate, contentDescription: "Yes, clean day" }));
    // Where there is no room for a row of its own, the question takes the place of undo, but not just after an orb.
    const asking = ask !== null && (!canUndo || age > 10 * MIN), second = d => asking ? yes(d) : undo(d);
    const jarRow = ask !== null
      ? Row(M.fillMaxWidth().heightIn({ min: 40 }), gapped(8), say(askWords, 13, FontWeight.SemiBold, K.ink, M.weight(1), { maxLines: 2 }), yes(32), ctx.size === "tall" ? null : quiet("No", action("notClean", { day: ask }), "No, not logged"))
      : ctx.size === "tall" ? Row(M.fillMaxWidth().heightIn({ min: 40 }), gapped(4), narrow ? null : coin, say(s.short ? (narrow ? amount(s.short) + "?" : "Need " + amount(s.short)) : amount(s.jar), s.short ? 13 : 15, FontWeight.Bold, K.ink, M.weight(1)), takeOut)
      : Row(M.fillMaxWidth().heightIn({ min: large && !tight ? 58 * F : 40 }), gapped(12), large && room >= 290 * F ? pile : coin, Column(M.weight(1), { verticalArrangement: Arrangement.spacedBy(4) }, say(amount(s.jar) + " gold", 15, FontWeight.Bold, K.ink), s.short ? soft("Need " + amount(s.short)) : [begun && (large || H >= 200 * F) ? soft("+" + amount(tonight) + " tonight") : null, large && !tight ? soft(amount(s.earned) + " earned") : null]), takeOut);
    const root = child => MaterialTheme({ colorScheme: { primary: K.accent, onPrimary: K.onAccent } }, Surface({ color: K.ground, contentColor: K.ink }, child));
    const head = (space, most) => Column({ verticalArrangement: Arrangement.spacedBy(4) }, title, heroOf(space, most));

    if (flat && wide) return root(Row(M.fillMaxSize().padding({ horizontal: E }), gapped(12),
      Column(M.weight(1), { verticalArrangement: Arrangement.spacedBy(4) }, H >= 120 ? title : null, heroOf(room - 124), H >= 96 ? firm(asking ? askWords : today2 + (W >= 330 * F ? ", " + amount(s.jar) + " gold" : "")) : null),
      plus(M.width(64), 48), second(40)));

    if (small) {
      const both = room >= 125 * F, short = H < 176;
      return root(Column(M.fillMaxSize().padding(E), Column({ verticalArrangement: Arrangement.spacedBy(4) }, Row(M.fillMaxWidth().heightIn({ min: 20 }), gapped(4), short && asking ? say(askWords, 15, FontWeight.Normal, K.ink, M.weight(1)) : [Box(M.weight(1), title), room >= 134 * F ? [coin, firm(amount(s.jar))] : null]), heroOf(room, short ? 28 : 34)), Spacer(M.weight(1)), lane(short ? 12 : 24),
        !short ? Row(M.fillMaxWidth().padding({ top: 4 }), asking ? firm(askWords) : [both && !met ? firm(today2, M.weight(1)) : null, soft(goalWords)]) : null, Spacer(M.weight(1)), keys(40)));
    }

    if (wide) {
      const low = H < 200 * F, meta = Row(M.fillMaxWidth(), gapped(6), firm(today2), room >= 310 * F ? soft(usualWords, M.weight(1)) : Spacer(M.weight(1)), soft(goalWords));
      return root(Column(M.fillMaxSize().padding(E),
        Row(M.fillMaxWidth(), gapped(8), Column(M.weight(1), { verticalArrangement: Arrangement.spacedBy(4) }, title, heroOf(room - 128, low ? 28 : 34)), undo(40), plus(M.width(room >= 300 ? 88 : 64), 48)),
        Spacer(M.weight(1)), lane(low ? 12 : 24), low ? null : [Spacer(M.height(4)), meta], Spacer(M.weight(1)), jarRow));
    }

    // Tall and large: the last 7 days against the start, or the plan while there is no full day.
    const base = Math.round(s.start ?? PER_DAY), days = daysFrom(today - 6, 7), history = begun && Object.keys(s.log).some(d => +d < today && tapsOf(s, d).length);
    const high = tight ? 40 : large ? 48 : 44, left = H - 2 * E - 114 - (large ? 16 : 35) * F - 24 - high - (large ? 66 : 52) - (H >= 480 ? 100 : 0); // room for the week or the plan
    const line = (a, b) => large ? Row(M.fillMaxWidth(), gapped(8), firm(a, M.weight(1)), soft(b)) : Column(M.fillMaxWidth(), { verticalArrangement: Arrangement.spacedBy(4) }, firm(a), soft(b));
    const steps = [["First 3 days", "Learn your gap"], ["Reach goal", "+" + WAITED + " gold"], ["Orb saved", "+" + SAVED + " gold"], ["In the end", "Zero orbs"]].slice(0, Math.max(0, Math.floor(left / ((large ? 28 : 52) * F))));
    const plan = Column(M.weight(1).fillMaxWidth(), { verticalArrangement: Arrangement.SpaceEvenly }, steps.map(([a, b]) => line(a, b)));
    const chart = Chart(M.weight(1).fillMaxWidth(), { type: "bar", data: days.map(d => ({ x: sayDay(d, ctx.locale, { weekday: "short" }), y: tapsOf(s, d).length })), color: K.accent, highlight: 6, goal: base, barWidth: 0.6, barRadius: 4, xAxis: false, yAxis: false });
    const names = Row(M.fillMaxWidth(), days.map((d, i) => say(sayDay(d, ctx.locale, { weekday: "narrow" }), 13, i === 6 ? FontWeight.SemiBold : FontWeight.Normal, i === 6 ? K.ink : K.soft, M.weight(1), { textAlign: TextAlign.Center })));
    const week = left < (large ? 100 : 86) * F ? [history ? Spacer(M.weight(1)) : plan] : history ? [large ? Row(M.fillMaxWidth(), gapped(6), firm("Last 7 days", M.weight(1)), soft("Start " + base)) : firm("7 days"), Spacer(M.height(8)), chart, Spacer(M.height(4)), names] : [plan];
    const note = t => Row(M.fillMaxWidth(), gapped(8), say(t.note || "Taken out", 13, FontWeight.SemiBold, K.ink, M.weight(1), { maxLines: 2 }), soft("\u2212" + amount(t.n)));
    const facts = H >= 480 ? large && s.takes.length ? Column(M.fillMaxWidth().padding({ top: 16 }), { verticalArrangement: Arrangement.spacedBy(8) }, s.takes.slice(0, 2).map(note)) : Column(M.fillMaxWidth().padding({ top: 16 }), { verticalArrangement: Arrangement.spacedBy(8) }, line(learning ? "Usual gap" : "Goal gap", gapWords), large ? line("At the start", base + " a day") : null) : null;
    return root(Column(M.fillMaxSize().padding(E), head(room, tight ? 28 : 34), Spacer(M.height(tight ? 8 : 12)), lane(tight ? 12 : 28), Spacer(M.height(8)),
      large ? Row(M.fillMaxWidth(), gapped(6), firm(today2), room >= 300 * F ? soft(usualWords, M.weight(1)) : Spacer(M.weight(1)), soft(goalWords)) : [soft(goalWords), Spacer(M.height(4)), firm(today2 + (begun && room >= 130 * F ? ", usual " + usual : ""))],
      Spacer(M.height(8)), jarRow, Spacer(M.height(tight ? 4 : 12)), week, facts, Spacer(M.height(tight ? 4 : 16)), keys(high)));
  },
};
