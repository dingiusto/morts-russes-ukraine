/* Morts russes en Ukraine : version web de la vidéo v3, pilotée par le défilement.
   Un point = un mort (441 621 points, WebGL) ; carte et textes vectoriels (Canvas 2D).
   Les coordonnées sont celles de la vidéo (desktop 1920 x 1080, mobile 1080 x 1350), mises à l'échelle de l'écran.
   Défilement : page seule ou iframe de la hauteur de l'écran -> défilement de la page ;
   iframe très haut -> position suivie par IntersectionObserver ; ou message {type: "morts-russes", progression: 0..1}. */
"use strict";
(async function () {
const DUREE = 87.1, T0 = 0.9;
// treemap inséré après le compteur : de 12 à 18 s (temps du défilement), l'histoire reste figée à 12 s ; ensuite tout est décalé de 6 s
const TM0 = 12, TMD = 6;
// arrêts [instant de l'histoire, durée] : treemap, 4,5 s avant Rylsk (carte complète), 4,5 s sur Rylsk affiché, 3 s sur l'image finale
const ARRETS = [[TM0, TMD], [23.9, 4.5], [25.7, 4.5], [69.1, 3]];
const histoire = tr => { let t = tr; for (const [h, d] of ARRETS) { if (t < h) return t; if (t < h + d) return h; t -= d; } return t; };
const PARAM = new URLSearchParams(location.search);
const LONGUEUR = +PARAM.get("longueur") || 35;          // hauteur de défilement, en hauteurs d'écran
const RAD = Math.PI / 180;

// ---------- couleurs ----------
const NOIR = [20, 21, 23], MER = [2, 36, 63], TERRE = [43, 45, 49], PAYS_SUJET = [61, 64, 70], LIGNE_REG = [88, 91, 97];
const CLAIR = [237, 237, 237], ENCRE = [38, 38, 40], ROUGE = [148, 32, 23], GRIS_PT = [150, 153, 159], GRIS_PT_CARTE = [190, 193, 199];
const D20 = [178, 181, 187], D30 = [136, 139, 145], D40 = [214, 112, 94], D50 = ROUGE, INCONNU = [205, 205, 205];   // mis en valeur : 40 ans et plus
const ZONE_C = [91, 25, 11], ZONE_BORD = [122, 44, 28], TXT = [218, 218, 218], TXT2 = [188, 188, 188], HALO = [38, 40, 44], BLANC = [255, 255, 255];
const GRIS_FOND = [110, 113, 119];
const rgba = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const melange = (a, b, u) => a.map((v, i) => Math.round(v + (b[i] - v) * u));

// ---------- outils ----------
const seg = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));
const doux = u => u * u * (3 - 2 * u);
const nb = n => Math.round(n).toLocaleString("fr-FR").replace(/[  ]/g, " ");
const espace = s => s.split("").join(" ");
function alea(graine) {                     // mulberry32
  let a = graine >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function melanger(arr, r) { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const x = arr[i]; arr[i] = arr[j]; arr[j] = x; } return arr; }

// ---------- chargement ----------
const [D, G] = await Promise.all([fetch("donnees.json").then(r => r.json()), fetch("carte.json").then(r => r.json())]);
await Promise.all(["300 20px SSP", "400 20px SSP", "italic 400 20px SSP", "600 20px SSP", "italic 600 20px SSP"].map(f => document.fonts.load(f, "AЖ")));
const TOTAL = D.total, ANNEES = [2022, 2023, 2024, 2025, 2026];
const AGES = D.ages.map(r => ({ a: r[0], an: r.slice(1), n: r.slice(1).reduce((s, v) => s + v, 0) }));
const AGE_CONNU = AGES.reduce((s, r) => s + r.n, 0);
const PIC = AGES.reduce((m, r) => (r.n > m.n ? r : m), AGES[0]);
const LIEUX = D.lieux.map(r => ({ ru: r[0], fr: r[1], region: r[2], lon: r[3], lat: r[4], morts: r[5] }));
const DATEES = new Map(D.datees.map(r => [r[0], { p: r.slice(1, 5), total: r[5] }]));
const NAIS = D.nais.map(r => ({ region: r[0], lon: r[1], lat: r[2], morts: r[3] }));
const ZONES_D = D.zones;
// morts étrangers par nationalité (triés du plus grand au plus petit)
const ETR = D.etrangers.map(r => ({ nom: r[0], n: r[1], a3: r[2], lon: r[3], lat: r[4], continent: r[5] }));
const ETR_CARTE = { KAZ: "r", UZB: "a", TJK: "b", KGZ: "r", TKM: "b", AZE: "r", ARM: "b", GEO: "a", BLR: "r", MDA: "l" };   // pays de la carte d'Asie centrale, côté de l'étiquette
const ETR_COTE_MOB = { TKM: "b", KAZ: "a", MDA: "b" };                                           // mobile : cadre plus étroit
const AFRIQUE = ETR.filter(e => e.continent === "Africa");
const ETR_BARRES = [...ETR.filter(e => e.continent !== "Africa").slice(0, 10),
  { nom: `Afrique (${AFRIQUE.length} pays)`, n: AFRIQUE.reduce((s, e) => s + e.n, 0), a3: "AFR", afrique: true }].sort((a, b) => b.n - a.n)
  .concat(["CHN", "DEU", "FRA"].map(a => ({ ...ETR.find(e => e.a3 === a), plus: true })));   // 10 premiers + Afrique, puis Chine, Allemagne, France
const ETR_MAX = ETR[0].n;
// treemap des morts recensés (même total que le compteur) : chiffre seul dans chaque case
const TREEMAP = [[464000, ROUGE], [41000, D40], [19000, [190, 193, 199]], [6000, [128, 131, 137]]];   // au combat, déclarés par la justice, morts en Ukraine nés en Russie, territoires occupés
// Bachkirie : morts par district, au chef-lieu (Novaya Gazeta) ; les deux premiers (plus fort ratio morts / hommes) sont nommés
const VILLAGES = D.bachkirie.map((r, i) => ({ nom: r[0], n: r[1], hommes: r[2], lon: r[3], lat: r[4], top: i < 2 }));
const VILLAGES_ETIQ = { desktop: [["r", 22], ["r", -26]], mobile: [["r", 2], ["a", 0]] };   // côté de l'étiquette, décalage vertical
// seuils des tranches d'âge dans l'ordre des points (triés par âge, âge inconnu à la fin)
const TRANCHES = [["Moins de 30 ans", 0, 30, D20], ["30-39 ans", 30, 40, D30], ["40-49 ans", 40, 50, D40], ["50 ans et plus", 50, 200, D50]];
const SEUILS = []; { let c = 0; for (const [, lo, hi] of TRANCHES) { for (const r of AGES) if (r.a >= lo && r.a < hi) c += r.n; SEUILS.push(c); } }
const GROUPES = [["Moins de 30 ans", 0, SEUILS[0], D20], ["30-39 ans", SEUILS[0], SEUILS[1], D30], ["40-49 ans", SEUILS[1], SEUILS[2], D40],
                 ["50 ans et plus", SEUILS[2], SEUILS[3], D50], ["Âge inconnu", SEUILS[3], TOTAL, INCONNU]];
const PARTS = {};
ANNEES.forEach((an, j) => {
  const tot = AGES.reduce((s, r) => s + r.an[j], 0);
  PARTS[an] = TRANCHES.map(([, lo, hi]) => AGES.filter(r => r.a >= lo && r.a < hi).reduce((s, r) => s + r.an[j], 0) / tot);
});

// ---------- projection azimutale équivalente de Lambert (même calcul que la vidéo) ----------
function vue(lon0, lat0, s, ox, oy) { return { lon0, lat0, s, ox, oy, sp0: Math.sin(lat0 * RAD), cp0: Math.cos(lat0 * RAD) }; }
const V = a => vue(...a);
function entre(a, b, t) { const e = (u, v) => u + (v - u) * t; return vue(e(a.lon0, b.lon0), e(a.lat0, b.lat0), Math.exp(e(Math.log(a.s), Math.log(b.s))), e(a.ox, b.ox), e(a.oy, b.oy)); }
let PX = 0, PY = 0, PV = 0;
function proj(v, lon, lat) {
  const l = (lon - v.lon0) * RAD, p = lat * RAD, sp = Math.sin(p), cp = Math.cos(p), cl = Math.cos(l);
  PV = v.sp0 * sp + v.cp0 * cp * cl; const k = Math.sqrt(2 / Math.max(1 + PV, 1e-6));
  PX = v.ox + v.s * k * cp * Math.sin(l); PY = v.oy - v.s * k * (v.cp0 * sp - v.sp0 * cp * cl);
}
const pt = (v, lon, lat) => (proj(v, lon, lat), [PX, PY]);

