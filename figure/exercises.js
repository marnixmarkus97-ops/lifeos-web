// Uitleg en keuze per oefening. Computer en telefoon gebruiken dit bestand allebei, dus het advies is overal gelijk.
// use: hoeveel een oefening van een spiergroep vraagt, van 0 tot 1. Vanaf .8 is het waar je hem voor doet.
// Bronnen: Myer e.a. 2014 over de squat (PMC4262933), NASM Exercise Library (deadlift), Human Kinetics en Stronger by Science (bankdrukken), University of Nebraska Medical Center (roeien).
export const EXERCISES = {
  squat: {
    name: "Squat", variant: "Stang op je rug", use: { quads: 1, glutes: .9, hamstrings: .4, core: .5, back: .3 }, legs: true,
    how: ["Zet je voeten op schouderbreedte, tenen iets naar buiten.", "Span je buik aan en zak rustig, alsof je op een stoel gaat zitten.", "Laat je knieën dezelfde kant op wijzen als je tenen.", "Duw je hele voet in de vloer en kom omhoog."],
    wrong: ["Je knieën zakken naar binnen.", "Je hakken komen los.", "Je rug wordt bol onderin. Zak dan minder diep."],
    why: "Sterke benen voor fietsen, lopen en sprinten bij hockey.",
  },
  deadlift: {
    name: "Deadlift", variant: "Stang vanaf de vloer", use: { hamstrings: 1, glutes: 1, back: .8, quads: .5, core: .5, arms: .3 }, legs: true, lowBack: true,
    how: ["Ga met het midden van je voeten onder de stang staan.", "Pak de stang net buiten je benen en maak je rug recht.", "Duw de vloer weg. Je heup en schouders gaan samen omhoog.", "Hou de stang dicht langs je benen, omhoog en omlaag."],
    wrong: ["Je rug wordt bol. Maak het gewicht lichter.", "Je heup schiet eerst omhoog.", "Je hangt bovenin achterover."],
    why: "Billen en hamstrings geven kracht bij lopen en helpen bij sprinten.",
  },
  bench: {
    name: "Bankdrukken", variant: "Stang, op een vlakke bank", use: { chest: 1, arms: .6, shoulders: .6 }, partner: true,
    how: ["Leg je hoofd, schouders en billen op de bank, voeten plat op de vloer.", "Trek je schouderbladen naar elkaar toe.", "Laat de stang rustig zakken naar de onderkant van je borst.", "Hou je ellebogen schuin langs je lijf en druk omhoog tot boven je schouders."],
    wrong: ["Je ellebogen staan recht opzij.", "De stang stuitert op je borst.", "Je billen komen los van de bank."],
    why: "Borst en armen, goed voor je slag bij zwemmen.",
  },
  row: {
    name: "Roeien", variant: "Voorovergebogen met de stang", use: { back: 1, arms: .6, shoulders: .4, core: .4, hamstrings: .3 }, lowBack: true,
    how: ["Buig je knieën licht en kantel vanuit je heup tot je romp ongeveer half voorover hangt.", "Hou je rug recht en je nek in het verlengde.", "Trek de stang naar de onderkant van je ribben.", "Laat hem rustig zakken tot je armen recht zijn."],
    wrong: ["Je komt steeds verder overeind. Dan is het te zwaar.", "Je rug wordt bol.", "Je zwaait de stang omhoog."],
    why: "Een sterke rug voor zwemmen en voor je houding op de fiets.",
  },
};
export const ORDER = ["squat", "deadlift", "bench", "row"];
const LABEL = { quads: "bovenbenen voor", hamstrings: "bovenbenen achter", glutes: "billen", calves: "kuiten", chest: "borst", back: "rug", shoulders: "schouders", arms: "armen", core: "buik en romp" };
export const label = (k) => LABEL[k][0].toUpperCase() + LABEL[k].slice(1);
const names = (l) => (l.length < 2 ? LABEL[l[0]] : l.slice(0, -1).map((k) => LABEL[k]).join(", ") + " en " + LABEL[l.at(-1)]);

/**
 * Past deze oefening nu? body: { status: [{ key, sore, ready }], call, legsSoon }. call is het krachtadvies van vandaag, legsSoon: vandaag of morgen lopen, fietsen of hockey.
 * fit: "yes" | "light" | "no".
 */
export function fits(key, body) {
  const x = EXERCISES[key], at = (k) => body.status.find((s) => s.key === k) || { sore: 0, ready: true }, uses = (min) => Object.keys(x.use).filter((k) => x.use[k] >= min);
  const sore = uses(.5).filter((k) => at(k).sore >= 2).concat(x.lowBack && at("back").sore && at("back").sore < 2 ? ["back"] : []), stiff = uses(.5).filter((k) => at(k).sore === 1);
  if (sore.length) return { fit: "no", why: `Sla deze over. Je hebt spierpijn in je ${names(sore)}.` };
  if (body.call === "rest") return { fit: "no", why: "Vandaag is rust beter." };
  if (body.call === "done") return { fit: "no", why: "Je deed vandaag al kracht." };
  if (body.call === "enough") return { fit: "no", why: "Je deed al twee keer kracht deze week." };
  if (x.legs && body.legsSoon) return { fit: "no", why: `Bewaar je ${x.lowBack ? "benen en onderrug" : "benen"} voor je volgende training.` };
  const busy = uses(.8).filter((k) => !at(k).ready);
  if (busy.length) return { fit: "no", why: `Je ${names(busy)} ${busy.length > 1 || !["back", "chest"].includes(busy[0]) ? "herstellen" : "herstelt"} nog.` };
  if (stiff.length) return { fit: "light", why: `Hou het licht. Je ${names(stiff)} ${stiff.length > 1 || !["back", "chest", "core"].includes(stiff[0]) ? "voelen" : "voelt"} nog wat stijf.` };
  if (x.lowBack && body.legsSoon) return { fit: "light", why: "Hou het licht. Je onderrug heb je nodig bij je volgende training." };
  return { fit: "yes", why: "Je spieren hiervoor zijn hersteld." };
}

/** Wat vandaag past staat voorop. rest is wat je beter overslaat; why staat er alleen als er niets past. */
export function today(body) {
  const all = ORDER.map((k) => ({ k, ...fits(k, body) })), ok = all.filter((x) => x.fit !== "no").sort((a, b) => (a.fit === "light") - (b.fit === "light"));
  return { ok: ok.map((x) => x.k), rest: all.filter((x) => x.fit === "no").map((x) => x.k), why: ok.length ? "" : body.call === "rest" ? "Rust is vandaag beter. Een wandeling mag altijd." : new Set(all.map((x) => x.why)).size === 1 ? all[0].why : "De spieren voor deze oefeningen herstellen nog." };
}
