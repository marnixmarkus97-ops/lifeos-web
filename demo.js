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
export const demoData = {
  tasks: [
    { id: "1", title: "Zorgverzekering vergelijken", due_at: d(-1), due_all_day: true, status: "open", priority: "high" },
    { id: "2", title: "Fiets naar de werkplaats", due_at: d(0), due_all_day: true, status: "open" },
    { id: "3", title: "Cadeau voor zaterdag", due_at: d(2), due_all_day: true, status: "open" },
    { id: "5", title: "Moeder bellen", due_at: d(0, 17), due_all_day: false, status: "open" },
    { id: "6", title: "Bed opmaken", due_at: d(0), due_all_day: true, status: "open", rrule: "FREQ=DAILY" },
    { id: "4", title: "Huurcontract doorlezen", due_at: null, due_all_day: true, status: "open" },
  ],
  events: [
    { id: "a", title: "Hockeytraining", starts_at: d(0, 19, 30), ends_at: d(0, 21), all_day: false, location_text: "Sportpark" },
    { id: "b", title: "Tandarts", starts_at: d(1, 10), ends_at: d(1, 10, 30), all_day: false },
    { id: "d", title: "Overleg", starts_at: d(1, 10, 15), ends_at: d(1, 11, 30), all_day: false },
    { id: "e", title: "Verjaardag Lisa", starts_at: d(-1, 0), ends_at: d(-1, 0), all_day: true },
    { id: "f", title: "Lunch met Tom", starts_at: d(-2, 12), ends_at: d(-2, 13, 30), all_day: false, location_text: "Centrum" },
    { id: "c", title: "Zwemmen", starts_at: d(3, 7), ends_at: d(3, 8), all_day: false },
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
  shopping: { list: { id: "l", name: "Huis" }, items: [
    { id: "s1", name: "Havermout", checked: false }, { id: "s2", name: "Bananen", checked: false, quantity: 6 }, { id: "s3", name: "Koffie", checked: true },
  ] },
};