// ---------- scène ----------
const scene = document.getElementById("scene"), piste = document.getElementById("piste");
const cCarte = document.getElementById("carte"), cPoints = document.getElementById("points"), cTexte = document.getElementById("texte");
const xCarte = cCarte.getContext("2d"), xTexte = cTexte.getContext("2d");
const gl = cPoints.getContext("webgl2", { antialias: false, premultipliedAlpha: true, alpha: true });
if (!gl) { document.body.classList.add("sans-webgl"); document.getElementById("sans-webgl").hidden = false; return; }   // pas de WebGL2 : le résumé texte s'affiche à la place
let S = null;          // format courant : dimensions, vues, positions
let L = {};            // mise en page à l'écran

function disque(n, cx, cy, r, rnd, X, Y, k) {
  for (let i = 0; i < n; i++, k++) { const t = rnd() * 2 * Math.PI, u = r * Math.sqrt(rnd()); X[k] = cx + u * Math.cos(t); Y[k] = cy + u * Math.sin(t); }
  return k;
}

function construire(fmt) {
  const F = D.formats[fmt], W = F.W, H = F.H, E = fmt === "desktop" ? 1.35 : 2.8;
  const vu = V(F.vu), vr = V(F.vr), vb = V(F.vb), va = V(F.va);
  const N = TOTAL, rnd = alea(42);
  const st = {};
  const nouveau = () => ({ x: new Float32Array(N), y: new Float32Array(N) });
  // amas : chaque point reçoit un lieu de décès (tirage sans remise), en disque autour du lieu
  { const A = nouveau(), r = alea(5); const ordre = [];
    let k = 0;
    LIEUX.forEach((l, i) => { const [cx, cy] = pt(vu, l.lon, l.lat); k = disque(l.morts, cx, cy, F.kLieux * Math.sqrt(l.morts), r, A.x, A.y, k); });
    k = disque(D.lieuInconnu, F.posInconnu[0], F.posInconnu[1], F.kLieux * Math.sqrt(D.lieuInconnu), r, A.x, A.y, k);
    const p = melanger(Array.from({ length: N }, (_, i) => i), r); const ax = A.x.slice(), ay = A.y.slice();
    for (let i = 0; i < N; i++) { A.x[i] = ax[p[i]]; A.y[i] = ay[p[i]]; }
    st.A = A; }
  // rectangle
  const rect = fmt === "desktop" ? [160, 300, 1760, 900] : [90, 330, 990, 1250];
  { const R = nouveau(), r = alea(11), [x0, y0, x1, y1] = rect, w = x1 - x0, h = y1 - y0;
    const cols = Math.round(Math.sqrt(N * w / h)), rows = Math.ceil(N / cols);
    for (let i = 0; i < N; i++) { R.x[i] = x0 + Math.floor(i / rows) * (w / cols) + r() * 1.2; R.y[i] = y0 + (i % rows) * (h / rows) + r() * 1.2; }
    st.R = R; }   // sert de base aux positions des graphiques
  // graphique des âges (points empilés)
  const [gx0, gx1, base] = fmt === "desktop" ? [200, 1800, 900] : [110, 1040, 1180];
  const colw = (gx1 - gx0) / AGES.length, unit = 1 / colw;
  { const B = { x: st.R.x.slice(), y: st.R.y.slice() }, r = alea(9); let k = 0;
    AGES.forEach((a, j) => { for (let q = 0; q < a.n; q++, k++) { B.x[k] = gx0 + j * colw + (0.06 + 0.88 * r()) * colw; B.y[k] = base - r() * a.n * unit; } });
    st.B = B; st.g = { x0: gx0, x1: gx1, base, colw, unit }; }
  // colonnes 100 % empilées par année
  const P = fmt === "desktop" ? { x0: 560, cw: 120, gap: 60, top: 230, bas: 870 } : { x0: 120, cw: 130, gap: 50, top: 330, bas: 1130 };
  { const Sx = { x: st.R.x.slice(), y: st.R.y.slice() }, r = alea(17); P.blocs = {};
    ANNEES.forEach((an, j) => {
      let cumul = 0; const xl = P.x0 + j * (P.cw + P.gap);
      TRANCHES.forEach(([nom], q) => { const part = PARTS[an][q]; const ya = P.bas - cumul * (P.bas - P.top), yb = P.bas - (cumul + part) * (P.bas - P.top); P.blocs[an + nom] = [xl, yb, xl + P.cw, ya, part]; cumul += part; });
    });
    let k = 0;
    AGES.forEach(a => {
      const q = TRANCHES.findIndex(([, lo, hi]) => a.a >= lo && a.a < hi);
      ANNEES.forEach((an, j) => { const b = P.blocs[an + TRANCHES[q][0]]; for (let c = 0; c < a.an[j]; c++, k++) { Sx.x[k] = b[0] + r() * P.cw; Sx.y[k] = b[1] + r() * (b[3] - b[1]); } });
    });
    st.S = Sx; st.pile = P; }
  // éclatement
  { const Ex = nouveau(), r = alea(19), m = Math.max(W, H) * 0.35;
    for (let i = 0; i < N; i++) { const a = r() * 2 * Math.PI, d = (0.2 + 0.8 * r()) * m; Ex.x[i] = st.S.x[i] + Math.cos(a) * d; Ex.y[i] = st.S.y[i] + Math.sin(a) * d; }
    st.Ex = Ex; }
  // régions de naissance
  { const Nn = nouveau(), r = alea(13); let k = 0;
    NAIS.forEach(n => { const [cx, cy] = pt(vr, n.lon, n.lat); k = disque(n.morts, cx, cy, F.kNais * Math.sqrt(n.morts), r, Nn.x, Nn.y, k); });
    disque(D.naisInconnu, F.posIncNais[0], F.posIncNais[1], F.kNais * Math.sqrt(D.naisInconnu), r, Nn.x, Nn.y, k);
    const p = melanger(Array.from({ length: N }, (_, i) => i), r); const nx = Nn.x.slice(), ny = Nn.y.slice();
    for (let i = 0; i < N; i++) { Nn.x[i] = nx[p[i]]; Nn.y[i] = ny[p[i]]; }
    st.N = Nn; }
  // prénoms
  const noms = []; { const r = alea(7); let t = 5.4;
    const PR = ["Игорь", "Борис", "Александр", "Владимир", "Сергей", "Дмитрий", "Андрей", "Алексей", "Иван", "Николай", "Михаил", "Павел", "Олег", "Юрий", "Денис", "Максим", "Артём", "Евгений", "Роман", "Виктор", "Антон", "Илья", "Кирилл", "Василий", "Геннадий", "Станислав", "Константин", "Виталий", "Руслан", "Тимур", "Егор", "Фёдор", "Пётр", "Валерий", "Анатолий", "Григорий", "Семён", "Леонид", "Никита", "Данил"];
    while (t < 11.2) {
      t += -Math.log(1 - r()) / ((8 + 50 * Math.min(1, (t - 5.4) / 3.5)) * (fmt === "desktop" ? 1 : 0.5));
      const x = 60 + r() * (W - 120), y = 40 + r() * (H - 80);
      if (t > 7.6 && Math.abs(x - W / 2) < W * 0.36 && Math.abs(y - H / 2) < H * (fmt === "desktop" ? 0.2 : 0.17)) continue;
      noms.push({ t, nom: PR[Math.floor(r() * PR.length)], x, y, taille: (15 + 11 * r()) * E * (fmt === "desktop" ? 1 : 0.7), op: 0.55 + 0.35 * r() });
    } }
  // treemap : la plus grande case d'un côté, les trois autres empilées dans la bande restante
  { const [x0, y0, x1, y1] = fmt === "desktop" ? [200, 150, 1720, 930] : [60, 170, 1020, 1190], g = 8, tot = TREEMAP.reduce((s, c) => s + c[0], 0);
    const large = x1 - x0 >= y1 - y0, f0 = TREEMAP[0][0] / tot, cases = [], reste = tot - TREEMAP[0][0];
    if (large) { const xm = x0 + (x1 - x0) * f0; cases.push([x0, y0, xm - g / 2, y1]); let y = y0;
      TREEMAP.slice(1).forEach(([n]) => { const h = (y1 - y0) * n / reste; cases.push([xm + g / 2, y + (y > y0 ? g / 2 : 0), x1, Math.min(y1, y + h - g / 2)]); y += h; }); }
    else { const ym = y0 + (y1 - y0) * f0; cases.push([x0, y0, x1, ym - g / 2]); let x = x0;
      TREEMAP.slice(1).forEach(([n]) => { const w = (x1 - x0) * n / reste; cases.push([x + (x > x0 ? g / 2 : 0), ym + g / 2, Math.min(x1, x + w - g / 2), y1]); x += w; }); }
    const T = nouveau(), K = nouveau(), r = alea(23), ordre = melanger(Array.from({ length: N }, (_, i) => i), r);
    let k = 0;
    TREEMAP.forEach(([n], c) => { const m = c === 3 ? N - k : Math.round(N * n / tot), [a, b, cc, d] = cases[c];
      for (let q = 0; q < m; q++, k++) { const i = ordre[k]; T.x[i] = a + r() * (cc - a); T.y[i] = b + r() * (d - b); K.x[i] = c; } });
    st.T = T; st.K = K; st.tm = cases; }
  // morts étrangers : ronds sur la carte d'Asie centrale, puis barres
  const kEtr = fmt === "desktop" ? 1.9 : 1.6;
  const B = fmt === "desktop" ? { xNom: 640, x0: 660, wMax: 860, top: 230, pas: 50, h: 30, ecart: 36, titre: [660, 130] }
                              : { xNom: 430, x0: 450, wMax: 500, top: 420, pas: 60, h: 36, ecart: 44, titre: [60, 110] };
  const barres = ETR_BARRES.map((e, i) => {
    const plus = !!e.plus, j = plus ? i - ETR_BARRES.findIndex(b => b.plus) : i, yc = B.top + i * B.pas + (plus ? B.ecart : 0), w = B.wMax * e.n / ETR_MAX;
    let src = null; if (ETR_CARTE[e.a3]) { const [cx, cy] = pt(va, e.lon, e.lat); src = [cx, cy, kEtr * Math.sqrt(e.n)]; }
    return { ...e, i, j, plus, yc, w, src };
  });
  const ronds = ETR.filter(e => ETR_CARTE[e.a3]).map(e => { const [cx, cy] = pt(va, e.lon, e.lat); return { ...e, cx, cy, r: kEtr * Math.sqrt(e.n), cote: (fmt === "mobile" && ETR_COTE_MOB[e.a3]) || ETR_CARTE[e.a3] }; });
  return Object.assign(st, { fmt, W, H, E, vu, vr, vb, va, etr: { B, barres, ronds }, kLieux: F.kLieux, kNais: F.kNais, posInconnu: F.posInconnu, posIncNais: F.posIncNais, noms, champ: null });
}

