// Voorbeeldgegevens voor ?demo: om de schermen te bekijken zonder in te loggen. Geen echte gegevens.
const d = (days, h = 9, m = 0) => { const x = new Date(); x.setDate(x.getDate() + days); x.setHours(h, m, 0, 0); return x.toISOString(); };
const day = (n) => new Date(d(n, 12)).toLocaleDateString("sv-SE", { timeZone: "Europe/Amsterdam" });
const readings = [];
let t1 = 5000, gas = 3000;
for (let i = 14 * 24; i >= 0; i--) {
  const at = new Date(); at.setMinutes(0, 0, 0); at.setHours(at.getHours() - i);
  const hr = at.getHours();
  t1 += 0.12 + (hr >= 17 && hr <= 21 ? 0.35 : 0) + ((i * 7) % 5) * 0.03;
  gas += hr >= 6 && hr <= 9 ? 0.18 : hr >= 17 && hr <= 22 ? 0.12 : 0.01;
  readings.push({ at: at.toISOString(), import_t1: t1, import_t2: 0, gas_m3: gas });
}
// Getekende kleding, zodat het voorbeeld zonder foto's werkt.
const cloth = (paths) => "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="500" height="600" viewBox="0 0 100 120">${paths}</svg>`);
const shirt = (c) => cloth(`<path d="M34 14q16 12 32 0l26 14-9 24-13-6v60H30V46l-13 6-9-24z" fill="${c}"/>`), pants = (c) => cloth(`<path d="M30 6h40l6 108H56L50 42l-6 72H24z" fill="${c}"/>`), shoes = (c) => cloth(`<path d="M8 78V54h14l22 18v12H8zM56 78V54h14l22 18v12H56z" fill="${c}"/>`);

