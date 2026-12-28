/* Dictionnaire : 62 740 mots, chacun décrit par 128 nombres sur 4 bits. */
const DIM = 128;
const Dico = {
  async charge(surAvance) {
    let cache = null; try { cache = await caches.open('braise-dico-1'); } catch (e) {}
    const prend = async (u, part) => {
      let r = null; try { r = cache && await cache.match(u); } catch (e) {}
      if (!r) {
        r = await fetch(u); if (!r.ok) throw Error(u);
        if (cache) { try { await cache.put(u, r.clone()); } catch (e) {} }
      }
      if (!part || !r.body) return r.arrayBuffer();
      const tout = new Uint8Array(part), l = r.body.getReader(); let n = 0;
      for (;;) { const { done, value } = await l.read(); if (done) break; tout.set(value, n); n += value.length; surAvance(n / part); }
      if (n !== part) throw Error('incomplet');
      return tout.buffer;
    };
    const texte = b => new TextDecoder().decode(b);
    const [m, c] = await Promise.all([prend('mots.txt'), prend('cibles.json')]);
    const brut = texte(m).split('\n');
    this.base = new Uint8Array(brut.length);
    this.mots = brut.map((w, i) => w[0] === '-' ? w.slice(1) : (this.base[i] = 1, w));
    const N = this.mots.length, b = new Uint8Array(await prend('dico.bin', N * DIM / 2));
    this.v = new Int8Array(N * DIM); this.n = new Float32Array(N);
    for (let i = 0, k = 0, q = 0; i < N; i++) {
      let s = 0;
      for (let j = 0; j < DIM / 2; j++) { const o = b[q++], x = (o >> 4) - 8, y = (o & 15) - 8; this.v[k++] = x; this.v[k++] = y; s += x * x + y * y; }
      this.n[i] = Math.sqrt(s) || 1;
    }
    this.exact = new Map(); this.nu = new Map();
    this.mots.forEach((w, i) => { this.exact.set(w, i); const s = sansAccent(w); if (!this.nu.has(s)) this.nu.set(s, i); });
    this.cibles = JSON.parse(texte(c)).map(l => l.map(w => this.exact.get(w)));
  },
  cherche(t) {
    t = t.toLowerCase().normalize('NFC').replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/’/g, "'").trim().replace(/^(les?|la|une?|des) +|^[ld]'/, '').trim();
    const i = this.exact.get(t); return i !== undefined ? i : this.nu.get(sansAccent(t));
  }
};
const sansAccent = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/* Tout ce qu'il faut savoir sur le mot à trouver d'une manche */
class Cible {
  constructor(formes) {
    this.formes = new Set(formes); this.i = formes[0];
    const { v, n, mots, base } = Dico, N = mots.length, a = this.i * DIM, s = this.s = new Float32Array(N);
    for (let i = 0, k = 0; i < N; i++) { let p = 0; for (let j = 0; j < DIM; j++) p += v[k++] * v[a + j]; s[i] = p / (n[i] * n[this.i]); }
    this.ordre = []; for (let i = 0; i < N; i++) if (base[i] && !this.formes.has(i)) this.ordre.push(i);
    this.ordre.sort((x, y) => s[y] - s[x]);
    this.tri = Float32Array.from(this.ordre, i => s[i]);
    const t = this.tri, d = t.length - 1;
    this.pts = [[t[d], 0], [t[d >> 1], 8], [t[4000], 28], [t[999], 47], [t[99], 71], [t[9], 88], [t[0], 98]];
  }
  /* Pourcentage affiché : calé sur les voisins du mot, pour que 47 % = dans les 1000 plus proches */
  score(i) {
    if (this.formes.has(i)) return 100;
    const x = this.s[i], p = this.pts;
    if (x <= p[0][0]) return 0;
    for (let k = 1; k < p.length; k++) if (x <= p[k][0]) {
      const [a, A] = p[k - 1], [b, B] = p[k]; return Math.round((A + (B - A) * (x - a) / (b - a || 1)) * 10) / 10;
    }
    return 98.5;
  }
  rang(i) {
    if (this.formes.has(i)) return 0;
    let a = 0, b = this.tri.length; const x = this.s[i];
    while (a < b) { const m = (a + b) >> 1; if (this.tri[m] > x) a = m + 1; else b = m; }
    return a + 1;
  }
  indice(rang, dejaJoues) {
    const but = rang > 1200 ? 600 : Math.floor(rang / 2); if (but < 2) return null;
    const racine = sansAccent(Dico.mots[this.i]).slice(0, 4);
    const ok = i => !dejaJoues.has(i) && !sansAccent(Dico.mots[i]).includes(racine) && Dico.mots[i].length > 2;
    let c = this.ordre.slice(Math.floor(but * .75), Math.ceil(but * 1.25) + 2).filter(ok);
    if (!c.length) c = this.ordre.slice(0, rang - 1).reverse().filter(ok).slice(0, 5);
    return c.length ? Math.min(...c) : null;   /* rangés par fréquence : le plus courant */
  }
}