// ---------- WebGL : les points ----------
const VS = `#version 300 es
in vec2 aA, aR, aB, aS, aE, aN, aC, aT, aK;
uniform float t, sc, g0, g1, g2, g3, tq;
uniform vec3 cT[4];
uniform vec2 res, off, centre;
uniform vec3 cG[5];
out vec4 vCol; out float vSig, vPs, vW;
float seg(float a, float b) { return clamp((t - a) / (b - a), 0.0, 1.0); }
float doux(float u) { return u * u * (3.0 - 2.0 * u); }
float h(uint x) { x ^= x >> 16; x *= 0x7feb352du; x ^= x >> 15; x *= 0x846ca68bu; x ^= x >> 16; return float(x) / 4294967295.0; }
void main() {
  uint id = uint(gl_VertexID);
  float delai = h(id * 5u + 1u), ordre = h(id * 5u + 2u);
  float fi = float(gl_VertexID);
  int g = fi < g0 ? 0 : fi < g1 ? 1 : fi < g2 ? 2 : fi < g3 ? 3 : 4;
  vec3 col; float a; vec2 p; float sig = 0.0;
  if (t < 13.2) {                                   // champ de points, aspiré par le fond
    float z = 2.6 - 1.6 * doux(seg(0.0, 3.5));
    float amp = 1.4 * seg(3.0, 4.0) * (1.0 - seg(12.0, 13.0));
    vec2 ph = vec2(h(id * 5u + 3u), h(id * 5u + 4u)) * 6.2832, w = 0.6 + 0.8 * vec2(h(id * 7u + 5u), h(id * 7u + 6u));
    p = centre + (aC - centre) * z + amp * vec2(sin(w.x * t + ph.x), cos(w.y * t + ph.y));
    sig = 0.9 * (z - 1.0);
    float op = 1.0 - 0.4 * min(seg(8.0, 8.4), 1.0 - seg(11.8, 12.6));
    float f = 0.06 + 0.44 * doux(seg(0.0, 3.5)) + 0.5 * doux(seg(8.4, 11.2));
    float lo = floor(ordre * 10.0) / 10.0;
    a = op * clamp((f - lo) * 10.0, 0.0, 1.0) * doux(seg(0.0, 0.8));
    col = cG[0] * 0.0 + vec3(150.0, 153.0, 159.0) / 255.0;
    vec3 blanc = vec3(190.0, 193.0, 199.0) / 255.0;
    if (tq > 0.0 && tq < 6.0) {                     // treemap : les points s'y rangent, prennent sa couleur, puis passent au blanc
      float m = doux(clamp((tq - 0.6 * delai) / 1.2, 0.0, 1.0));
      p = mix(p, aT, m); col = mix(mix(col, cT[int(aK.x + 0.5)], m), blanc, doux(clamp((tq - 5.0) / 0.8, 0.0, 1.0))); a = mix(a, 1.0, m); sig *= 1.0 - m;
    } else if (tq >= 6.0) { p = aT; col = blanc; a = 1.0; sig = 0.0; }   // après le treemap : on attend la carte, en place
  } else if (t < 28.6) {                            // vol vers les lieux de décès
    float u = clamp((t - 13.2 - delai) / 1.6, 0.0, 1.0); float e = doux(u);
    p = aT + (aA - aT) * e;                         // du treemap vers les lieux de décès
    col = vec3(190.0, 193.0, 199.0) / 255.0;
    a = (1.0 - 0.7 * seg(15.6, 16.2)) * (1.0 - seg(16.6, 17.3));
  } else if (t < 38.4) {                            // rectangle, âges, colonnes par année
    float e = doux(clamp((t - 28.9 - 0.5 * delai) / 1.4, 0.0, 1.0));
    p = aA + (aB - aA) * e;
    if (t >= 35.0) { e = doux(clamp((t - 35.0 - 0.5 * delai) / 1.3, 0.0, 1.0)); p = aB + (aS - aB) * e; }
    vec3 gris = mix(vec3(190.0, 193.0, 199.0), vec3(110.0, 113.0, 119.0), doux(seg(28.6, 29.2))) / 255.0;
    col = mix(gris, cG[g], doux(seg(30.2, 31.0)));
    a = g == 4 ? 0.0 : seg(28.6, 29.2);
  } else {                                          // éclatement, puis vol vers les régions de naissance
    vec2 xe = aS + (aE - aS) * doux(seg(38.5, 39.5));
    float e = doux(clamp((t - 40.0 - 0.8 * delai) / 1.6, 0.0, 1.0));
    p = xe + (aN - xe) * e;
    col = mix(cG[g], vec3(190.0, 193.0, 199.0) / 255.0, seg(38.4, 39.6));
    a = (1.0 - seg(42.4, 43.2)) * (g == 4 ? seg(41.0, 42.0) : 1.0);
  }
  vec2 d = off + p * sc;
  if (a <= 0.003) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  gl_Position = vec4(d / res * 2.0 - 1.0, 0.0, 1.0); gl_Position.y = -gl_Position.y;
  vCol = vec4(col, a);
  if (sig > 0.6) { vSig = sig * sc; vPs = ceil(6.0 * vSig) + 1.0; vW = 1.0; }
  else { vSig = 0.0; vPs = max(1.0, floor(sc + 0.5)); vW = min(1.0, sc * sc / (vPs * vPs)); }
  gl_PointSize = vPs;
}`;
const FS = `#version 300 es
precision highp float;
in vec4 vCol; in float vSig, vPs, vW;
out vec4 o;
void main() {
  float w = vW;
  if (vSig > 0.0) { vec2 q = (gl_PointCoord - 0.5) * vPs; w = exp(-dot(q, q) / (2.0 * vSig * vSig)); }
  float a = (1.0 - exp(-2.2 * w)) * vCol.a;
  if (a < 0.002) discard;
  o = vec4(vCol.rgb * a, a);
}`;
function programme() {
  const c = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const p = gl.createProgram(); gl.attachShader(p, c(gl.VERTEX_SHADER, VS)); gl.attachShader(p, c(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  return p;
}
const PROG = programme(), VAO = gl.createVertexArray(), TAMPONS = {};
const U = n => gl.getUniformLocation(PROG, n);
function envoyer(nom, X, Y) {
  const xy = new Float32Array(X.length * 2); for (let i = 0; i < X.length; i++) { xy[2 * i] = X[i]; xy[2 * i + 1] = Y[i]; }
  gl.bindVertexArray(VAO);
  if (!TAMPONS[nom]) TAMPONS[nom] = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, TAMPONS[nom]); gl.bufferData(gl.ARRAY_BUFFER, xy, gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(PROG, "a" + nom);
  if (loc >= 0) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0); }
}
function envoyerTout() { for (const k of ["A", "R", "B", "S", "N", "T", "K"]) envoyer(k, S[k].x, S[k].y); envoyer("E", S.Ex.x, S.Ex.y); }
function champ() {   // champ de points : uniforme sur toute la partie visible de l'écran
  const r = alea(1), X = new Float32Array(TOTAL), Y = new Float32Array(TOTAL);
  const x0 = -L.offX / L.u, x1 = (L.cssW - L.offX) / L.u, y0 = -L.offY / L.u, y1 = (L.cssH - L.offY) / L.u;
  for (let i = 0; i < TOTAL; i++) { X[i] = x0 + r() * (x1 - x0); Y[i] = y0 + r() * (y1 - y0); }
  envoyer("C", X, Y);
}
function dessinerPoints(t, tr = t) {
  gl.viewport(0, 0, cPoints.width, cPoints.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.useProgram(PROG); gl.bindVertexArray(VAO);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.uniform1f(U("t"), t); gl.uniform1f(U("sc"), L.sc); gl.uniform2f(U("res"), cPoints.width, cPoints.height); gl.uniform2f(U("off"), L.offX * L.dpr, L.offY * L.dpr);
  gl.uniform2f(U("centre"), S.W / 2, S.H / 2);
  ["g0", "g1", "g2", "g3"].forEach((n, i) => gl.uniform1f(U(n), SEUILS[i]));
  gl.uniform3fv(U("cG"), new Float32Array([D20, D30, D40, D50, INCONNU].flat().map(v => v / 255)));
  gl.uniform1f(U("tq"), tr - TM0);
  gl.uniform3fv(U("cT"), new Float32Array(TREEMAP.map(c => c[1]).flat().map(v => v / 255)));
  gl.drawArrays(gl.POINTS, 0, TOTAL);
}

// ---------- carte ----------
const CACHE = new Map();
function chemin(ctx, v, coords, ferme) {   // un anneau ou une ligne ; ignoré si une partie passe derrière le globe
  const n = coords.length / 2; if (n < 2) return;
  const buf = chemin.buf.length >= coords.length ? chemin.buf : (chemin.buf = new Float64Array(coords.length * 2));
  for (let i = 0; i < n; i++) { proj(v, coords[2 * i], coords[2 * i + 1]); if (PV < -0.5) return; buf[2 * i] = PX; buf[2 * i + 1] = PY; }
  if (ferme) { ctx.moveTo(buf[0], buf[1]); for (let i = 1; i < n; i++) ctx.lineTo(buf[2 * i], buf[2 * i + 1]); ctx.closePath(); return; }
  let debut = true;                       // segments le long de l'antiméridien : artefact Natural Earth, on coupe
  for (let i = 0; i < n; i++) {
    if (i > 0 && Math.abs(coords[2 * i]) > 179.5 && Math.abs(coords[2 * i - 2]) > 179.5) { debut = true; continue; }
    if (debut) { ctx.moveTo(buf[2 * i], buf[2 * i + 1]); debut = false; } else ctx.lineTo(buf[2 * i], buf[2 * i + 1]);
  }
}
chemin.buf = new Float64Array(1024);
function remplir(ctx, v, anneaux, coul) { ctx.beginPath(); for (const a of anneaux) chemin(ctx, v, a, true); ctx.fillStyle = rgba(coul); ctx.fill(); }
function tracer(ctx, v, lignes, coul, w, ferme = false) { ctx.beginPath(); for (const a of lignes) chemin(ctx, v, a, ferme); ctx.strokeStyle = rgba(coul); ctx.lineWidth = Math.max(w, 1 / L.sc); ctx.lineJoin = "round"; ctx.stroke(); }
function zone(ctx, v, z) { ctx.setTransform(L.sc, 0, 0, L.sc, L.offX * L.dpr, L.offY * L.dpr); remplir(ctx, v, G.zones[z], ZONE_C); tracer(ctx, v, G.zones[z], ZONE_BORD, 1, true); }
// partie : "bas" (mer, pays), "haut" (lacs, rivières, routes, limites ; fond transparent) ou "tout" (avec la zone occupée)
function carte(ctx, v, o, partie = "tout") {
  const mob = S.fmt === "mobile", g = o.leger ? G.leger : G, sujet = o.sujet || "UKR";
  if (partie !== "haut") {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = rgba(MER); ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.setTransform(L.sc, 0, 0, L.sc, L.offX * L.dpr, L.offY * L.dpr);
    remplir(ctx, v, g.pays.filter(p => p[0] !== sujet).flatMap(p => p[1]), TERRE);
    remplir(ctx, v, g.pays.filter(p => p[0] === sujet).flatMap(p => p[1]), PAYS_SUJET);
    if (o.bach > 0) remplir(ctx, v, G.bachkirie, melange(PAYS_SUJET, [92, 96, 104], o.bach));
    if (o.etr > 0) remplir(ctx, v, g.pays.filter(p => ETR_CARTE[p[0]]).flatMap(p => p[1]), melange(TERRE, [92, 96, 104], o.etr));
  }
  if (partie === "tout" && o.zone) zone(ctx, v, o.zone);
  if (partie === "bas") return;
  ctx.setTransform(L.sc, 0, 0, L.sc, L.offX * L.dpr, L.offY * L.dpr);
  remplir(ctx, v, g.lacs, MER);
  tracer(ctx, v, g.rivieres, MER, mob ? 2 : 1);
  if (o.routes) tracer(ctx, v, g.routes, [118, 121, 128], mob ? 2 : 1);
  ctx.setLineDash([4 / L.sc * L.dpr, 3 / L.sc * L.dpr]); tracer(ctx, v, g.contestees, [150, 150, 150], 1); ctx.setLineDash([]);
  if (o.russie) { if (o.regions !== false) tracer(ctx, v, g.limRus, LIGNE_REG, 1); tracer(ctx, v, g.frontieres, [150, 150, 150], 1); }
  else { tracer(ctx, v, G.oblasts, LIGNE_REG, 1, true); tracer(ctx, v, g.pays.flatMap(p => p[1]), [150, 150, 150], 1, true); }
  if (o.bach > 0) tracer(ctx, v, G.bachkirie, [235, 235, 235], mob ? 3 : 2, true);
}
function carteCache(cle, v, o, partie = "tout") {          // les cartes fixes sont gardées en mémoire
  let c = CACHE.get(cle);
  if (!c) {
    c = document.createElement("canvas"); c.width = cCarte.width; c.height = cCarte.height; carte(c.getContext("2d"), v, o, partie);
    CACHE.set(cle, c); if (CACHE.size > 8) CACHE.delete(CACHE.keys().next().value);
  }
  xCarte.setTransform(1, 0, 0, 1, 0, 0); xCarte.drawImage(c, 0, 0);
}
function ukraine(z, az = 1) {   // carte de l'Ukraine : deux calques en cache, la zone occupée dessinée entre les deux
  carteCache("ukrBas", S.vu, {}, "bas");
  if (z && az > 0) { xCarte.globalAlpha = az; zone(xCarte, S.vu, z); xCarte.globalAlpha = 1; }
  carteCache("ukrHaut", S.vu, {}, "haut");
}
function voile(coul, a) { if (a <= 0.002) return; xCarte.setTransform(1, 0, 0, 1, 0, 0); xCarte.globalAlpha = Math.min(1, a); xCarte.fillStyle = rgba(coul); xCarte.fillRect(0, 0, cCarte.width, cCarte.height); xCarte.globalAlpha = 1; }

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
function nomMois(m) { const q = 1 + Math.floor(m), a = Math.floor(q / 12), k = q % 12; return MOIS[k][0].toUpperCase() + MOIS[k].slice(1) + " " + (2022 + a); }
function zoneDuMois(m) { const q = 1 + Math.floor(m), a = Math.floor(q / 12), k = q % 12; const fin = `${2022 + a}-${String(k + 1).padStart(2, "0")}-31`; const ok = ZONES_D.filter(d => d <= fin); return ok.length ? ok[ok.length - 1] : ZONES_D[0]; }
const ZONE_FIN = ZONES_D[ZONES_D.length - 1];

function fond(t) {
  xCarte.setTransform(1, 0, 0, 1, 0, 0);
  if (t < 12) { xCarte.fillStyle = rgba(NOIR); xCarte.fillRect(0, 0, cCarte.width, cCarte.height); return; }
  if (t < 13.2) { ukraine(null); voile(NOIR, 1 - 0.55 * doux(seg(t, 12, 13.2))); return; }
  if (t < 28.6) {
    ukraine(t >= 16.6 ? zoneDuMois(55 * seg(t, 17.3, 22.8)) : null, seg(t, 16.6, 17.3));
    if (t < 13.7) voile(NOIR, 0.45 * (1 - seg(t, 13.2, 13.7)));
    return;
  }
  if (t >= 64.4) { xCarte.fillStyle = rgba(NOIR); xCarte.fillRect(0, 0, cCarte.width, cCarte.height); return; }
  if (t < 38.4) { const u = doux(seg(t, 28.6, 29.2)); if (u < 1) ukraine(ZONE_FIN); voile(CLAIR, u); return; }
  const aNoir = 1 - seg(t, 39.4, 40.2), uNoir = doux(seg(t, 38.4, 39.2));
  if (aNoir < 1) {
    if (t < 48) {
      const uv = doux(seg(t, 39.6, 42.2)), v = entre(S.vu, S.vr, uv), o = { zone: ZONE_FIN, sujet: "RUS", russie: true };
      if (uv > 0 && uv < 1) carte(xCarte, v, { ...o, leger: true }); else carteCache("r" + uv, v, o);
    } else if (t >= 57.8) {                       // vers l'Asie centrale : sans routes ni limites régionales, dézoom
      const ua = doux(seg(t, 57.8, 60.6)), v = entre(S.vb, S.va, ua), etr = doux(seg(t, 60.6, 61.4));
      const o = { zone: ZONE_FIN, sujet: "RUS", russie: true, regions: false, bach: 1 - seg(t, 57.8, 58.6), etr };
      if (ua > 0 && ua < 1) carte(xCarte, v, { ...o, leger: true });
      else if (ua === 0) carte(xCarte, v, o);
      else {                                       // pays éclaircis : fondu entre deux cartes en cache
        if (etr < 1) carteCache("asie0", v, { ...o, etr: 0 });
        if (etr > 0) { xCarte.globalAlpha = etr; carteCache("asie1", v, { ...o, etr: 1 }); xCarte.globalAlpha = 1; }
      }
      voile(NOIR, seg(t, 63.6, 64.4));
    } else {
      const ub = doux(seg(t, 48.4, 50.6)), v = entre(S.vr, S.vb, ub), bach = seg(t, 50, 50.8);
      const o = { zone: ZONE_FIN, sujet: "RUS", russie: true, routes: ub > 0.5, bach };
      if (ub < 1) carte(xCarte, v, { ...o, leger: true }); else if (bach < 1) carte(xCarte, v, o); else carteCache("bach", v, o);
    }
  }
  voile(NOIR, aNoir); voile(CLAIR, 1 - uNoir);
}

// ---------- textes ----------
const POIDS = { LIGHT: "300", REGULAR: "400", ITALIC: "italic 400", SEMIBOLD: "600", SEMIBOLDITALIC: "italic 600" };
const Fp = (st, taille) => ({ st, taille: Math.max(taille * L.tb, 12 / L.u) });   // jamais moins de 12 px à l'écran
function texte(ctx, x, y, s, f, coul, a = 1, ancre = "la", halo = HALO, align = "left", ep = null, aHalo = 1) {
  if (a <= 0.01) return;
  ctx.font = `${POIDS[f.st]} ${f.taille}px SSP`;
  ctx.textAlign = { l: "left", m: "center", r: "right" }[ancre[0]];
  const vert = ancre[1], lignes = s.split("\n"), lh = f.taille * 1.17, n = lignes.length;
  ctx.textBaseline = vert === "m" ? "middle" : vert === "s" ? "alphabetic" : "top";
  let y0 = y; if (vert === "m") y0 = y - (n - 1) * lh / 2; else if (vert === "s") y0 = y - (n - 1) * lh;
  if (n > 1) ctx.textAlign = align === "center" ? "center" : align === "right" ? "right" : ctx.textAlign;
  lignes.forEach((l, i) => {
    const yy = y0 + i * lh;
    if (halo) { ctx.lineWidth = 2 * (ep ?? Math.max(2, Math.floor(f.taille * 0.12))); ctx.lineJoin = "round"; ctx.strokeStyle = rgba(halo, a * aHalo); ctx.strokeText(l, x, yy); }
    ctx.fillStyle = rgba(coul, a); ctx.fillText(l, x, yy);
  });
}
function cercle(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, Math.max(r, 0), 0, 2 * Math.PI); }
function rond(ctx, cx, cy, rr, a, plein = 0) {
  if (rr <= 0.5 || a <= 0) return;
  cercle(ctx, cx, cy, rr); ctx.fillStyle = rgba(ROUGE, (150 + 105 * plein) / 255 * a); ctx.fill();
  ctx.lineWidth = Math.max(1, Math.floor(0.9 * S.E)); ctx.strokeStyle = rgba([240, 240, 240], 200 / 255 * a); ctx.stroke();
}

