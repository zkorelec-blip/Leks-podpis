// LEKS podpis – vpis podpisa v PDF zapisnika.
// Brez knjižnic, brez omrežja. Izvirni PDF ostane nespremenjen; podpis se doda kot
// "inkrementalna posodobitev" (nov zapis na koncu datoteke), ki na zadnjo stran
// doda sliko podpisa kot del vsebine strani (ne kot opombo, ki bi jo lahko kdo skril).
"use strict";

// Privzeto polje "Za naročnika" v obliki B (pt, izhodišče spodaj levo).
const LEKS_PODPIS_PRIVZETO = { x: 331.7, y: 85.0, w: 212.6, h: 45.4 };

function vNiz(u8) {                       // bajti -> niz (1 znak = 1 bajt)
  let s = "";
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return s;
}
function vBajte(s) {
  const u8 = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i) & 0xff;
  return u8;
}

function dekodirajNiz(raw) {              // PDF niz (literal ali hex) -> JS niz
  let b;
  if (raw[0] === "<") {
    const h = raw.slice(1, -1).replace(/\s+/g, "");
    b = [];
    for (let i = 0; i < h.length; i += 2) b.push(parseInt(h.substr(i, 2).padEnd(2, "0"), 16));
  } else {
    b = [];
    const s = raw.slice(1, -1);
    for (let i = 0; i < s.length; i++) {
      let c = s[i];
      if (c !== "\\") { b.push(s.charCodeAt(i) & 0xff); continue; }
      c = s[++i];
      const esc = { n: 10, r: 13, t: 9, b: 8, f: 12, "(": 40, ")": 41, "\\": 92 };
      if (c in esc) b.push(esc[c]);
      else if (/[0-7]/.test(c)) {
        let o = c;
        while (o.length < 3 && /[0-7]/.test(s[i + 1])) o += s[++i];
        b.push(parseInt(o, 8) & 0xff);
      }
    }
  }
  if (b[0] === 0xfe && b[1] === 0xff) {
    let out = "";
    for (let i = 2; i + 1 < b.length; i += 2) out += String.fromCharCode((b[i] << 8) | b[i + 1]);
    return out;
  }
  return String.fromCharCode.apply(null, b);
}

function zadnjiStartxref(s) {
  const i = s.lastIndexOf("startxref");
  if (i < 0) throw new Error("To ni veljaven PDF (ni startxref).");
  return parseInt(s.slice(i + 9).trim(), 10);
}

function trailerSlovar(s) {
  const t = s.lastIndexOf("trailer");
  if (t >= 0) return s.slice(t, s.indexOf("startxref", t));
  // samo xref tok: slovar objekta na startxref
  const p = zadnjiStartxref(s);
  return s.slice(p, s.indexOf("stream", p));
}

function objekti(s) {                     // vsi nestisnjeni objekti: št. -> {gen, telo}
  const re = /(\d+)\s+(\d+)\s+obj\b/g, out = {};
  let m;
  while ((m = re.exec(s))) {
    const konec = s.indexOf("endobj", re.lastIndex);
    if (konec < 0) break;
    out[m[1]] = { gen: m[2], telo: s.slice(re.lastIndex, konec) };
    re.lastIndex = konec;
  }
  return out;
}

function preberiPdf(u8) {
  const s = vNiz(u8);
  if (!s.startsWith("%PDF-")) throw new Error("Datoteka ni PDF.");
  const tr = trailerSlovar(s);
  const ref = (k) => { const m = tr.match(new RegExp("/" + k + "\\s+(\\d+)\\s+(\\d+)\\s+R")); return m ? m[1] + " " + m[2] + " R" : null; };
  const size = parseInt((tr.match(/\/Size\s+(\d+)/) || [])[1], 10);
  const id = (tr.match(/\/ID\s*\[\s*(<[0-9A-Fa-f]*>)\s*(<[0-9A-Fa-f]*>)\s*\]/) || [])[0] || "";
  const obj = objekti(s);
  const strani = Object.keys(obj).filter((n) => !/\bstream\b/.test(obj[n].telo) && /\/Type\s*\/Page(?![A-Za-z])/.test(obj[n].telo));

  let kljucne = "";
  const info = ref("Info");
  if (info && obj[info.split(" ")[0]]) {
    const m = obj[info.split(" ")[0]].telo.match(/\/Keywords\s*(\((?:\\.|[^\\)])*\)|<[0-9A-Fa-f\s]*>)/);
    if (m) kljucne = dekodirajNiz(m[1]);
  }
  let podpis = null, ime = "", nalog = "";
  const mp = kljucne.match(/podpis=([\d.]+),([\d.]+),([\d.]+),([\d.]+)/);
  if (mp) podpis = { x: +mp[1], y: +mp[2], w: +mp[3], h: +mp[4] };
  const mi = kljucne.match(/ime=([^;]*)/); if (mi) ime = mi[1].trim();
  const mn = kljucne.match(/nalog=([^;]*)/); if (mn) nalog = mn[1].trim();

  return { s, size, root: ref("Root"), info, id, obj, strani, leks: kljucne.includes("LEKS-ZAPISNIK"),
           podpis, ime, nalog, startxref: zadnjiStartxref(s) };
}

