// Voorbeeldgegevens voor ?demo: om de schermen te bekijken zonder in te loggen. Geen echte gegevens.
const d = (days, h = 9, m = 0) => { const x = new Date(); x.setDate(x.getDate() + days); x.setHours(h, m, 0, 0); return x.toISOString(); };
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
    { id: "1", title: "Zorgverzekering vergelijken", due_at: d(-1), due_all_day: true, status: "open" },
    { id: "2", title: "Fiets naar de werkplaats", due_at: d(0), due_all_day: true, status: "open" },
    { id: "3", title: "Cadeau voor zaterdag", due_at: d(2), due_all_day: true, status: "open" },
    { id: "4", title: "Huurcontract doorlezen", due_at: null, due_all_day: true, status: "open" },
  ],
  events: [
    { id: "a", title: "Hockeytraining", starts_at: d(0, 19, 30), ends_at: d(0, 21), all_day: false, location_text: "Sportpark" },
    { id: "b", title: "Tandarts", starts_at: d(1, 10), ends_at: d(1, 10, 30), all_day: false },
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
    ],
  },
  energy: readings,
  shopping: { list: { id: "l", name: "Huis" }, items: [
    { id: "s1", name: "Havermout", checked: false }, { id: "s2", name: "Bananen", checked: false, quantity: 6 }, { id: "s3", name: "Koffie", checked: true },
  ] },
};