const VILLES = [["Kiev", 30.52, 50.45, "r"], ["Kharkiv", 36.23, 49.99, "r"], ["Donetsk", 37.80, 48.00, "b"], ["Zaporijjia", 35.14, 47.84, "b"], ["Dnipro", 35.05, 48.46, "l"],
  ["Marioupol", 37.55, 47.10, "b"], ["Sébastopol", 33.52, 44.62, "l"], ["Rostov-sur-\nle-Don", 39.72, 47.23, "b"], ["Koursk", 36.19, 51.73, "r"]];
const PAYS_ETIQ = { desktop: [["UKRAINE", 31.0, 49.3], ["RUSSIE", 39.6, 52.1], ["BIÉLORUSSIE", 27.4, 52.25], ["MOLDAVIE", 28.5, 47.2]], mobile: [["UKRAINE", 34.2, 49.55], ["RUSSIE", 39.6, 52.1]] };
const REGIONS_ETIQ = [["Crimée", 34.3, 45.25], ["Donbass", 39.7, 49.45]];
function etiquettesUkraine(ctx, aTout, aUkr) {
  const E = S.E, v = S.vu;
  for (const [nom, lo, la] of PAYS_ETIQ[S.fmt]) { const [x, y] = pt(v, lo, la); if (x > 60 && x < S.W - 60) texte(ctx, x, y, espace(nom), Fp("LIGHT", 15 * E), TXT2, nom === "UKRAINE" ? aUkr : aTout, "mm", null); }
  if (aTout <= 0) return;
  for (const [nom, lo, la, cote] of VILLES) {
    const [x, y] = pt(v, lo, la); if (!(x > 20 && x < S.W - 20 && y > 20 && y < S.H - 20)) continue;
    cercle(ctx, x, y, 2.2 * E); ctx.fillStyle = rgba(TXT, aTout); ctx.fill();
    const dd = 5 * E, p = { r: [x + dd, y, "lm", "left"], l: [x - dd, y, "rm", "right"], b: [x, y + dd, "ma", "center"] }[cote];
    texte(ctx, p[0], p[1], nom, Fp("REGULAR", 13 * E), TXT2, aTout, p[2], HALO, p[3]);
  }
  for (const [nom, lo, la] of REGIONS_ETIQ) { const [x, y] = pt(v, lo, la); if (x > 60 && x < S.W - 60) texte(ctx, x, y, nom, Fp("ITALIC", 13 * E), TXT2, aTout, "mm"); }
}
function etiquetteLieu(ctx, cx, cy, rr, nom, n, cote, dy, a) {
  const E = S.E, lab = Fp("SEMIBOLD", 14 * E), labn = Fp("REGULAR", 13 * E);
  const ax = cx + (cote === "r" ? rr + 6 * E : -rr - 6 * E), an = cote === "r" ? "lm" : "rm", yy = cy + dy * E * 2.3;
  texte(ctx, ax, yy - lab.taille * 0.55, nom, lab, BLANC, a, an); texte(ctx, ax, yy + lab.taille * 0.55, nb(n), labn, TXT2, a, an);
}
function inconnu(ctx, cx, cy, rr, libelle, n, a) {
  const E = S.E, droite = cx > S.W / 2, x = droite ? cx - rr - 8 * E : cx + rr + 8 * E, an = droite ? "rm" : "lm", p = Fp("REGULAR", 13 * E);
  texte(ctx, x, cy - p.taille * 0.6, libelle, p, TXT2, a, an); texte(ctx, x, cy + p.taille * 0.6, nb(n), p, TXT2, a, an);
}
const PALIERS = [22, 34, 46, 55];
function valeurDatee(p, m) {
  let m0 = 0, v0 = 0, cum = 0;
  for (let i = 0; i < 4; i++) { cum += p[i]; const m1 = PALIERS[i]; if (m <= m1) return v0 + (cum - v0) * (m - m0) / (m1 - m0); m0 = m1; v0 = cum; }
  return cum;
}
const NOMS_LIEUX = { "Pokrovsk": ["l", 3], "Bakhmout": ["r", 2], "Raïon de Soudja": ["r", 0] };
const INCIDENTS = [["Rylsk", 34.68, 51.57, "8 août 2024", 187, 24.0, 26.2, "l"], ["Makiïvka", 37.96, 48.05, "1er janvier 2023", 152, 26.2, 28.4, "r"]];
function cercles(ctx, t) {
  const E = S.E, aTl = seg(t, 16.6, 17.3) * (1 - seg(t, 28.6, 29.1));
  if (aTl <= 0) return;
  const m = 55 * seg(t, 17.3, 22.8), fin = doux(seg(t, 22.8, 23.6));
  const att = 1 - 0.65 * Math.max(Math.min(seg(t, 24, 24.4), 1 - seg(t, 28.2, 28.6)), 0);
  const ronds = [];
  for (const l of LIEUX) {
    const [cx, cy] = pt(S.vu, l.lon, l.lat), d = DATEES.get(l.ru);
    let v, a;
    if (d) { v = fin < 1 ? valeurDatee(d.p, m) : d.total; a = 1; }
    else if (l.region === "Oblast de Koursk" && fin < 1) { v = l.morts * seg(m, 30, 38); a = 1; }   // approximation : offensive de Koursk, août 2024 - avril 2025
    else { v = l.morts; a = fin; }
    ronds.push([cx, cy, S.kLieux * Math.sqrt(Math.max(v, 0)), v, l.fr, a]);
  }
  ronds.push([S.posInconnu[0], S.posInconnu[1], S.kLieux * Math.sqrt(D.lieuInconnu), D.lieuInconnu, "_inconnu", fin]);
  for (const r of [...ronds].sort((p, q) => q[2] - p[2])) rond(ctx, r[0], r[1], r[2], r[5] * aTl * att);
  for (const [cx, cy, rr, v, fr, a] of ronds) {
    if (fr === "_inconnu") { inconnu(ctx, cx, cy, rr, "Lieu de décès inconnu", v, a * aTl * att); continue; }
    const nl = NOMS_LIEUX[fr]; if (nl && v > 0) etiquetteLieu(ctx, cx, cy, rr, fr.includes("Soudja") ? "Soudja" : fr, Math.round(v), nl[0], nl[1], a * aTl * att);
  }
  texte(ctx, 50, 40 - L.offY / L.u, nomMois(m), Fp("LIGHT", 24 * E), TXT, aTl, "la", null);
  for (const [nom, lo, la, date, morts, t0, t1, cote] of INCIDENTS) {
    const ai = Math.min(seg(t, t0 + 0.2, t0 + 0.7), 1 - seg(t, t1 - 0.4, t1)); if (ai <= 0) continue;
    const [x, y] = pt(S.vu, lo, la), r = (7 + 3 * Math.sin((t - t0) * 5)) * E;
    cercle(ctx, x, y, r); ctx.lineWidth = Math.max(2, Math.floor(1.3 * E)); ctx.strokeStyle = rgba(BLANC, ai); ctx.stroke();
    cercle(ctx, x, y, 2.5 * E); ctx.fillStyle = rgba(BLANC, ai); ctx.fill();
    const dx = 16 * E * (cote === "r" ? 1 : -1), an = cote === "r" ? "l" : "r";
    texte(ctx, x + dx, y - 20 * E, nom, Fp("SEMIBOLD", 16 * E), BLANC, ai, an + "s");
    texte(ctx, x + dx, y - 2 * E, date, Fp("REGULAR", 14 * E), TXT, ai, an + "s");
    texte(ctx, x + dx, y + 16 * E, `${morts} morts`, Fp("REGULAR", 14 * E), TXT, ai, an + "s");
  }
}
function anneauxRouges(ctx, a) {
  if (a <= 0) return; const E = S.E;
  ctx.lineWidth = Math.max(2, Math.floor(1.1 * E)); ctx.strokeStyle = rgba(ROUGE, a);
  for (const l of LIEUX) { const [x, y] = pt(S.vu, l.lon, l.lat); cercle(ctx, x, y, S.kLieux * Math.sqrt(l.morts)); ctx.stroke(); }
  const [ix, iy] = S.posInconnu, rr = S.kLieux * Math.sqrt(D.lieuInconnu); cercle(ctx, ix, iy, rr); ctx.stroke();
  inconnu(ctx, ix, iy, rr, "Lieu de décès inconnu", D.lieuInconnu, a);
}
function axes(ctx, a) {
  if (a <= 0) return; const E = S.E, { x0, x1, base, colw, unit } = S.g, p = Fp("REGULAR", 13 * E);
  ctx.lineWidth = Math.max(1, 1 / L.sc);
  for (const val of [5000, 10000, 15000]) {
    const yy = base - val * unit; ctx.beginPath(); ctx.moveTo(x0, yy); ctx.lineTo(x1, yy); ctx.strokeStyle = rgba([200, 200, 200], a); ctx.stroke();
    texte(ctx, x0 - 8, yy, nb(val), p, [110, 110, 110], a, "rm", null);
  }
  ctx.beginPath(); ctx.moveTo(x0, base); ctx.lineTo(x1, base); ctx.lineWidth = 2; ctx.strokeStyle = rgba(ENCRE, a); ctx.stroke(); ctx.lineWidth = Math.max(1, 1 / L.sc);
  const ac = AGES.map(r => r.a);
  for (const ta of [20, 30, 40, 50, 60, 70]) {
    const xx = x0 + (ac.indexOf(ta) + 0.5) * colw; ctx.beginPath(); ctx.moveTo(xx, base); ctx.lineTo(xx, base + 6); ctx.stroke();
    texte(ctx, xx, base + 10, ta === 20 ? "20 ans" : String(ta), p, ENCRE, a, "ma", null);
  }
  texte(ctx, x1, base + 14 + p.taille * 1.3, "Âge au moment du décès", p, [90, 90, 90], a, "ra", null);
  const px = x0 + (ac.indexOf(PIC.a) + 0.5) * colw, py = base - PIC.n * unit, pb = Fp("SEMIBOLD", 14 * E), s = `${PIC.a} ans : ${nb(PIC.n)} morts`;
  if (S.fmt === "desktop") texte(ctx, px, py - 8, s, pb, ENCRE, a, "ms", null); else texte(ctx, px + colw, py + 4, s, pb, ENCRE, a, "lm", null);
}
function pile(ctx, a) {
  if (a <= 0) return; const E = S.E, P = S.pile, p = Fp("REGULAR", 13 * E), pb = Fp("SEMIBOLD", 14 * E), xFin = P.x0 + 5 * P.cw + 4 * P.gap;
  for (const [f, lib] of [[0, "0 %"], [0.5, "50 %"], [1, "100 %"]]) texte(ctx, P.x0 - 10, P.bas - f * (P.bas - P.top), lib, p, [110, 110, 110], a, "rm", null);
  for (const an of ANNEES) for (const [nom, , , col] of TRANCHES) { const [xl, ya, xr, yb] = P.blocs[an + nom]; ctx.fillStyle = rgba(col, a); ctx.fillRect(xl, ya, xr - xl, yb - ya); }
  ANNEES.forEach((an, j) => {
    const xc = P.x0 + j * (P.cw + P.gap) + P.cw / 2;
    texte(ctx, xc, P.bas + 10, an + (an === 2026 ? " *" : ""), p, ENCRE, a, "ma", null);
    for (const nom of ["40-49 ans", "50 ans et plus"]) { const [xl, ya, xr, yb, part] = P.blocs[an + nom]; texte(ctx, (xl + xr) / 2, (ya + yb) / 2, `${Math.round(100 * part)} %`, pb, BLANC, a, "mm", null); }
  });
  const q = 12 * E;
  [...TRANCHES].reverse().forEach(([nom, , , col], i) => {
    const [lx, ly] = S.fmt === "desktop" ? [xFin + 40, P.top + i * 28 * E] : [P.x0 + (i % 2) * 430, P.top - 150 + Math.floor(i / 2) * 24 * E];
    ctx.fillStyle = rgba(col, a); ctx.fillRect(lx, ly, q, q); texte(ctx, lx + q + 8, ly + q / 2, nom, p, ENCRE, a, "lm", null);
  });
  texte(ctx, P.x0 - 10, P.bas + 14 + p.taille * 1.4, "* jusqu'en septembre", p, [110, 110, 110], a, "la", null);
}
function naissance(ctx, t) {
  const a = seg(t, 42.4, 43.4) * (1 - seg(t, 48, 48.6)), plein = doux(seg(t, 45, 45.8)), al = doux(seg(t, 45.4, 46.2)) * (1 - seg(t, 48, 48.6));
  if (a <= 0) return;
  const ronds = NAIS.map(n => [...pt(S.vr, n.lon, n.lat), S.kNais * Math.sqrt(n.morts), n.morts, n.region]);
  ronds.push([S.posIncNais[0], S.posIncNais[1], S.kNais * Math.sqrt(D.naisInconnu), D.naisInconnu, "_inconnu"]);
  for (const r of [...ronds].sort((p, q) => q[2] - p[2])) rond(ctx, r[0], r[1], r[2], a, D.top5[r[4]] ? plein : 0);
  for (const [cx, cy, rr, n, nom] of ronds) {
    if (nom === "_inconnu") inconnu(ctx, cx, cy, rr, "Région de naissance inconnue", n, a * seg(t, 43, 43.8));
    else if (D.top5[nom] && al > 0) {
      const [court, cote, dy0] = D.top5[nom], E = S.E, sg = cote === "r" ? 1 : -1, dy = dy0 * L.tb;   // textes agrandis sur petit écran : étiquettes plus écartées
      const lx = cx + sg * (rr + 4 * E), ly = cy + dy * E;                    // trait du centre du rond vers son étiquette
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(lx, ly); ctx.lineWidth = Math.max(1.5, 1.1 * E); ctx.strokeStyle = rgba(BLANC, al); ctx.stroke();
      cercle(ctx, cx, cy, 2.6 * E); ctx.fillStyle = rgba(BLANC, al); ctx.fill();
      etiquetteLieu(ctx, cx, cy, rr, court, n, cote, dy / 2.3, al);
    }
  }
}
function etiquettesRussie(ctx, v, a, aB) {
  const E = S.E; let [x, y] = pt(v, 95, 63.5);
  if (x > 0 && x < S.W) [x, y] = pt(v, 106, 67.5);
  if (x > 0 && x < S.W) texte(ctx, x, y, espace("RUSSIE"), Fp("LIGHT", 17 * E), TXT2, a * (1 - aB), "mm", null);
  if (aB > 0) {
    [x, y] = pt(v, 55.97, 54.74); cercle(ctx, x, y, 3 * E); ctx.fillStyle = rgba(BLANC, aB); ctx.fill();
    texte(ctx, x + 7 * E, y, "Oufa", Fp("REGULAR", 15 * E), TXT, aB, "lm");
    [x, y] = pt(v, 56.3, 53.55); texte(ctx, x, y, espace("BACHKIRIE"), Fp("SEMIBOLD", 19 * E), BLANC, aB, "mm", HALO);
  }
}
function villages(ctx, t) {                       // après le zoom sur la Bachkirie : ronds proportionnels aux morts par district
  const a = seg(t, 53, 53.6) * (1 - seg(t, 57, 57.8)), plein = doux(seg(t, 54, 54.6)), al = seg(t, 54.2, 54.9) * (1 - seg(t, 57, 57.8));
  if (a <= 0) return;
  const E = S.E, k = S.fmt === "desktop" ? 1.2 : 1.5, ronds = VILLAGES.map(v => ({ ...v, xy: pt(S.vb, v.lon, v.lat), r: k * Math.sqrt(v.n) }));
  for (const r of [...ronds].sort((p, q) => q.r - p.r)) rond(ctx, r.xy[0], r.xy[1], r.r * doux(seg(t, 53, 54)), a, r.top ? plein : 0);
  if (al <= 0) return;
  const lab = Fp("SEMIBOLD", 15 * E), labn = Fp("REGULAR", 13 * E);
  ronds.filter(r => r.top).forEach((r, i) => {
    const [cote, dy] = VILLAGES_ETIQ[S.fmt][i], [cx, cy] = r.xy, txt = `${nb(r.n)} morts${S.fmt === "mobile" && cote !== "a" ? "\n" : " "}sur ${nb(r.hommes)} hommes`;
    let lx, ly, an;
    if (cote === "a") { lx = cx; ly = cy - r.r - 26 * E; an = "ms"; }
    else { const sg = cote === "r" ? 1 : -1; lx = cx + sg * (r.r + (S.fmt === "desktop" ? 36 : 14) * E); ly = cy + dy * E; an = cote === "r" ? "lm" : "rm"; }
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(lx - (cote === "r" ? 4 * E : cote === "l" ? -4 * E : 0), cote === "a" ? ly + 4 * E : ly);
    ctx.lineWidth = Math.max(1.5, 1.1 * E); ctx.strokeStyle = rgba(BLANC, al); ctx.stroke();
    cercle(ctx, cx, cy, 2.6 * E); ctx.fillStyle = rgba(BLANC, al); ctx.fill();
    if (cote === "a") { texte(ctx, lx, ly - labn.taille * 1.2, r.nom, lab, BLANC, al, "ms"); texte(ctx, lx, ly, txt, labn, TXT, al, "ms"); }
    else { texte(ctx, lx, ly - lab.taille * 0.05, r.nom, lab, BLANC, al, an[0] + "s"); texte(ctx, lx, ly + lab.taille * 0.2, txt, labn, TXT, al, an[0] + "a"); }
  });
}
function etrangers(ctx, t) {                      // ronds blancs sur la carte, puis histogramme
  const E = S.E, { B, barres, ronds } = S.etr, lab = Fp("SEMIBOLD", 14 * E), labn = Fp("REGULAR", 13 * E);
  if (t < 64) {
    const ur = doux(seg(t, 60.6, 61.4)), al = seg(t, 61.2, 61.9) * (1 - seg(t, 63.6, 64));
    if (ur <= 0) return;
    for (const r of [...ronds].sort((p, q) => q.r - p.r)) {
      cercle(ctx, r.cx, r.cy, r.r * ur); ctx.fillStyle = rgba(BLANC, 0.92); ctx.fill();
      ctx.lineWidth = Math.max(1, E); ctx.strokeStyle = rgba(HALO, 0.8); ctx.stroke();
    }
    if (al <= 0) return;
    const [ux, uy] = S.fmt === "desktop" ? pt(S.va, 33.5, 48.6) : pt(S.va, 33.5, 50.3);                                      // repère : l'Ukraine, en haut à gauche
    if (ux > 60 && ux < S.W - 60 && uy > 30) texte(ctx, ux, uy, espace("UKRAINE"), Fp("LIGHT", 15 * E), TXT2, al, "mm", HALO);
    for (const r of ronds) {
      if (r.cote === "r" || r.cote === "l") { etiquetteLieu(ctx, r.cx, r.cy, r.r, r.nom, r.n, r.cote, 0, al); continue; }
      const h = r.cote === "a" ? -1 : 1, y = r.cy + h * (r.r + 6 * E), an = h < 0 ? "ms" : "ma";
      const y1 = h < 0 ? y - labn.taille * 1.15 : y, y2 = h < 0 ? y : y + lab.taille * 1.15;
      texte(ctx, r.cx, y1, r.nom, lab, BLANC, al, an); texte(ctx, r.cx, y2, nb(r.n), labn, TXT2, al, an);
    }
    return;
  }
  texte(ctx, B.titre[0], B.titre[1], S.fmt === "desktop" ? "Étrangers morts dans les rangs russes, par nationalité" : "Étrangers morts dans\nles rangs russes,\npar nationalité",
        Fp("LIGHT", 24 * E), TXT, seg(t, 65, 65.6), "la", null);
  for (const b of barres) {
    const u = b.plus ? doux(seg(t, 66.4 + 0.15 * b.j, 67.4 + 0.15 * b.j)) : doux(seg(t, 64 + 0.08 * b.i, 65.2 + 0.08 * b.i));
    const al = b.plus ? u : seg(t, 65 + 0.04 * b.i, 65.6 + 0.04 * b.i);
    let x0, x1, y0, y1, rr, a = 1;
    if (b.src) { const [cx, cy, r] = b.src; x0 = cx - r + (B.x0 - cx + r) * u; x1 = cx + r + (B.x0 + b.w - cx - r) * u; y0 = cy - r + (b.yc - B.h / 2 - cy + r) * u; y1 = cy + r + (b.yc + B.h / 2 - cy - r) * u; rr = r * (1 - u); }
    else { if (u <= 0) continue; x0 = B.x0; x1 = B.x0 + Math.max(b.w * u, 1); y0 = b.yc - B.h / 2; y1 = b.yc + B.h / 2; rr = 0; a = Math.min(1, u * 3); }
    ctx.beginPath(); ctx.roundRect(x0, y0, x1 - x0, y1 - y0, Math.min(rr, (x1 - x0) / 2, (y1 - y0) / 2)); ctx.fillStyle = rgba(BLANC, 0.92 * a); ctx.fill();
    texte(ctx, B.xNom, b.yc, b.nom, b.afrique ? Fp("SEMIBOLDITALIC", 14 * E) : b.plus ? labn : lab, b.plus ? TXT2 : TXT, al, "rm", null);
    texte(ctx, B.x0 + b.w * Math.max(u, 0) + 10 * E / 1.35, b.yc, nb(b.n), labn, TXT2, al, "lm", null);
  }
}
function treemap(ctx, tr) {                       // chiffre seul, en grand, dans chaque case
  const a = seg(tr, TM0 + 1.6, TM0 + 2.2) * (1 - seg(tr, TM0 + 4.6, TM0 + 5));
  if (a <= 0) return;
  const E = S.E, max = (S.fmt === "desktop" ? 96 : 56) * E * L.tb, min = 15 * E * L.tb, pad = 10 * E;
  TREEMAP.forEach(([n], c) => {
    const [x0, y0, x1, y1] = S.tm[c], txt = nb(n);
    ctx.font = `600 100px SSP`; const w100 = ctx.measureText(txt).width;
    const taille = Math.min(max, 100 * (x1 - x0 - 2 * pad) / w100, 0.75 * (y1 - y0));
    if (taille >= min) texte(ctx, (x0 + x1) / 2, (y0 + y1) / 2, txt, { st: "SEMIBOLD", taille }, BLANC, a, "mm", null);
    else texte(ctx, (x0 + x1) / 2, y1 + 6 * E, txt, { st: "SEMIBOLD", taille: min }, BLANC, a, "ma", null);   // case trop petite : chiffre dessous
  });
}
function textes(t) {
  const ctx = xTexte, E = S.E, W = S.W, H = S.H;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cTexte.width, cTexte.height);
  if (t >= 3.2 && t < 5.6) {        // un cercle autour d'un point, sans texte
    const a = Math.min(seg(t, 3.2, 3.6), 1 - seg(t, 5.2, 5.6));
    ctx.fillStyle = `rgba(0,0,0,${90 / 255 * a})`; ctx.fillRect(0, 0, cTexte.width, cTexte.height);
  }
  ctx.setTransform(L.sc, 0, 0, L.sc, L.offX * L.dpr, L.offY * L.dpr);
  if (t < 13.2) {
    if (t >= 3.2 && t < 5.6) {
      const a = Math.min(seg(t, 3.2, 3.6), 1 - seg(t, 5.2, 5.6)), cx = W * 0.55, cy = H * 0.52;
      cercle(ctx, cx, cy, 9 * E); ctx.lineWidth = Math.max(2, Math.floor(1.2 * E)); ctx.strokeStyle = rgba(TXT, a); ctx.stroke();
      cercle(ctx, cx, cy, 2); ctx.fillStyle = rgba(BLANC, a); ctx.fill();
    }
    if (t >= 5.4 && t < 12) {        // prénoms qui rapetissent et s'effacent
      const g = 1 - seg(t, 10.5, 12);
      for (const e of S.noms) {
        const a = t - e.t; if (a < 0 || a > 1.8) continue;
        const op = e.op * g * Math.min(1, a / 0.2) * (1 - doux(seg(a, 0.6, 1.8)));
        texte(ctx, e.x, e.y, e.nom, { st: "LIGHT", taille: Math.round(e.taille * (1.5 - 0.5 * a / 1.8)) }, BLANC, op, "mm", [0, 0, 0], "left", 1, 0.45);
      }
    }
    if (t >= 8 && t <= 12) {         // compteur
      const u = seg(t, 8, 12), v = Math.round(D.compteur * (1 - Math.pow(1 - u, 2.2))), a = Math.min(seg(t, 8, 8.3), 1 - seg(t, 10.5, 12));
      if (a > 0) {
        const taille = (S.fmt === "desktop" ? 105 : 72) * E * Math.min(L.tb, 1.25);
        texte(ctx, W / 2, H / 2 - 0.1 * taille, nb(v), { st: "SEMIBOLD", taille }, BLANC, a, "mm", null);
        const sous = S.fmt === "desktop" ? "soldats russes morts dans la guerre en Ukraine" : "soldats russes morts\ndans la guerre en Ukraine";
        texte(ctx, W / 2, H / 2 + 0.5 * taille, sous, Fp("REGULAR", 26 * E), BLANC, a, "ma", null, "center");
      }
    }
    if (t >= 12) etiquettesUkraine(ctx, 0, seg(t, 12.4, 13.2));
    return;
  }
  if (t < 28.6) {
    anneauxRouges(ctx, seg(t, 15.6, 16.2) * (1 - seg(t, 16.6, 17.3)));
    etiquettesUkraine(ctx, seg(t, 15.8, 16.4), 1);
    if (t >= 16.6) cercles(ctx, t);
    return;
  }
  if (t < 38.4) {
    if (t < 29.2) { ctx.globalAlpha = 1 - seg(t, 28.6, 29.1); cercles(ctx, 28.5); ctx.globalAlpha = 1; }
    axes(ctx, seg(t, 30.4, 31.0) * (1 - seg(t, 35, 35.4)));
    pile(ctx, seg(t, 36.2, 36.8));
    return;
  }
  if (t < 39) pile(ctx, 1 - seg(t, 38.4, 38.8));
  naissance(ctx, t);
  if (t < 57.8) {
    const v = t < 48 ? entre(S.vu, S.vr, doux(seg(t, 39.6, 42.2))) : entre(S.vr, S.vb, doux(seg(t, 48.4, 50.6))), f = 1 - seg(t, 52.6, 53.2);
    etiquettesRussie(ctx, v, seg(t, 42.4, 43.2) * f, seg(t, 50.6, 51.4) * f);
  }
  if (t >= 53 && t < 57.8) villages(ctx, t);
  if (t >= 60.6) etrangers(ctx, t);
}

