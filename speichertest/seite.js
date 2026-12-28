import * as speicher from "./speicher.js";

const FASSUNG = "0.2";
const BEISPIELE = ["Mehr Zeit am Meer", "Jede Woche ein Brief", "Ein ruhiger Frühling"];
const $ = (id) => document.getElementById(id);
const zeit = (d) => new Date(d).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "medium" });
const melden = (id, text, fehler = false) => {
  $(id).textContent = text;
  $(id).classList.toggle("fehler", fehler);
};

let stand = speicher.leererStand();
let offen = false; // geändert, aber noch nicht gespeichert
let laeuft = null; // höchstens ein Schreibvorgang gleichzeitig
let dauerhaft = "unbekannt";
let gelesen; // geprüfte Sicherung, wartet auf Bestätigung

function zeigen() {
  if ($("eintrag").value !== stand.eintrag) $("eintrag").value = stand.eintrag;
  const n = stand.wuensche.length;
  $("falten").disabled = n > 0;
  $("verbrennen").disabled = n === 0;
  melden("zettel", n || stand.verbrannt ? `${n} gefaltet, ${stand.verbrannt} verbrannt` : "Noch keine Zettel");
}

// Schreibt sofort. Kommt währenddessen etwas dazu, folgt gleich der neueste Stand.
function sichereAblage() {
  laeuft ??= (async () => {
    while (offen) {
      offen = false;
      const kopie = structuredClone(stand);
      try {
        if (await speicher.speichern(kopie)) melden("gespeichert", `Gespeichert: ${zeit(kopie.geaendert)}`);
      } catch (e) {
        offen = true;
        melden("gespeichert", `Nicht gespeichert: ${e?.message ?? e}`, true);
        break;
      }
    }
  })().finally(() => (laeuft = null));
  return laeuft;
}

function geaendert() {
  stand.geaendert = new Date().toISOString();
  offen = true;
  return sichereAblage();
}

async function vomHandyLaden() {
  await sichereAblage();
  if (offen) return; // Speichern ist gescheitert: Eingabe nicht überschreiben
  const neu = await speicher.laden();
  if (offen) return;
  stand = neu;
  zeigen();
}

$("eintrag").addEventListener("input", (e) => {
  stand.eintrag = e.target.value;
  geaendert();
});
$("falten").addEventListener("click", () => {
  stand.wuensche = [...BEISPIELE];
  stand.verbrannt = 0;
  zeigen();
  geaendert();
});
$("verbrennen").addEventListener("click", () => {
  stand.wuensche.splice(Math.floor(Math.random() * stand.wuensche.length), 1);
  stand.verbrannt++;
  zeigen();
  geaendert();
});

// Beim Wegwischen oder Wechseln sofort ablegen, beim Zurückkommen den aktuellen Stand holen.
document.addEventListener("visibilitychange", () => {
  if (document.hidden) sichereAblage();
  else if (bereit) vomHandyLaden().catch((e) => melden("start", `Fehler beim Laden: ${e.message}`, true));
});
addEventListener("pagehide", sichereAblage);

// Kurzes Protokoll für den Testbericht. Es übersteht Löschen und Neuladen.
const ABLAUF = "speichertest-ablauf";
function notieren(text) {
  try {
    const alt = JSON.parse(localStorage.getItem(ABLAUF) ?? "[]");
    localStorage.setItem(ABLAUF, JSON.stringify([...alt, `${zeit(Date.now())} ${text}`].slice(-25)));
  } catch {}
}
function ablauf() {
  try {
    return JSON.parse(localStorage.getItem(ABLAUF) ?? "[]");
  } catch {
    return [];
  }
}
const kurz = () => `Eintrag ${stand.eintrag.length} Zeichen, ${stand.wuensche.length} gefaltet, ${stand.verbrannt} verbrannt`;

function dateiname() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `raunaechte-sicherung-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.json`;
}

function herunterladen(name, text) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

$("sichern").addEventListener("click", async () => {
  try {
    const name = dateiname();
    // Die Auswahl muss direkt auf das Antippen folgen, sonst lehnt der Browser sie ab.
    const ziel = window.showSaveFilePicker
      ? await showSaveFilePicker({ id: "sicherung", suggestedName: name, types: [{ description: "Sicherung", accept: { "application/json": [".json"] } }] })
      : null;
    await sichereAblage();
    const text = await speicher.sicherungErzeugen(stand);
    if (!ziel) {
      herunterladen(name, text);
      melden("gesichert", `Datei erstellt: ${name}. Schau nach, ob sie bei den Downloads liegt.`);
      notieren(`Sicherung als Download: ${kurz()}`);
      return;
    }
    const datei = await ziel.createWritable();
    await datei.write(text);
    await datei.close();
    // Zurücklesen: Nur eine lesbare Datei gilt als Sicherung.
    await speicher.sicherungLesen(await (await ziel.getFile()).text());
    melden("gesichert", `Gesichert und geprüft: ${ziel.name}`);
    notieren(`Sicherung am gewählten Ort, geprüft: ${kurz()}`);
  } catch (e) {
    if (e.name === "AbortError") return melden("gesichert", "Abgebrochen, es wurde nichts gesichert.");
    melden("gesichert", `Sicherung fehlgeschlagen: ${e.message}`, true);
    notieren(`Sicherung fehlgeschlagen: ${e.name} ${e.message}`);
  }
});

