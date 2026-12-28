// Speicherung und Sicherung. Kein Bezug zur Oberfläche, damit der Bau das übernehmen kann.
const DB_NAME = "raunaechte-test";
const STORE = "daten";
const FORMAT = "raunaechte-sicherung";
const FORMAT_FASSUNG = 1;

let gesperrt = false; // nach dem Löschen bis zum Neuladen

function oeffnen() {
  return new Promise((ok, fehler) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => fehler(r.error);
    r.onblocked = () => fehler(new Error("Datenbank ist blockiert"));
  });
}

async function vorgang(modus, arbeit) {
  const db = await oeffnen();
  try {
    return await new Promise((ok, fehler) => {
      const t = db.transaction(STORE, modus, { durability: "strict" });
      const anfrage = arbeit(t.objectStore(STORE));
      t.oncomplete = () => ok(anfrage?.result);
      t.onabort = t.onerror = () => fehler(t.error);
    });
  } finally {
    db.close();
  }
}

export const leererStand = () => ({ eintrag: "", geaendert: null, wuensche: [], verbrannt: 0 });

export async function laden() {
  return (await vorgang("readonly", (s) => s.get("stand"))) ?? leererStand();
}

export async function speichern(stand) {
  if (gesperrt) return false;
  await vorgang("readwrite", (s) => s.put(stand, "stand"));
  return true;
}

export async function allesLoeschen() {
  gesperrt = true;
  await vorgang("readwrite", (s) => s.clear());
}

// Gefaltete Wünsche: nur gegen zufälliges Mitlesen verdeckt, keine Verschlüsselung.
function verdecken(text) {
  const daten = new TextEncoder().encode(text);
  const muster = crypto.getRandomValues(new Uint8Array(16));
  const alles = new Uint8Array(16 + daten.length);
  alles.set(muster);
  daten.forEach((b, i) => (alles[16 + i] = b ^ muster[i % 16]));
  return btoa(Array.from(alles, (b) => String.fromCharCode(b)).join(""));
}

function aufdecken(code) {
  const alles = Uint8Array.from(atob(code), (z) => z.charCodeAt(0));
  const daten = alles.slice(16).map((b, i) => b ^ alles[i % 16]);
  return new TextDecoder("utf-8", { fatal: true }).decode(daten);
}

async function pruefsumme(inhalt) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(inhalt)));
  return Array.from(new Uint8Array(h), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function sicherungErzeugen(stand) {
  const inhalt = { ...stand, wuensche: stand.wuensche.map(verdecken) };
  return JSON.stringify(
    {
      format: FORMAT,
      fassung: FORMAT_FASSUNG,
      erstellt: new Date().toISOString(),
      pruefsumme: await pruefsumme(inhalt),
      inhalt,
    },
    null,
    2,
  );
}

// Prüft die Datei vollständig, bevor irgendetwas auf dem Handy geändert wird.
export async function sicherungLesen(text) {
  let datei;
  try {
    datei = JSON.parse(text);
  } catch {
    throw new Error("Diese Datei ist keine Sicherung oder unvollständig.");
  }
  if (datei?.format !== FORMAT) throw new Error("Diese Datei ist keine Sicherung dieser Seite.");
  if (datei.fassung > FORMAT_FASSUNG) throw new Error("Diese Sicherung stammt aus einer neueren Fassung.");
  if (!datei.inhalt || datei.pruefsumme !== (await pruefsumme(datei.inhalt))) {
    throw new Error("Diese Sicherung ist beschädigt.");
  }
  return {
    erstellt: datei.erstellt,
    stand: { ...datei.inhalt, wuensche: datei.inhalt.wuensche.map(aufdecken) },
  };
}