// ---------- mise en page et défilement ----------
const haut = window.self !== window.top && window.innerHeight > 1.6 * screen.height;   // iframe plus haut que l'écran
if (haut) { document.body.classList.add("haut"); piste.style.height = window.innerHeight + "px"; } else piste.style.height = `${LONGUEUR * 100}vh`;
let hEcran = haut ? Math.min(screen.height, window.innerHeight) : 0, progression = 0, message = false;

function miseEnPage() {
  const cssW = scene.clientWidth, cssH = haut ? hEcran : scene.clientHeight;
  if (haut) scene.style.height = cssH + "px";
  const fmt = cssW >= cssH ? "desktop" : "mobile";
  if (!S || S.fmt !== fmt) { S = construire(fmt); envoyerTout(); CACHE.clear(); }
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const u = Math.min(cssW / S.W, cssH / S.H);
  L = { cssW, cssH, dpr, u, sc: u * dpr, offX: (cssW - S.W * u) / 2, offY: (cssH - S.H * u) / 2, tb: Math.min(1.6, Math.max(1, (1 / S.E) / u)) };
  for (const c of [cCarte, cPoints, cTexte]) { c.width = Math.round(cssW * dpr); c.height = Math.round(cssH * dpr); }
  CACHE.clear(); champ(); tAff = -1;
  clearTimeout(miseEnPage.attente); miseEnPage.attente = setTimeout(() => { for (const t of [13, 45, 52, 60.5, 62.6]) fond(t); tAff = -1; }, 400);   // fonds fixes calculés d'avance
}

