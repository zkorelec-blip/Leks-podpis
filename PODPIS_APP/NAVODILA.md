# LEKS podpis – navodila

Aplikacija za podpis zapisnika stranke na iPhonu. Deluje brez interneta; podatki
(PDF, podpis, ime) nikoli ne zapustijo telefona.

## Datoteke
| Datoteka | Namen |
|---|---|
| `index.html` | zaslon aplikacije |
| `podpis-pdf.js` | vpis podpisa v PDF (lastna koda, brez knjižnic) |
| `sw.js` | shrani aplikacijo v telefon, da deluje brez interneta |
| `manifest.json`, `ikona-*.png` | ime in ikona na začetnem zaslonu |

## Namestitev na iPhone (enkrat)
1. Mapo `PODPIS_APP` objavi na naslovu HTTPS (npr. GitHub Pages ali Netlify).
   Na strežniku je samo koda – noben zapisnik ali podpis tja nikoli ne pride.
2. Naslov odpri v **Safariju** → Deli → **Dodaj na začetni zaslon**.
3. Aplikacijo enkrat odpri z interneta. Od takrat deluje tudi brez povezave.

## Uporaba na terenu
1. V Claudu narekuj zapisnik → PDF shrani v **Datoteke**.
2. Odpri **LEKS podpis** → *Izberi zapisnik (PDF)*.
3. Stranka vpiše tiskano ime in se podpiše s prstom → *Podpiši zapisnik*.
4. *Pošlji / shrani PDF* → Mail ali Datoteke. Ime datoteke dobi `_podpisan`.

## Varnostni preizkus (priporočeno enkrat)
- Vklopi **letalski način** in podpiši testni zapisnik. Če deluje, aplikacija ne potrebuje interneta.
- V `index.html` je pravilo `connect-src 'none'; form-action 'none'`: brskalnik aplikaciji
  prepove vsako pošiljanje podatkov, tudi če bi koda to poskusila.
- Aplikacija ne uporablja piškotkov, lokalne shrambe ali analitike. Po zaprtju ne ostane nič.

## Omejitve
- Enostavni elektronski podpis (slika podpisa + ime + čas), ni kvalificirani digitalni podpis.
- Zapisnik mora imeti eno stran (skill to zagotovi).
- Podpis se vstavi na mesto »Za naročnika« oblike B. Če se oblika zapisnika spremeni,
  je treba posodobiti položaj v `izpolni_zapisnik.py` in `podpis-pdf.js`.
