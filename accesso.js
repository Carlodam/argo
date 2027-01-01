"use strict";
/* Scarica la pagina cifrata e la apre con la password. Nulla viene inviato: la password resta sul telefono. */
(() => {
  const $ = id => document.getElementById(id);
  const byte = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const ETICHETTA = new TextEncoder().encode("agente-telefono-1");

  /* chiave ricordata sul telefono, in una forma che nemmeno questa pagina può rileggere o copiare */
  function archivio(modo, azione) {
    return new Promise((bene, male) => {
      const r = indexedDB.open("agente", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("chiavi");
      r.onerror = () => male(r.error);
      r.onsuccess = () => {
        const t = r.result.transaction("chiavi", modo), q = azione(t.objectStore("chiavi"));
        t.oncomplete = () => { r.result.close(); bene(q.result); };
        t.onerror = () => { r.result.close(); male(t.error); };
      };
    });
  }
  const ricordata = () => archivio("readonly", a => a.get("chiave")).catch(() => null);
  const ricorda = v => archivio("readwrite", a => a.put(v, "chiave")).catch(() => null);

  async function ricava(password, d) {
    const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(password.normalize("NFKC").trim()), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey({name: "PBKDF2", hash: "SHA-256", salt: byte(d.sale), iterations: d.giri}, base, {name: "AES-GCM", length: 256}, false, ["decrypt"]);
  }
  async function apri(chiave, d) {
    const chiaro = await crypto.subtle.decrypt({name: "AES-GCM", iv: byte(d.nonce), additionalData: ETICHETTA}, chiave, byte(d.dati));
    return new Response(new Blob([chiaro]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
  }
  function mostra(html) {
    document.open();
    document.write(html);
    document.close();
  }

  async function avvia() {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
    if (!window.crypto?.subtle || !window.DecompressionStream) {
      $("stato").textContent = "Questo browser è troppo vecchio per aprire la pagina in modo sicuro. Aggiorna il telefono e riprova.";
      return;
    }
    let d;
    try {
      const r = await fetch("dati.json", {cache: "no-store"});
      if (!r.ok) throw new Error(r.status);
      d = await r.json();
    } catch {
      $("stato").textContent = "Non riesco a scaricare i dati. Controlla la connessione e riapri la pagina.";
      return;
    }
    const salvata = await ricordata();
    if (salvata && salvata.sale === d.sale) {
      try { return mostra(await apri(salvata.chiave, d)); } catch { /* chiave non più valida: si chiede la password */ }
    }
    $("stato").textContent = salvata ? "La password è cambiata: scrivi quella nuova." : "Scrivi la password che hai scelto sul PC.";
    $("accesso").hidden = false;
    $("vedi").addEventListener("change", e => { $("password").type = e.target.checked ? "text" : "password"; });
    $("accesso").addEventListener("submit", async e => {
      e.preventDefault();
      const tasto = $("apri");
      tasto.disabled = true;
      tasto.textContent = "Controllo la password…";
      $("errore").hidden = true;
      try {
        const chiave = await ricava($("password").value, d), html = await apri(chiave, d);
        if ($("ricorda").checked) await ricorda({sale: d.sale, chiave});
        mostra(html);
      } catch {
        $("errore").textContent = "Password sbagliata. Controlla maiuscole e trattini.";
        $("errore").hidden = false;
        tasto.disabled = false;
        tasto.textContent = "Apri";
        $("password").focus();
        $("password").select();
      }
    });
  }
  avvia();
})();