// iframe très haut : des bandes de 40 px, observées par rapport à l'écran de la page parente, donnent la partie visible
const visibles = new Map();
if (haut) {
  const bandes = document.getElementById("bandes"), nB = Math.ceil(document.documentElement.scrollHeight / 40);
  bandes.style.height = nB * 40 + "px";
  const io = new IntersectionObserver(entrees => {
    for (const e of entrees) { if (e.isIntersecting) visibles.set(e.target, [e.intersectionRect.top + window.scrollY, e.intersectionRect.bottom + window.scrollY]); else visibles.delete(e.target); }
    let hautV = Infinity, basV = -Infinity; for (const [a, b] of visibles.values()) { hautV = Math.min(hautV, a); basV = Math.max(basV, b); }
    if (!visibles.size) return;
    const total = document.documentElement.scrollHeight;
    if (Math.abs(basV - hautV - hEcran) > 30 && hautV > 0 && basV < total) { hEcran = basV - hautV; miseEnPage(); }
    const top = Math.min(Math.max(hautV, 0), total - hEcran); scene.style.top = top + "px";
    if (!message) progression = top / Math.max(1, total - hEcran);
  }, { threshold: Array.from({ length: 41 }, (_, i) => i / 40) });
  for (let i = 0; i < nB; i++) { const d = document.createElement("div"); bandes.appendChild(d); io.observe(d); }
}
window.addEventListener("message", e => { if (e.data && e.data.type === "morts-russes" && typeof e.data.progression === "number") { message = true; progression = e.data.progression; } });
function lireDefilement() { if (haut || message) return; const max = document.documentElement.scrollHeight - window.innerHeight; progression = max > 0 ? window.scrollY / max : 0; }
window.addEventListener("scroll", lireDefilement, { passive: true });
window.addEventListener("resize", () => { miseEnPage(); lireDefilement(); });

