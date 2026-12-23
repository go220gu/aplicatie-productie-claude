import { NextResponse } from 'next/server';

export async function GET() {
  try {
    console.log("Valutar: Initiere cerere catre BNR...");

    const response = await fetch('https://www.bnr.ro/nbrfxrates.xml', {
      method: 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.5',
        'Cache-Control': 'no-cache',
        'Pragma': 'no-cache'
      },
      next: { revalidate: 0 }
    });

    if (!response.ok) {
      throw new Error(`BNR a raspuns cu status ${response.status}`);
    }

    const xmlText = await response.text();
    
    // DEBUG: Vedem ce primim de fapt (primele 200 caractere)
    console.log("Valutar: Raspuns BNR (preview):", xmlText.substring(0, 200));

    // REGEX FLEXIBIL: Cautam doar atributul currency="EUR" si luam valoarea imediat urmatoare
    // Merge si cu <Rate currency="EUR">4.97</Rate> si cu variatii de spatii
    const match = xmlText.match(/currency="EUR">([0-9.]+)</i);

    if (match && match[1]) {
      const rate = parseFloat(match[1]);
      console.log(`Valutar: Succes! Curs extras: ${rate}`);
      return NextResponse.json({ rate: rate });
    } else {
      console.error("Valutar: Nu am gasit pattern-ul in raspuns.");
      return NextResponse.json({ 
        error: 'Format XML nerecunoscut sau blocat', 
        preview: xmlText.substring(0, 100) // Trimitem inapoi ce am primit ca sa vedem eroarea in frontend
      }, { status: 500 });
    }

  } catch (error) {
    console.error("Valutar: Eroare Server:", (error instanceof Error ? error.message : "Eroare server"));
    return NextResponse.json({ error: (error instanceof Error ? error.message : "Eroare server") }, { status: 500 });
  }
}