let stufe = 0;
function fragen(neu) {
  stufe = neu;
  $("frage").hidden = !stufe;
  $("loeschen").hidden = !!stufe;
  $("fragetext").textContent = stufe === 1 ? "Hast du eine Sicherung gespeichert?" : "Wirklich alles löschen? Das lässt sich nur mit einer Sicherung rückgängig machen.";
  $("ja").textContent = stufe === 1 ? "Ja, weiter" : "Endgültig löschen";
}
$("loeschen").addEventListener("click", () => fragen(1));
$("nein").addEventListener("click", () => fragen(0));
$("ja").addEventListener("click", async () => {
  if (stufe === 1) return fragen(2);
  try {
    offen = false;
    await laeuft;
    await speicher.allesLoeschen();
    notieren("Alles gelöscht");
    bereit = false;
    stand = speicher.leererStand();
    zeigen();
    melden("gespeichert", "");
    for (const id of ["eintrag", "falten", "verbrennen", "sichern", "holen"]) $(id).disabled = true;
    fragen(0);
    $("loeschen").hidden = true;
    $("geloescht").hidden = false;
  } catch (e) {
    $("fragetext").textContent = `Löschen fehlgeschlagen: ${e.message}`;
  }
});
$("neu").addEventListener("click", () => location.reload());

$("holen").addEventListener("click", async () => {
  if (!window.showOpenFilePicker) return $("datei").click();
  try {
    const [wahl] = await showOpenFilePicker({ id: "sicherung" });
    await pruefen(await wahl.getFile());
  } catch (e) {
    if (e.name !== "AbortError") melden("geholt", `Auswahl fehlgeschlagen: ${e.message}`, true);
  }
});
$("datei").addEventListener("change", async (ev) => {
  const datei = ev.target.files[0];
  ev.target.value = "";
  if (datei) await pruefen(datei);
});
async function pruefen(datei) {
  $("einspielen").hidden = true;
  try {
    gelesen = await speicher.sicherungLesen(await datei.text());
    let text = `Sicherung vom ${zeit(gelesen.erstellt)}. Sie ersetzt alles, was jetzt auf der Seite steht.`;
    if (gelesen.stand.wuensche.length) text += " Zettel, die du danach verbrannt hast, liegen dann wieder gefaltet da.";
    $("einspieltext").textContent = text;
    $("einspielen").hidden = false;
    melden("geholt", "");
  } catch (e) {
    melden("geholt", `${e.message} Es wurde nichts geändert.`, true);
  }
}
$("einspielennein").addEventListener("click", () => ($("einspielen").hidden = true));
$("einspielenja").addEventListener("click", async () => {
  try {
    await sichereAblage();
    await speicher.speichern(gelesen.stand);
    stand = await speicher.laden();
    zeigen();
    $("einspielen").hidden = true;
    melden("gespeichert", stand.geaendert ? `Gespeichert: ${zeit(stand.geaendert)}` : "");
    melden("geholt", "Wiederhergestellt. Vergleich den Eintrag und die Zettel oben.");
    notieren(`Wiederhergestellt: ${kurz()}`);
  } catch (e) {
    melden("geholt", `Wiederherstellen fehlgeschlagen: ${e.message}`, true);
  }
});

const NOTIZ = "speichertest-notiz";
try {
  $("notiz").value = localStorage.getItem(NOTIZ) ?? "";
} catch {}
$("notiz").addEventListener("input", (e) => {
  try {
    localStorage.setItem(NOTIZ, e.target.value);
  } catch {
    melden("kopiert", "Notiz wird nicht gespeichert, bitte gleich kopieren.", true);
  }
});
const alsApp = () => matchMedia("(display-mode: standalone)").matches;
$("kopieren").addEventListener("click", async () => {
  const text = [
    `Speichertest ${FASSUNG}, ${zeit(Date.now())}`,
    `Notizen: ${$("notiz").value.trim() || "keine"}`,
    `Ansicht: ${alsApp() ? "App vom Startbildschirm" : "Browser"}`,
    `Dauerhafter Speicher: ${dauerhaft}`,
    `Jetzt: ${kurz()}`,
    "Ablauf:",
    ...ablauf(),
    `Browser: ${navigator.userAgent}`,
  ].join("\n");
  try {
    await navigator.clipboard.writeText(text);
    melden("kopiert", "Kopiert");
  } catch {
    melden("kopiert", "Kopieren ging nicht. Markier den Text im Feld von Hand.", true);
  }
});

// Chrome meldet, wenn sich die Seite als App installieren lässt. Sonst bleibt der Knopf weg.
let einladung;
addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  einladung = e;
  $("installieren").hidden = false;
});
addEventListener("appinstalled", () => ($("installieren").hidden = true));
$("installieren").addEventListener("click", async () => {
  $("installieren").hidden = true;
  await einladung?.prompt();
});

let bereit = false;
async function start() {
  try {
    stand = await speicher.laden();
    bereit = true;
    zeigen();
    for (const id of ["eintrag", "sichern", "loeschen", "holen"]) $(id).disabled = false;
    notieren(`Geöffnet (${alsApp() ? "App" : "Browser"}): ${kurz()}`);
    melden("start", stand.geaendert ? `Geöffnet ${zeit(Date.now())}. Stand vom ${zeit(stand.geaendert)} gefunden.` : `Geöffnet ${zeit(Date.now())}. Noch nichts gespeichert.`);
  } catch (e) {
    melden("start", `Speichern ist hier nicht möglich: ${e?.message ?? e}`, true);
  }
  try {
    const s = navigator.storage;
    dauerhaft = (await s.persisted()) || (await s.persist()) ? "ja" : "nein";
  } catch {}
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
}
start();