const DEBUG = PARAM.has("debug") ? scene.appendChild(Object.assign(document.createElement("div"), { style: "position:absolute;left:8px;bottom:8px;color:#0f0;font:12px monospace;z-index:9" })) : null;
let tAff = -1, avant = performance.now();
function boucle(maintenant) {
  const dt = Math.min(0.1, (maintenant - avant) / 1000); avant = maintenant;
  const cible = T0 + Math.min(1, Math.max(0, progression)) * (DUREE - T0);
  const t = tAff < 0 ? cible : tAff + (cible - tAff) * (1 - Math.exp(-dt * 10));
  if (DEBUG) DEBUG.textContent = `haut=${haut} prog=${progression.toFixed(3)} t=${t.toFixed(2)} top=${scene.style.top} hEcran=${hEcran} vis=${visibles.size} inner=${innerHeight} ecran=${screen.height}`;
  if (Math.abs(t - tAff) > 0.0005) { tAff = Math.abs(cible - t) < 0.001 ? cible : t; const h = histoire(tAff); fond(h); dessinerPoints(h, tAff); textes(h); if (tAff > TM0 && tAff < TM0 + TMD) treemap(xTexte, tAff); }
  requestAnimationFrame(boucle);
}
miseEnPage(); lireDefilement();
document.getElementById("attente").remove();
window.__t = v => { progression = (v - T0) / (DUREE - T0); };     // pour les tests : aller à l'instant v (secondes)
window.__mesure = t => { const a = performance.now(); fond(t); const b = performance.now(); dessinerPoints(t); gl.finish(); const c = performance.now(); textes(t); return [b - a, c - b, performance.now() - c].map(x => x.toFixed(1)).join(" / "); };
requestAnimationFrame(boucle);
})();
