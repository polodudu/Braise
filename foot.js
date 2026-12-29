/* Thèmes foot : joueurs et clubs, avec suggestions pendant la frappe */
const POSTES = ['gardien', 'défenseur central', 'arrière droit', 'arrière gauche', 'milieu défensif', 'milieu central', 'milieu offensif', 'milieu gauche', 'milieu droit', 'ailier gauche', 'ailier droit', 'deuxième attaquant', 'avant-centre'];
const LIGNE = [0, 1, 1, 1, 2, 2, 2, 2, 2, 3, 3, 3, 3], VOISINS = new Set(['2,3', '4,5', '5,6', '6,11', '7,9', '8,10', '9,10', '11,12']);
const plat = s => sansAccent(s.toLowerCase().replace(/[øöœ]/g, 'o').replace(/ł/g, 'l').replace(/đ/g, 'd').replace(/ı/g, 'i').replace(/ß/g, 'ss').replace(/æ/g, 'ae').replace(/ð/g, 'd').replace(/þ/g, 'th')).replace(/['’.]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/* à une faute près (deux pour un nom long) entre q et le début de m */
function presque(q, m) {
  const n = q.length; if (n < 4 || m[0] !== q[0]) return false;
  let a = Array.from({ length: n + 3 }, (_, i) => i), haut = m.slice(0, n + 1);
  for (let i = 1; i <= n; i++) {
    const b = [i];
    for (let j = 1; j <= haut.length; j++) b[j] = Math.min(a[j] + 1, b[j - 1] + 1, a[j - 1] + (q[i - 1] !== haut[j - 1]));
    a = b;
  }
  return Math.min(...a.slice(0, haut.length + 1)) <= (n > 7 ? 2 : 1);
}
const Recherche = {
  indexe(textes) { this.cles = textes.map(plat); this.jetons = this.cles.map(c => c.split(' ')); },
  suggere(t, max = 5) {
    const q = plat(t); if (q.length < 2) return [];
    const mots = q.split(' ');
    const passe = test => {
      const debut = [], reste = [];
      for (let i = 0; i < this.cles.length; i++) {   /* rangés du plus connu au moins connu */
        if (!mots.every(x => this.jetons[i].some(y => test(x, y)))) continue;
        (this.cles[i] === q ? debut : reste).push(i); if (reste.length >= max * 4) break;
      }
      for (let i = 0; i < this.cles.length && debut.length < max; i++) if (this.cles[i] === q && !debut.includes(i)) debut.push(i);
      return [...debut, ...reste].slice(0, max);
    };
    const r = passe((x, y) => y.startsWith(x)); return r.length ? r : passe((x, y) => y.startsWith(x) || presque(x, y));
  },
  cherche(t) {   /* Entrée sans choisir : seulement si c'est sans ambiguïté */
    const q = plat(t), r = this.suggere(t); if (r.length === 1) return r[0];
    const e = r.filter(i => this.cles[i] === q); return e.length === 1 ? e[0] : undefined;
  }
};
const json = async u => JSON.parse(new TextDecoder().decode(await prend(u)));

const Joueurs = {
  ...Recherche, un: 'joueur', titre: 'Le joueur était', loin: 300, montre: 6000,
  async charge() {
    const d = await json('joueurs-1.json'); this.d = d; this.j = d.joueurs; this.noms = this.j.map(x => x[0]);
    this.indexe(this.noms); this.cibles = d.secrets.map(i => [i]);
    this.total = this.j.map(([, , , , p]) => { let s = 0; for (let k = 3; k < p.length; k += 4) s += p[k]; return s + 1; });
  },
  parPays(i) { const r = {}, p = this.j[i][4]; let s = 0; for (let k = 0; k < p.length; k += 4) { const c = this.d.cp[p[k]]; if (c !== undefined) { r[c] = (r[c] || 0) + p[k + 3]; s += p[k + 3]; } } for (const c in r) r[c] /= s; return r; },
  cible(formes) {
    const a = formes[0], [, an, na, po, pa] = this.j[a], ta = this.total[a], ici = new Map(), s = new Float32Array(this.j.length), lp = this.parPays(a);
    for (let k = 0; k < pa.length; k += 4) ici.set(pa[k], k);
    for (let b = 0; b < s.length; b++) {
      const [, bn, nb, pb, p] = this.j[b], tb = this.total[b]; let club = 0, ens = 0, ligue = 0;
      for (let k = 0; k < p.length; k += 4) {
        const i = ici.get(p[k]); if (i === undefined) continue;
        club += Math.sqrt(p[k + 3] / tb * pa[i + 3] / ta);
        const e = p[k + 1] - pa[i + 1]; let m = Math.abs(e) > 30 ? 0 : e >= 0 ? p[k + 2] & (pa[i + 2] >>> e) : (p[k + 2] >>> -e) & pa[i + 2];
        while (m) { ens++; m &= m - 1; }
      }
      const q = this.parPays(b); for (const c in q) if (lp[c]) ligue += Math.sqrt(q[c] * lp[c]);
      const nat = na[0] === nb[0] ? 1 : na.some(x => nb.includes(x)) ? .45 : 0;
      const poste = po < 0 || pb < 0 ? 0 : po === pb ? 1 : VOISINS.has(Math.min(po, pb) + ',' + Math.max(po, pb)) ? .75 : LIGNE[po] === LIGNE[pb] ? .5 : 0;
      s[b] = .27 * club + .2 * Math.min(1, ens / 4) + .13 * ligue + .15 * nat + .13 * poste + .12 * (an && bn ? Math.max(0, 1 - Math.abs(an - bn) / 14) : 0);
    }
    return new Proximite(formes, s, null, [[4000, 25], [1000, 42], [200, 58], [50, 72], [10, 87], [1, 97]]);
  },
  precise(i) { const [, an, na, po] = this.j[i]; return [na.map(x => this.d.pays[x])[0], POSTES[po], an || null].filter(Boolean).join(', '); },
  fiche(i) {
    const [, an, na, po, p] = this.j[i], c = []; for (let k = 0; k < p.length; k += 4) c.push([p[k + 3], k, this.d.clubs[p[k]]]);
    const vus = c.sort((x, y) => y[0] - x[0]).slice(0, 6).sort((x, y) => x[1] - y[1]).map(x => x[2]);
    const t = [na.map(x => this.d.pays[x]).join(' et '), POSTES[po], an ? 'né en ' + an : null].filter(Boolean).join(', ');
    return t + '. Passé par ' + vus.join(', ') + '.';
  }
};

const Clubs = {
  ...Recherche, un: 'club', titre: 'Le club était', loin: 60, montre: 400,
  async charge() {
    const d = await json('clubs-1.json'); this.d = d; this.noms = d.clubs.map(c => c[0]);
    this.indexe(d.clubs.map(c => c[0] + ' ' + c[2])); this.nus = this.noms.map(plat);
    this.sim = Uint8Array.from(atob(d.sim), c => c.charCodeAt(0)); this.cibles = Array.from({ length: d.secrets }, (_, i) => [i]);
  },
  cherche(t) { const q = plat(t), i = this.nus.indexOf(q); if (i >= 0) return i; const r = this.suggere(t), e = r.filter(k => this.jetons[k].includes(q) && q.length < 5); return r.length === 1 ? r[0] : e.length === 1 ? e[0] : undefined; },
  cible(formes) {
    const n = this.noms.length;
    return new Proximite(formes, Float32Array.from(this.sim.subarray(formes[0] * n, (formes[0] + 1) * n)), null, [[120, 22], [60, 38], [25, 58], [10, 75], [4, 87], [1, 97]]);
  },
  precise(i) { return this.d.pays[this.d.clubs[i][1]]; },
  fiche(i) { return this.precise(i) + '.'; }
};