export const demoData = {
  closet: {
    me: "ik", at: { owner_id: "o", name: "Sam", mine: new URLSearchParams(location.search).get("demo") !== "mama" }, list: [{ owner_id: "o", name: "Sam", mine: true }],
    data: {
      garments: [["1", "Wit overhemd", "top", shirt("#f4f4f2"), 6], ["2", "Donkerblauwe coltrui", "knit", shirt("#223763"), 9, true], ["3", "Grijze hoodie", "knit", shirt("#8b8f96"), 4], ["4", "Zwarte jeans", "bottom", pants("#26262a"), 12, true], ["5", "Beige chino", "bottom", pants("#c2a878"), 5], ["6", "Witte sneakers", "shoes", shoes("#f7f7f7"), 14], ["7", "Groene parka", "jacket", shirt("#43583a"), 3]].map(([id, name, kind, img, wears, dirty]) => ({ id, name, kind, img, wears, dirty })),
      outfits: [{ id: "u1", name: "Uit eten met vrienden", items: ["1", "4", "7", "6"], times: 3, liked: true }, { id: "u2", name: "Naar kantoor", items: ["2", "5", "6"], times: 5 }, { id: "u3", name: "Zondag", items: ["3", "4"], times: 0 }],
      days: [{ day: day(0), name: "Naar kantoor", items: ["2", "5", "6"] }, { day: day(-1), name: "Uit eten met vrienden", items: ["1", "4", "7", "6"], liked: true }, { day: day(-3), name: "Zondag", items: ["3", "4"], liked: false }],
    },
    plans: new URLSearchParams(location.search).get("demo") === "mama" ? [{ author_id: "ik", day: day(3), items: ["1", "4", "7", "6"], body: "Netjes voor het eten", answer: "yes" }] : [],
    reactions: [{ author_id: "m", author_name: "Mama", kind: "day", target: day(-1), liked: true, body: "Staat je goed!" }],
  },
  guest: {
    place: { lat: 52.0907, lng: 5.1214, accuracy: 25, age: 240 },
    agenda: { series: [], events: [["Hockeytraining", 1, 19.5, 1.5], [null, 1, 10, 1], ["Uit eten met vrienden", 3, 18.5, 3], [null, 4, 9, 8], ["Hockeywedstrijd", 5, 14, 2]].map(([title, n, at, len], i) => ({ id: "g" + i, title, all_day: false, starts_at: d(n, Math.floor(at), (at % 1) * 60), ends_at: d(n, Math.floor(at + len), ((at + len) % 1) * 60) })) },
    money: {
      accounts: [{ name: "Betaalrekening", saving: false, balance: 1843.12, at: d(0, 7, 30) }], bunq: { week: 200, balance: 86.4, at: d(0, 7, 30) }, reported: null,
      pots: [{ title: "Spaargeld bij mama", saved: 700, target: null, monthly: 300 }, { title: "Keuken", saved: 450, target: 3000, monthly: 150 }],
      payments: [[0, "Jumbo", -23.45], [-1, "Eigen rekening bunq", -200], [-2, "Zorgverzekering", -142.5], [-3, "Werkgever", 2450], [-4, "Verhuurder", -850], [-6, "Energie", -118]].map(([n, who, amount]) => ({ on: day(n), who, amount })),
    },
  },
  tasks: [
    { id: "1", title: "Zorgverzekering vergelijken", due_at: d(-1), due_all_day: true, status: "open", priority: "high", effort_minutes: 30, next_step: "Zoek je polis op" },
    { id: "7", title: "Mail naar bol.com over mijn vermiste pakket", due_at: d(0), due_all_day: true, status: "open", priority: "normal", effort_minutes: 5 },
    { id: "2", title: "Fiets naar de werkplaats", due_at: d(0), due_all_day: true, status: "open" },
    { id: "3", title: "Cadeau voor zaterdag", due_at: d(2), due_all_day: true, status: "open" },
    { id: "5", title: "Moeder bellen", due_at: d(0, 17), due_all_day: false, status: "open" },
    { id: "6", title: "Bed opmaken", due_at: d(0), due_all_day: true, status: "open", rrule: "FREQ=DAILY" },
    { id: "4", title: "Huurcontract doorlezen", due_at: null, due_all_day: true, status: "open" },
  ],
  prepared: { kind: "mail", to: "klantenservice@voorbeeld.nl", subject: "Pakket niet ontvangen", missing: ["bestelnummer"], next_step: "Zoek je bestelnummer op", text: "Beste,\n\nMijn pakket met bestelnummer [bestelnummer] is niet aangekomen. Kunt u nagaan waar het is en mij laten weten wanneer ik het krijg?\n\nMet vriendelijke groet,\nSam" },
  training: {
    workouts: [{ id: "t1", start_at: d(-1, 14), duration_min: 40, sport: "running", kind: "training", perceived_effort: 6, muscles: null, origin: "health_connect" },
      { id: "t2", start_at: d(-6, 18), duration_min: 35, sport: "fitness", kind: "training", perceived_effort: 6, muscles: ["chest", "shoulders", "core"], origin: "manual" }],
    soreness: [], sleep: [{ end_at: d(0, 7), duration_min: 432 }],
  },
  rewards: {
    workouts: [[-1, "running", 40], [-3, "swimming", 45], [-6, "fitness", 35], [-8, "running", 50], [-10, "hockey", 90], [-11, "fitness", 30], [-15, "running", 40], [-17, "hockey", 90], [-18, "swimming", 40]].map(([n, sport, minutes]) => ({ day: day(n), sport, minutes })),
    tasks: Array.from({ length: 22 }, (_, i) => day(-i)), promises: Array.from({ length: 8 }, (_, i) => ({ id: "c", day: day(-i) })), nights: Array.from({ length: 14 }, (_, i) => ({ day: day(-i), minutes: i % 5 ? 440 : 380 })),
    money: [...[60, 55, 20, 62, 58, 60].map((v, i) => ({ day: day(-5 - 7 * i), amount: -v, category: "drugs" })), { day: day(0), amount: -12, category: "boodschappen" }, { day: day(-12), amount: -18, category: "uitgaan" }, { day: day(-26), amount: -90, category: "uitgaan" }],
  },
  events: [
    { id: "s:1", series_id: "s", recurrence_id: d(0, 18, 30), title: "Rustig lopen (30 min, RPE 4-5)", kind: "sport", origin: "ai", starts_at: d(0, 18, 30), ends_at: d(0, 19), all_day: false },
    { id: "a", title: "Hockeytraining", starts_at: d(2, 19, 30), ends_at: d(2, 21), all_day: false, location_text: "Sportpark" },
    { id: "b", title: "Tandarts", starts_at: d(1, 10), ends_at: d(1, 10, 30), all_day: false },
    { id: "d", title: "Overleg", starts_at: d(1, 10, 15), ends_at: d(1, 11, 30), all_day: false },
    { id: "e", title: "Verjaardag Lisa", starts_at: d(-1, 0), ends_at: d(-1, 0), all_day: true },
    { id: "f", title: "Lunch met Tom", starts_at: d(-2, 12), ends_at: d(-2, 13, 30), all_day: false, location_text: "Centrum" },
    { id: "c", title: "Zwemmen", starts_at: d(3, 7), ends_at: d(3, 8), all_day: false },
    { id: "g", title: "Fietsen 60 min", kind: "sport", origin: "manual", starts_at: d(1, 18), ends_at: d(1, 19), all_day: false },
  ],
  money: {
    accounts: [{ id: "x", name: "Betaalrekening", balance: 1843.12 }, { id: "y", name: "Gezamenlijk", balance: 612.4 }],
    tx: [
      { booked_on: d(0).slice(0, 10), amount: -23.45, counterparty: "Jumbo", category: "boodschappen" },
      { booked_on: d(-2).slice(0, 10), amount: -9.99, counterparty: "Spotify", category: "abonnementen", is_fixed_cost: true },
      { booked_on: d(-3).slice(0, 10), amount: 2450, counterparty: "Werkgever", category: "inkomen", description: "Salaris" },
      { booked_on: d(-4).slice(0, 10), amount: -850, counterparty: "Verhuurder", category: "wonen", is_fixed_cost: true },
      { booked_on: d(-5).slice(0, 10), amount: -41.2, counterparty: "Albert Heijn", category: "boodschappen" },
      ...[1, 2, 3].flatMap((m) => { const x = new Date(); x.setDate(12); x.setMonth(x.getMonth() - m); const on = x.toISOString().slice(0, 10); return [
        { booked_on: on, amount: 2450, counterparty: "Werkgever", category: "inkomen", description: "Salaris" },
        { booked_on: on, amount: -1480, counterparty: "Verhuurder", category: "wonen", is_fixed_cost: true }, { booked_on: on, amount: -720, counterparty: "Jumbo", category: "boodschappen" }]; }),
    ],
  },
  course: (() => {
    const back = (n) => Array.from({ length: n }, (_, i) => -i);
    return {
      done: back(28).filter((i) => i % 2).map((i) => ({ title: ["Rekening betaald", "Garage gebeld", "Was opgevouwen", "Offerte verstuurd"][(i * i) % 4], priority: "normal", completed_at: d(i) })),
      moods: back(14).map((i) => ({ mood_date: day(i), mood: i > -7 ? 4 : 3, energy: 3, stress: 2, satisfaction: 4 })),
      sleep: back(14).map((i) => ({ end_at: d(i, 7), duration_min: 390 + ((i * i) % 5) * 15 })),
      steps: back(14).map((i) => ({ start_at: d(i, 0, 30), value: 6200 + ((i * i) % 7) * 600 })),
      workouts: [-1, -4, -8, -11, -15, -18, -22].map((i) => ({ start_at: d(i, 18), duration_min: 50, sport: "running", kind: "training" })),
    };
  })(),
  energy: readings,
  doneToday: 2,
  trips: [{ title: "Vakantie Spanje", start: day(244), end: day(253) }],
  life: {
    habits: [{ id: "c", title: "Opdracht van de dag", target_per_period: 1, created_at: d(-8) }, { id: "w", title: "Water", target_per_period: 8 }, { id: "h1", title: "30 minuten bewegen", goal_id: "g1", target_per_period: 1 }, { id: "h2", title: "Lezen voor het slapen", target_per_period: 1 }, { id: "h3", title: "Bed opgemaakt", target_per_period: 1, created_at: d(-5) }, { id: "h5", title: "Huis schoongemaakt", target_per_period: 1, rrule: "FREQ=WEEKLY", created_at: d(-20) }, { id: "h6", title: "Afspraken nagekomen", target_per_period: 1, created_at: d(-9) }, { id: "h4", title: "Zwemtechniek", goal_id: "g1", target_per_period: 1 }],
    logs: [...[1, 2, 3, 5, 6, 7, 8].map((i) => ({ habit_id: "c", log_date: day(-i), value: 1 })), { habit_id: "w", log_date: day(0), value: 5 }, ...[0, 1, 2, 3, 4].map((i) => ({ habit_id: "h1", log_date: day(-i), value: 1 })), { habit_id: "h2", log_date: day(-1), value: 1 }, ...[0, 1, 2, 4].map((i) => ({ habit_id: "h3", log_date: day(-i), value: 1 })), ...[3, 9].map((i) => ({ habit_id: "h5", log_date: day(-i), value: 1 })), { habit_id: "h6", log_date: day(-1), value: 1 }, { habit_id: "h6", log_date: day(-3), value: 0 }],
    goals: [{ id: "g1", title: "Halve triatlon", measure: "triathlon_70.3", ends_on: day(174), target_value: 40, unit: "trainingen", current_value: 13 }, { id: "g2", title: "Sparen voor reis", starts_on: day(-70), base: 850, ends_on: day(262), target_value: 3000, unit: "euro", current_value: 850 }, { id: "g3", title: "LED-verhuur starten", ends_on: day(162), target_value: null, current_value: 0 }, { id: "g4", title: "20 boeken lezen", starts_on: day(-20), base: 4, ends_on: `${+day(20).slice(0, 4)}-12-31`, target_value: 20, unit: "boeken", current_value: 4 }, { id: "g5", title: "Stadsloop, 10 km", measure: "event", starts_on: day(-10), ends_on: day(90), current_value: 0 }],
    sleep: [{ end_at: d(0, 7), duration_min: 432 }], steps: [{ start_at: d(0, 0, 30), value: 6420 }],
  },
  house: { me: "ik", id: "h", mine: true, members: [{ member_user_id: "m", member_name: "Mama" }], items: [["h1", "Plinten", "m"], ["h2", "Kabelgootje bij de tv", "ik"], ["h3", "Houder voor de PlayStation achter de tv", "ik"], ["h4", "Verf voor de gang", "m", true]].map(([id, name, user_id, checked = false], i) => ({ id, name, user_id, checked, created_at: d(-9 + i) })) },
  shopping: { list: { id: "l", name: "Boodschappen" }, items: [
    { id: "s1", name: "Havermout", checked: false }, { id: "s2", name: "Bananen", checked: false, quantity: 6 }, { id: "s3", name: "Koffie", checked: true },
  ] },
};
