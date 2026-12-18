/**
 * Script de diagnostic pentru câmpul Partener pe pagina iBee.
 * 
 * Cum folosești:
 * 1. Deschide o comandă iBee (ex: https://flashposm.ibee.ro/Order/42502)
 * 2. Deschide DevTools: F12 sau click dreapta → Inspect → tab Console
 * 3. Copiază și lipește tot acest fișier în consolă, apoi apasă Enter
 * 4. Verifică rezultatele: vei vedea ce selectoare găsesc ce, și cum arată HTML-ul pentru Partener
 */

(function() {
  console.clear();
  console.log("=== Diagnostic Partener iBee ===\n");

  // 1. Toate input-urile care conțin ceva
  const inputs = document.querySelectorAll("input");
  const withValue = [];
  inputs.forEach(function(inp) {
    const v = (inp.value || "").trim();
    if (v.length > 0) {
      withValue.push({
        id: inp.id || "(fără id)",
        name: inp.name || "(fără name)",
        placeholder: inp.placeholder || "(fără placeholder)",
        className: inp.className || "(fără class)",
        valuePreview: v.length > 60 ? v.substring(0, 60) + "..." : v
      });
    }
  });
  console.log("1. INPUT-uri cu valoare (primele 15):", withValue.slice(0, 15));

  // 2. Elemente care conțin textul "Partener" sau "Partner"
  const all = document.querySelectorAll("label, span, div, td, th");
  const withPartner = [];
  all.forEach(function(el) {
    const t = (el.innerText || el.textContent || "").trim();
    if (t && (t.toLowerCase().includes("partener") || t.toLowerCase().includes("partner"))) {
      withPartner.push({
        tag: el.tagName,
        text: t.length > 50 ? t.substring(0, 50) + "..." : t,
        id: el.id || null,
        html: el.outerHTML ? el.outerHTML.substring(0, 200) + "..." : ""
      });
    }
  });
  console.log("2. Elemente care conțin 'Partener'/'Partner':", withPartner.slice(0, 5));

  // 3. Selectoare pe care le folosim în extensie
  const selectors = [
    'input[id*="PartnerName"]',
    'input[id*="Partner"]',
    'input[id*="Partener"]',
    'input[name*="Partner"]',
    'input[name*="Partener"]',
    '.partner-box input'
  ];
  console.log("3. Test selectoare extensie:");
  selectors.forEach(function(s) {
    const el = document.querySelector(s);
    const val = el ? (el.value || "").trim() : "";
    console.log("  ", s, "→", el ? "GĂSIT" : "nu", val ? "valoare: " + val.substring(0, 40) + (val.length > 40 ? "..." : "") : "");
  });

  // 4. Dacă găsești un input care arată a partener, spune-ne id/name
  const possiblePartner = Array.from(inputs).find(function(inp) {
    const v = (inp.value || "").trim();
    if (v.length < 3) return false;
    const parent = inp.closest("div") || inp.closest("td") || inp.parentElement;
    const parentText = (parent && parent.innerText) ? parent.innerText : "";
    return parentText.toLowerCase().includes("partener") || parentText.toLowerCase().includes("partner");
  });
  if (possiblePartner) {
    console.log("4. Posibil câmp Partener găsit:", {
      id: possiblePartner.id,
      name: possiblePartner.name,
      value: (possiblePartner.value || "").substring(0, 80)
    });
  } else {
    console.log("4. Niciun input în zona cu text 'Partener' nu a fost găsit automat.");
  }

  console.log("\n=== Sfârșit diagnostic. Trimite acest output dacă partenerul tot nu se citește. ===");
})();
