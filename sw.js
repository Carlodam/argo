"use strict";
/* Tiene una copia sul telefono: senza connessione si apre l'ultima versione scaricata (sempre cifrata). */
const CASSA = "agente-3fbad60e671b";
const FILE = ["./", "accesso.js", "manifest.webmanifest", "icona-192.png"];

self.addEventListener("install", e => e.waitUntil(caches.open(CASSA).then(c => c.addAll(FILE.map(f => new Request(f, {cache: "reload"})))).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil((async () => {
  const vecchie = (await caches.keys()).filter(n => n.startsWith("agente-") && n !== CASSA), nuova = await caches.open(CASSA);
  for (const n of vecchie) {  /* i dati passano alla versione nuova, così restano disponibili senza rete */
    const dati = await (await caches.open(n)).match("dati.json");
    if (dati && !(await nuova.match("dati.json"))) await nuova.put("dati.json", dati);
    await caches.delete(n);
  }
  await self.clients.claim();
})()));

async function dallaRete(richiesta, nome) {
  const cassa = await caches.open(CASSA);
  const rete = fetch(richiesta, {cache: "no-store"}).then(async r => { if (r.ok) await cassa.put(nome, r.clone()); return r; });
  const copia = await cassa.match(nome);
  if (!copia) return rete;
  const attesa = new Promise(fine => setTimeout(() => fine(null), 5000));
  const r = await Promise.race([rete.catch(() => null), attesa]);
  return r && r.ok ? r : copia;
}
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  if (u.pathname.endsWith("/dati.json")) e.respondWith(dallaRete(e.request, "dati.json"));
  else if (e.request.mode === "navigate") e.respondWith(dallaRete(new Request("./"), "./"));
  else e.respondWith(caches.match(e.request, {ignoreSearch: true}).then(r => r || fetch(e.request)));
});