// jpeg: Uint8Array slike podpisa (enako razmerje kot polje); vrne nov PDF (Uint8Array)
function podpisiPdf(u8, jpeg, imgW, imgH, polje) {
  const d = preberiPdf(u8);
  if (!d.root || !d.size) throw new Error("PDF ima neznano zgradbo (manjka Root/Size).");
  if (d.strani.length !== 1)
    throw new Error(d.strani.length === 0 ? "V PDF-ju ne najdem strani." : "Zapisnik mora imeti eno stran (ima " + d.strani.length + ").");
  const p0 = polje || d.podpis || LEKS_PODPIS_PRIVZETO;
  // malenkost znotraj polja, da belo ozadje slike ne prekrije črte pod podpisom
  const r = { x: p0.x + 1, y: p0.y + 2, w: p0.w - 2, h: p0.h - 3 };
  const st = d.strani[0], stran = d.obj[st];

  const qA = d.size, qB = d.size + 1;
  let telo = stran.telo, nova;
  const m1 = telo.match(/\/Contents\s*(\d+\s+\d+\s+R)/);
  const m2 = telo.match(/\/Contents\s*\[([^\]]*)\]/);
  if (m1) nova = telo.replace(m1[0], "/Contents [" + qA + " 0 R " + m1[1] + " " + qB + " 0 R]");
  else if (m2) nova = telo.replace(m2[0], "/Contents [" + qA + " 0 R " + m2[1].trim() + " " + qB + " 0 R]");
  else throw new Error("Strani ne znam dopolniti (ni /Contents).");

  let hex = "";
  for (let i = 0; i < jpeg.length; i++) hex += (jpeg[i] < 16 ? "0" : "") + jpeg[i].toString(16);
  hex = hex.replace(/(.{128})/g, "$1\n");
  const f = (v) => (Math.round(v * 100) / 100).toString();
  const vsebina = "Q\nq\n" + f(r.w) + " 0 0 " + f(r.h) + " " + f(r.x) + " " + f(r.y) + " cm\n" +
    "BI\n/W " + imgW + " /H " + imgH + " /CS /RGB /BPC 8 /F [/AHx /DCT]\nID\n" + hex + ">\nEI\nQ\n";

  const zac = u8.length;
  let dod = "\n";
  const odmiki = {};
  const pisi = (n, txt) => { odmiki[n] = zac + dod.length; dod += txt; };
  pisi(st, st + " " + stran.gen + " obj" + nova + "endobj\n");
  pisi(qA, qA + " 0 obj\n<< /Length 2 >>\nstream\nq\n\nendstream\nendobj\n");
  pisi(qB, qB + " 0 obj\n<< /Length " + vsebina.length + " >>\nstream\n" + vsebina + "\nendstream\nendobj\n");

  const vnos = (o, g) => String(o).padStart(10, "0") + " " + String(g).padStart(5, "0") + " n \n";
  const xref = zac + dod.length;
  dod += "xref\n" + st + " 1\n" + vnos(odmiki[st], stran.gen) + qA + " 2\n" + vnos(odmiki[qA], 0) + vnos(odmiki[qB], 0);
  dod += "trailer\n<< /Size " + (d.size + 2) + " /Root " + d.root + (d.info ? " /Info " + d.info : "") +
         (d.id ? " " + d.id : "") + " /Prev " + d.startxref + " >>\nstartxref\n" + xref + "\n%%EOF\n";

  const out = new Uint8Array(u8.length + dod.length);
  out.set(u8, 0);
  out.set(vBajte(dod), u8.length);
  return out;
}

// ---------- slika podpisa (platno -> JPEG v velikosti polja) ----------
function obrezi(c) {                      // meje narisanega
  const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
  let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++)
    if (d[(y * c.width + x) * 4 + 3] > 10) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
function slikaPodpisa(platno, polje, ime, cas) {
  const PX = 12 / (72 / 25.4);            // 12 px na mm
  const W = Math.round(polje.w * PX), H = Math.round(polje.h * PX);
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, W, H);
  const pas = Math.round(H * 0.24);       // spodnji pas za ime in čas
  const m = obrezi(platno);
  if (m) {
    const s = Math.min((W * 0.9) / m.w, (H - pas - 6) / m.h);
    const w = m.w * s, h = m.h * s;
    g.drawImage(platno, m.x, m.y, m.w, m.h, W - w - 4, (H - pas - h) / 2, w, h);
  }
  g.fillStyle = "#1F2328"; g.textAlign = "right"; g.textBaseline = "bottom";
  g.font = "600 " + Math.round(pas * 0.62) + "px Arial, Helvetica, sans-serif";
  g.fillText(ime + ", podpisano " + cas, W - 4, H - 2);
  return c;
}
function casPodpisa(d) {
  d = d || new Date();
  const z = (n) => String(n).padStart(2, "0");
  return z(d.getDate()) + "." + z(d.getMonth() + 1) + "." + d.getFullYear() + " ob " + z(d.getHours()) + ":" + z(d.getMinutes());
}
function vJpeg(c) {
  const b64 = c.toDataURL("image/jpeg", 0.92).split(",")[1], bin = atob(b64), u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return u8;
}

if (typeof module !== "undefined") module.exports = { preberiPdf, podpisiPdf, LEKS_PODPIS_PRIVZETO };
