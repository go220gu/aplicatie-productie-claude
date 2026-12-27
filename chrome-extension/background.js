// --- 1. LISTENER PENTRU CLICK PE ICONITA (Injecteaza scriptul in iBee) ---
chrome.action.onClicked.addListener((tab) => {
  chrome.scripting.executeScript({
    target: { tabId: tab.id },
    function: scrapeIBeeFinal
  });
});

// --- 2. LISTENER PENTRU MESAJE (Creierul care gestioneaza Tab-urile) ---
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "OPEN_VERTEX_TAB") {
      const targetUrl = request.url;
      const appDomainPattern = "https://productie.exemplu.ro/*";

      chrome.tabs.query({ url: appDomainPattern }, (tabs) => {
          if (tabs.length > 0) {
              const existingTab = tabs[0];
              chrome.tabs.update(existingTab.id, { url: targetUrl, active: true });
              chrome.windows.update(existingTab.windowId, { focused: true });
          } else {
              chrome.tabs.create({ url: targetUrl });
          }
      });
  }
});

// --- 3. FUNCTIA DE EXTRAGERE DATE (Ruleaza in pagina iBee) ---
function scrapeIBeeFinal() {
  const PRODUCTION_APP_URL = "https://productie.exemplu.ro/comenzi/noua";

  try {
    // --- A. EXTRAGERE DATE ---

    // 1. IBEE ID
    let ibeeId = "";
    const possibleHeaders = document.querySelectorAll("h1, h2, div, span");
    for (let el of possibleHeaders) {
        if (el.innerText && el.innerText.includes("Comandă •") && el.innerText.includes("FFP")) {
            const match = el.innerText.match(/FFP0*(\d+)/);
            if (match) { ibeeId = match[1]; break; }
        }
    }

    // 2. DATA LIVRARE
    let dataLivrareRaw = "";
    let dataComandaRaw = "";
    const labels = document.querySelectorAll("label, span");
    for (let lbl of labels) {
        const t = (lbl.innerText || "").trim();
        if (t.includes("Data livrare")) {
            const container = lbl.parentElement;
            const input = container.querySelector("input");
            if (input) { dataLivrareRaw = input.value; break; }
        }
    }
    for (let lbl of labels) {
        const t = (lbl.innerText || "").trim();
        const lower = t.toLowerCase();
        if (lower.startsWith("data") && !t.includes("livrare") && !t.includes("curs") && !t.includes("schimb")) {
            const container = lbl.parentElement;
            const input = container.querySelector("input");
            if (input) { dataComandaRaw = input.value; break; }
        }
    }

    // 3. NOTE
    let noteText = "";
    const noteArea = document.getElementById("Order.TextDetail");
    if (noteArea) { noteText = noteArea.value || noteArea.innerText; }

    // 4. VALOARE TOTALA (din header "Σ: 3.025,00 EUR" sau text "Valoare totală 3.025,00 EUR")
    let valoareTotala = "";
    const allText = document.body.innerText || "";
    const matchSigma = allText.match(/Σ:\s*([\d.,]+\s*(?:EUR|RON|USD))/i);
    if (matchSigma) {
        valoareTotala = matchSigma[1].trim();
    } else {
        const matchValoare = allText.match(/Valoare totală\s*([\d.,]+\s*(?:EUR|RON|USD))/i);
        if (matchValoare) valoareTotala = matchValoare[1].trim();
    }
    if (!valoareTotala) {
        const spans = document.querySelectorAll("span, div, td");
        for (let el of spans) {
            const t = (el.innerText || "").trim();
            if (t.match(/^[\d.,]+\s*(?:EUR|RON|USD)$/i) && t.length < 25) {
                const parent = el.closest("table") || el.parentElement;
                if (parent && (parent.innerText || "").includes("Valoare")) { valoareTotala = t; break; }
            }
        }
    }

    // 5. PRODUSE & CLIENT
    const items = [];
    const tableBody = document.getElementById('DocumentItems');
    let clientName = "Client Necunoscut";

    // Partener: mai multe incercari (iBee poate folosi id/name/structura diferita)
    function getPartnerValue() {
        const sel = [
            'input[id*="PartnerName"]',
            'input[id*="Partner"]:not([id*="PartnerId"])',
            'input[id*="Partner"]',
            'input[id*="Partener"]',
            'input[name*="Partner"]',
            'input[name*="Partener"]',
            '.partner-box input',
            'input[placeholder*="Partener"]',
            'input[placeholder*="Partner"]'
        ];
        for (const s of sel) {
            const el = document.querySelector(s);
            if (el && (el.value || "").trim()) return (el.value || "").trim();
        }
        // Cauta label "Partener" / "Partner" si input-ul asociat (acelasi container sau for/id)
        const labels = document.querySelectorAll("label, span, div");
        for (const lbl of labels) {
            const t = (lbl.innerText || lbl.textContent || "").trim();
            if (!t) continue;
            const lower = t.toLowerCase();
            if ((lower === "partener" || lower === "partner") || (lower.startsWith("partener") || lower.startsWith("partner")) && t.length < 30) {
                const container = lbl.closest("div") || lbl.closest("td") || lbl.parentElement;
                if (container) {
                    const input = container.querySelector("input");
                    if (input && (input.value || "").trim()) return (input.value || "").trim();
                    const next = lbl.nextElementSibling || container.nextElementSibling;
                    if (next) {
                        const inp = next.querySelector("input") || (next.tagName === "INPUT" ? next : null);
                        if (inp && (inp.value || "").trim()) return (inp.value || "").trim();
                    }
                }
            }
        }
        // Ultima incercare: orice input care are in acelasi rand/celula textul "Partener"
        const allInputs = document.querySelectorAll("input[type='text'], input:not([type])");
        for (const inp of allInputs) {
            const val = (inp.value || "").trim();
            if (!val || val.length < 2) continue;
            const parent = inp.closest("div") || inp.closest("td") || inp.closest("tr");
            if (parent && (parent.innerText || "").toLowerCase().includes("partener")) return val;
        }
        return "";
    }
    const partnerRaw = getPartnerValue();
    if (partnerRaw) clientName = partnerRaw.split(/\n|,/)[0].trim();

    if (tableBody) {
        const rows = tableBody.querySelectorAll('tr');
        let currentItem = null;

        rows.forEach(row => {
            if (row.classList.contains('main')) {
                if (currentItem) items.push(currentItem);
                const cells = row.querySelectorAll('td');
                const denumireInput = cells[1]?.querySelector('input');
                const denumire = denumireInput ? denumireInput.value : cells[1]?.innerText;
                const umSelect = cells[2]?.querySelector('select');
                const um = umSelect ? umSelect.value : "buc";
                const cantInput = cells[3]?.querySelector('input');
                const cant = cantInput ? cantInput.value : "1";

                currentItem = { denumire: denumire || "Produs", um: um, cantitate: cant, descriere: "" };
            }
            else if (row.classList.contains('details') && currentItem) {
                const detailInput = row.querySelector('input, textarea');
                if (detailInput && detailInput.value.trim()) { currentItem.descriere = detailInput.value.trim(); }
            }
        });
        if (currentItem) items.push(currentItem);
    }

    // --- B. ALERTA DETALIATA ---
    const debugMsg = `
    ✅ PREGATIT DE IMPORT:
    ---------------------------
    🔹 IBEE ID: ${ibeeId || "⚠️ Nereușit (Verifică titlul)"}
    🔹 Client: ${clientName}
    🔹 Data (comandă): ${dataComandaRaw || "Nespecificată"}
    🔹 Data Livrare: ${dataLivrareRaw || "Nespecificată"}
    🔹 Valoare totală: ${valoareTotala || "—"}
    🔹 Note: ${noteText ? "DA (Incluse)" : "NU"}
    🔹 Produse: ${items.length} linii
    🔹 Link: ${window.location.href}

    Apasa OK pentru a transfera in Vertex.
    `;

    if (confirm(debugMsg)) {
        const payload = {
            ibeeId: ibeeId,
            client: clientName,
            data: dataComandaRaw || undefined,
            dataLivrare: dataLivrareRaw,
            valoareTotala: valoareTotala || undefined,
            note: noteText,
            linii: items,
            url: window.location.href
        };
        const jsonStr = encodeURIComponent(JSON.stringify(payload));
        const finalUrl = `${PRODUCTION_APP_URL}?importIBee=${jsonStr}`;

        chrome.runtime.sendMessage({
            action: "OPEN_VERTEX_TAB",
            url: finalUrl
        });
    }

  } catch (err) {
    alert("Eroare Script Vertex: " + err.message);
  }
}
