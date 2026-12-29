const $ = id => document.getElementById(id);
const lit = (k, d) => { try { return JSON.parse(localStorage.getItem('braise.' + k)) ?? d; } catch (e) { return d; } };
const garde = (k, v) => { try { localStorage.setItem('braise.' + k, JSON.stringify(v)); } catch (e) {} };
const LETTRES = 'ABCDEFGHJKMNPQRSTUVWXYZ', RE_CODE = /^[A-HJKMNP-Z]{5}$/;
const hasard = () => [...crypto.getRandomValues(new Uint32Array(5))].map(x => LETTRES[x % LETTRES.length]).join('');
const pc = x => x.toLocaleString('fr-FR', { minimumFractionDigits: x === 100 ? 0 : 1, maximumFractionDigits: 1 }) + ' %';
const elem = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };

const TEINTES = [[0, 95, 141, 255], [25, 160, 107, 255], [47, 224, 75, 176], [71, 255, 91, 69], [88, 255, 166, 41], [100, 255, 233, 138]];
function teinte(x) {
  for (let k = 1; k < TEINTES.length; k++) if (x <= TEINTES[k][0]) {
    const a = TEINTES[k - 1], b = TEINTES[k], f = (x - a[0]) / (b[0] - a[0]);
    return `rgb(${[1, 2, 3].map(i => Math.round(a[i] + (b[i] - a[i]) * f)).join()})`;
  }
}
const dit = x => x === 100 ? 'Trouvé !' : x >= 88 ? 'Brûlant' : x >= 71 ? 'Très chaud' : x >= 47 ? 'Chaud' : x >= 28 ? 'Tiède' : x >= 8 ? 'Froid' : 'Glacé';

let monId = lit('id', null); if (!monId) garde('id', monId = Math.random().toString(36).slice(2, 11));
const THEMES = { mots: Dico, joueurs: Joueurs, clubs: Clubs };
const T = () => THEMES[S.room.theme];
let mode = 'course', theme = 'mots', S = null;
const charges = {};

/* ---------- accueil ---------- */
const codeLien = (location.hash.slice(1) || '').toUpperCase();
let invite = RE_CODE.test(codeLien) ? codeLien : null;
function accueil() {
  $('nom').value = lit('nom', '');
  $('direct').hidden = !invite; $('direct').textContent = 'Rejoindre la room ' + invite;
  const d = lit('derniere', null), ok = d && d.code !== invite && Date.now() - d.t < 864e5 / 2;
  $('reprendre').hidden = !ok; if (ok) $('reprendre').textContent = 'Reprendre la room ' + d.code;
  montre('accueil'); chaleur(0);
}
function montre(id) { if (!$(id).hidden) return; for (const s of ['accueil', 'attente', 'partie']) $(s).hidden = s !== id; scrollTo(0, 0); }
function chaleur(x) { const s = document.documentElement.style; s.setProperty('--h', x / 100); s.setProperty('--c', teinte(x)); }
function charge(t) { return charges[t] ||= THEMES[t].charge(x => $('avance').style.width = x * 100 + '%').catch(e => { delete charges[t]; throw e; }); }

function monNom() {
  const n = $('nom').value.trim().slice(0, 16);
  if (!n) { $('avis0').textContent = 'Écris ton prénom pour que les autres te reconnaissent.'; $('nom').focus(); return null; }
  garde('nom', n); $('avis0').textContent = ''; return n;
}
for (const k of ['mode', 'theme']) document.querySelectorAll(`[data-${k}]`).forEach(b => b.onclick = () => {
  if (k === 'mode') mode = b.dataset.mode; else theme = b.dataset.theme;
  document.querySelectorAll(`[data-${k}]`).forEach(x => x.setAttribute('aria-pressed', x === b));
});
$('creer').onclick = () => { const n = monNom(); if (n) entre(hasard(), n, mode, theme); };
$('seul').onclick = () => entre(hasard(), $('nom').value.trim() || 'Toi', 'coop', theme, true);
$('direct').onclick = () => { const n = monNom(); if (n) entre(invite, n); };
$('reprendre').onclick = () => { const n = monNom(); if (n) entre(lit('derniere').code, n); };
$('joindre').onclick = () => {
  const c = $('code').value.trim().toUpperCase();
  if (!RE_CODE.test(c)) { $('avis0').textContent = 'Le code fait 5 lettres.'; $('code').focus(); return; }
  const n = monNom(); if (n) entre(c, n);
};
$('code').onkeydown = e => { if (e.key === 'Enter') $('joindre').click(); };

function entre(code, nom, m, th, seul) {
  const vieux = seul ? null : lit('room.' + code, null);
  S = {
    code, seul, t0: Date.now(), room: vieux?.room || { mode: m || null, theme: th || null, manche: seul ? 1 : 0, fin: 0 },
    joueurs: vieux?.joueurs || {}, vus: {}, ordre: null, cibles: {}, dernier: null
  };
  if (S.room.mode && !S.room.theme) S.room.theme = 'mots';
  const moi = S.joueurs[monId] ||= { id: monId, v: 0, h: {}, g: [], gm: 0 };
  moi.nom = nom;
  if (!seul) {
    garde('derniere', { code, t: Date.now() }); history.replaceState(null, '', '#' + code);
    S.net = new Reseau(code, recu, (ok, nouveau) => { etatLien(); if (nouveau) dis('salut', true); });
    S.bat = setInterval(() => { dis('etat'); dessine(); }, 6000);
  }
  montre('partie'); bouge();
}
/* charge les données du thème dès qu'on le connaît (celui qui rejoint l'apprend de la room) */
function prepare() {
  const s = S, t = s.room.theme; if (!t || s.pret === t || s.charge === t) return;
  s.charge = t; $('reessai').hidden = true; $('titre-attente').textContent = 'On charge les données';
  $('dit-attente').textContent = t === 'mots' ? '4 Mo environ, seulement la première fois.' : 'Seulement la première fois.';
  charge(t).then(() => { if (S !== s) return; s.charge = null; s.pret = t; s.ordre = melange(s.code); s.cibles = {}; dessine(); })
    .catch(() => { if (S !== s) return; $('titre-attente').textContent = 'Le chargement a échoué'; $('dit-attente').textContent = 'Vérifie ta connexion.'; $('reessai').hidden = false; });
  $('reessai').onclick = () => { s.charge = null; prepare(); };
}
function melange(code) {
  let a = 2166136261; for (const c of code) a = Math.imul(a ^ c.charCodeAt(0), 16777619);
  const r = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const o = T().cibles.map((_, i) => i);
  for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; }
  return o;
}

/* ---------- état partagé : chacun est seul maître de sa fiche, tout le monde recopie ---------- */
const moi = () => S.joueurs[monId];
const cible = () => { const m = S.room.manche; if (!S.cibles[m]) S.cibles = { [m]: T().cible(T().cibles[S.ordre[(m - 1) % S.ordre.length]]) }; return S.cibles[m]; };
const fiche = (j, m) => j.h[m];
const present = j => j.id === monId || Date.now() - (S.vus[j.id] || 0) < 21000;
const liste = () => Object.values(S.joueurs);
const maFiche = () => { const j = moi(), m = S.room.manche; if (j.gm !== m) { j.gm = m; j.g = []; } return j.h[m] ||= { b: 0, n: 0, i: 0, t: 0, q: 0 }; };
function gagnant(m) { return liste().filter(j => fiche(j, m)?.t).sort((a, b) => fiche(a, m).t - fiche(b, m).t || (a.id < b.id ? -1 : 1))[0]; }
function finie(m) { return S.room.fin >= m || !!gagnant(m); }

function bouge() {   /* j'ai changé quelque chose */
  const j = moi(); j.v = Math.max(j.v + 1, Date.now()); sauve(); dis('etat'); dessine();
}
function sauve() { if (!S.seul) garde('room.' + S.code, { room: S.room, joueurs: S.joueurs }); }
function dis(t, tous) { S?.net?.envoie({ t, de: monId, room: S.room, js: tous ? liste() : [moi()] }); }

const ent = (x, max) => Number.isInteger(x) && x >= 0 && x <= max;
function propre(j) {   /* on ne fait pas confiance à ce qui arrive du réseau */
  if (!j || typeof j.id !== 'string' || j.id.length > 20 || !/^[a-z0-9]+$/.test(j.id) || !ent(j.v, 9e15) || typeof j.nom !== 'string') return null;
  const h = {};
  for (const [m, f] of Object.entries(j.h || {})) if (/^\d{1,4}$/.test(m) && f && f.b >= 0 && f.b <= 100 && ent(f.n, 1e5) && ent(f.i, 1e4) && ent(f.t, 9e15)) h[m] = { b: f.b, n: f.n, i: f.i, t: f.t, q: f.q ? 1 : 0 };
  const g = Array.isArray(j.g) ? j.g.filter(x => ent(x, 2e5)).slice(0, 2000) : [];
  return { id: j.id, v: j.v, nom: j.nom.slice(0, 16) || '?', h, g, gm: ent(j.gm, 9999) ? j.gm : 0 };
}
function recu(m) {
  if (!S || !m || typeof m.de !== 'string') return;
  const avant = S.room.manche, inconnu = !S.vus[m.de];
  S.vus[m.de] = Date.now();
  const r = m.room || {};
  if (['course', 'coop'].includes(r.mode)) S.room.mode = S.room.mode && S.room.mode < r.mode ? S.room.mode : r.mode;
  const th = THEMES[r.theme] ? r.theme : r.mode ? 'mots' : null;
  if (th) S.room.theme = S.room.theme && S.room.theme < th ? S.room.theme : th;
  if (ent(r.manche, 9999)) S.room.manche = Math.max(S.room.manche, r.manche);
  if (ent(r.fin, 9999)) S.room.fin = Math.max(S.room.fin, r.fin);
  for (const x of (Array.isArray(m.js) ? m.js : []).slice(0, 40)) {
    const j = propre(x); if (!j) continue;
    const a = S.joueurs[j.id]; if (!a || j.v > a.v) S.joueurs[j.id] = j;
  }
  if (S.room.manche !== avant) { S.dernier = null; $('mot').value = ''; suggere(); $('avis').textContent = ''; }
  if (m.t === 'salut') setTimeout(() => dis('etat', true), Math.random() * 300);
  sauve(); toutLeMonde(); dessine();
}
function toutLeMonde() {   /* course : si tous les présents ont abandonné, la manche s'arrête */
  const m = S.room.manche; if (!m || finie(m) || S.room.mode !== 'course') return;
  if (liste().filter(present).every(j => fiche(j, m)?.q)) { S.room.fin = m; sauve(); dis('etat'); }
}

/* ---------- jouer ---------- */
const ART = { mot: 'ce mot', joueur: 'ce joueur', club: 'ce club' };
function essaisVisibles() {
  const m = S.room.manche, l = [];
  for (const j of liste()) if ((j.id === monId || S.room.mode === 'coop') && j.gm === m) for (const x of j.g) if (x >> 1 < T().noms.length) l.push({ i: x >> 1, indice: x & 1, j });
  return l;
}
$('form').onsubmit = e => {
  e.preventDefault();
  const t = $('mot').value.trim(); if (!t || !S.pret || finie(S.room.manche)) return;
  const i = choisi >= 0 ? propos[choisi] : T().cherche(t);
  if (i === undefined) {
    $('avis').textContent = propos.length ? 'Choisis dans la liste.' : T() === Dico ? `« ${t} » n’est pas dans mon dictionnaire.` : `Je ne connais pas « ${t} ».`;
    if (!propos.length) $('mot').select(); return;
  }
  tente(i);
};
function tente(i) { $('mot').value = ''; suggere(); joue(i, 0); $('mot').focus(); }

/* suggestions pendant la frappe (joueurs et clubs) */
let propos = [], choisi = -1;
function suggere() {
  const t = $('mot').value; propos = S?.pret && T().suggere ? T().suggere(t) : []; choisi = -1;
  $('liste').hidden = !propos.length; $('mot').setAttribute('aria-expanded', propos.length > 0);
  $('liste').replaceChildren(...propos.map((i, k) => {
    const li = elem('li'); li.id = 'p' + k; li.setAttribute('role', 'option'); li.append(elem('b', '', T().noms[i]), elem('span', '', T().precise(i)));
    li.onpointerdown = e => e.preventDefault();   /* garde le clavier ouvert */
    li.onclick = () => tente(i); return li;
  }));
  $('mot').removeAttribute('aria-activedescendant');
}
$('mot').oninput = () => { $('avis').textContent = ''; suggere(); };
$('mot').onkeydown = e => {
  if (e.key === 'Escape') { propos = []; $('liste').hidden = true; choisi = -1; }
  if (!propos.length || !['ArrowDown', 'ArrowUp'].includes(e.key)) return;
  e.preventDefault(); choisi = (choisi + (e.key === 'ArrowDown' ? 1 : propos.length + (choisi < 0 ? 1 : 0) - 1)) % propos.length;
  [...$('liste').children].forEach((li, k) => li.setAttribute('aria-selected', k === choisi)); $('mot').setAttribute('aria-activedescendant', 'p' + choisi);
};
function joue(i, indice) {
  const c = cible(), f = maFiche(), s = c.score(i), deja = essaisVisibles().find(x => x.i === i);
  S.dernier = { i, s };
  if (deja) { $('avis').textContent = deja.j.id === monId ? 'Tu l’as déjà proposé.' : `${deja.j.nom} l’a déjà proposé.`; dessine(); return; }
  $('avis').textContent = indice ? `Indice : ${ART[T().un]} est plus proche que tes essais.` : '';
  moi().g.push(i * 2 + indice); f.n += indice ? 0 : 1; f.i += indice; if (!indice || S.room.mode === 'coop') f.b = Math.max(f.b, s);
  if (s === 100) f.t = Date.now();
  bouge();
}
$('indice').onclick = () => {
  const c = cible(), l = essaisVisibles(), r = Math.min(1e6, ...l.map(x => c.rang(x.i)));
  const i = c.indice(r, new Set(l.map(x => x.i)), T().loin, c.racine);
  if (i === null) $('avis').textContent = 'Plus d’indice : tu y es presque.'; else joue(i, 1);
};
let arme = 0;
$('abandon').onclick = () => {
  if (Date.now() - arme > 4000) { arme = Date.now(); dessine(); setTimeout(() => S && dessine(), 4100); return; }
  arme = 0;
  if (S.room.mode === 'coop') S.room.fin = Math.max(S.room.fin, S.room.manche); else { maFiche().q = 1; toutLeMonde(); }
  bouge();
};
$('lancer').onclick = () => { S.room.manche = Math.max(1, S.room.manche); bouge(); $('mot').focus(); };
$('suivant').onclick = () => { if (!finie(S.room.manche)) return; S.room.manche++; S.dernier = null; $('avis').textContent = ''; bouge(); scrollTo(0, 0); $('mot').focus(); };
$('quitter').onclick = () => {
  if (!S.seul && S.room.manche && !confirm('Quitter la room ? Tu pourras revenir avec le même code.')) return;
  clearInterval(S.bat); S.net?.ferme(); invite = null; S = null; history.replaceState(null, '', location.pathname + location.search); accueil();
};
async function partage() {
  const url = location.origin + location.pathname + '#' + S.code, text = `Rejoins ma room Braise, code ${S.code}`;
  try { if (navigator.share) { await navigator.share({ title: 'Braise', text, url }); return; } } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(url); $('lien-etat').textContent = 'Lien copié'; setTimeout(etatLien, 1800); } catch (e) { prompt('Copie ce lien :', url); }
}
$('partager').onclick = $('puce').onclick = partage;

function points() {
  const p = {}; liste().forEach(j => p[j.id] = 0);
  for (let m = 1; m <= S.room.manche; m++) if (finie(m)) {
    const g = gagnant(m); if (g) p[g.id] += Math.max(1, 3 - fiche(g, m).i);
    const s = liste().filter(j => j !== g && fiche(j, m)?.n && !fiche(j, m).q).sort((a, b) => fiche(b, m).b - fiche(a, m).b || (a.id < b.id ? -1 : 1))[0];
    if (s) p[s.id] += 1;
  }
  return p;
}

/* ---------- affichage ---------- */
function etatLien() { if (!S) return; const ok = S.net?.connecte(), e = $('lien-etat'); e.hidden = !!S.seul; e.className = ok ? 'ok' : ''; e.textContent = ok ? 'En ligne' : 'Connexion…'; }
function dessine() {
  if (!S) return; etatLien(); prepare();
  const m = S.room.manche;
  if (m && S.pret !== S.room.theme) { montre('attente'); return; }
  montre('partie');
  const fini = m > 0 && finie(m);
  $('puce').hidden = !!S.seul || !m; $('puce').textContent = S.code;
  $('salon').hidden = m > 0; $('jeu').hidden = !m || fini; $('fin').hidden = !fini;
  if (!m) salon(); else if (fini) fin(m); else jeu(m);
}
const DIT = { mots: 'Un mot à trouver', joueurs: 'Un joueur de foot à trouver', clubs: 'Un club de foot à trouver' };
function salon() {
  const g = liste().sort((a, b) => a.id === monId ? -1 : b.id === monId ? 1 : a.nom.localeCompare(b.nom));
  $('grandcode').textContent = S.code;
  $('dit-mode').textContent = S.room.mode === 'course' ? DIT[S.room.theme] + ', en course : le premier qui trouve gagne.' : S.room.mode === 'coop' ? DIT[S.room.theme] + ', en coop : tous les essais sont partagés.'
    : Date.now() - S.t0 > 9000 ? 'Personne ne répond. Vérifie le code, ou attends que quelqu’un ouvre la room.' : 'On cherche la room…';
  $('lancer').hidden = !S.room.mode; chaleur(6);
  $('gens').replaceChildren(...g.map(j => { const li = elem('li', present(j) ? '' : 'absent'); li.append(elem('span', '', j.nom), elem('em', '', j.id === monId ? 'toi' : present(j) ? '' : 'absent')); return li; }));
}
function jeu(m) {
  const c = cible(), coop = S.room.mode === 'coop', l = essaisVisibles(), best = Math.max(0, ...l.map(x => c.score(x.i))), q = fiche(moi(), m)?.q;
  chaleur(best); $('mot').placeholder = 'Propose un ' + T().un; $('mot').setAttribute('aria-label', 'Propose un ' + T().un);
  $('bande').hidden = !!S.seul;
  $('bande').replaceChildren(...liste().filter(j => present(j) || fiche(j, m)).sort((a, b) => (fiche(b, m)?.b || 0) - (fiche(a, m)?.b || 0)).map(j => {
    const f = fiche(j, m), d = elem('div', present(j) ? '' : 'absent'), b = elem('b', '', f?.q ? 'Abandon' : f?.b ? pc(f.b) : '–');
    if (f?.b && !f.q) b.style.color = teinte(f.b); d.append(b, elem('span', '', j.id === monId ? 'Toi' : j.nom)); return d;
  }));
  $('form').hidden = $('indice').hidden = !!q; $('abandon').hidden = !!q;
  if (q) $('avis').textContent = 'Tu as abandonné. On attend que les autres trouvent.';
  $('indice').textContent = coop ? 'Un indice' : 'Un indice (−1 pt)';
  $('abandon').textContent = Date.now() - arme < 4000 ? 'Appuie encore pour confirmer' : coop ? 'Voir la réponse' : 'J’abandonne';
  const d = S.dernier; $('dernier').hidden = !d;
  if (d) {
    const [a, b, e] = $('dernier').children, r = c.rang(d.i); a.textContent = T().noms[d.i]; b.textContent = pc(d.s); b.style.color = teinte(d.s);
    e.textContent = dit(d.s) + (r <= T().loin * 1.7 ? ` · ${r}${r === 1 ? 'er' : 'e'} ${T().un} le plus proche` : '');
  }
  essais($('essais'), l, c, coop && !S.seul);
}
function essais(ul, l, c, noms) {
  const vu = new Set(), t = l.filter(x => !vu.has(x.i) && vu.add(x.i)).map(x => ({ ...x, s: c.score(x.i) })).sort((a, b) => b.s - a.s).slice(0, 200);
  ul.replaceChildren(...t.map(x => {
    const li = elem('li', S.dernier?.i === x.i ? 'neuf' : ''), w = elem('span', 'm', T().noms[x.i]), p = elem('span', 'p', pc(x.s)), j = elem('span', 'j'), b = elem('i');
    if (x.indice || noms) w.append(elem('small', '', x.indice ? 'indice' : x.j.id === monId ? 'toi' : x.j.nom));
    p.style.color = b.style.background = teinte(x.s); b.style.width = Math.max(1.5, x.s) + '%'; j.append(b); li.append(w, p, j); return li;
  }));
}
function fin(m) {
  const c = cible(), g = gagnant(m), coop = S.room.mode === 'coop'; chaleur(g ? 100 : 30);
  if (document.activeElement === $('mot')) $('mot').blur();
  propos = []; $('liste').hidden = true;
  $('titrefin').textContent = T().titre; $('motfin').textContent = T().noms[c.i]; $('fichefin').textContent = T().fiche ? T().fiche(c.i) : ''; $('fichefin').hidden = !T().fiche;
  $('suivant').textContent = { mot: 'Mot', joueur: 'Joueur', club: 'Club' }[T().un] + ' suivant'; $('titre-voisins').textContent = `Les ${T().un}s les plus proches`;
  $('quifin').textContent = !g ? 'Personne ne l’a trouvé' : g.id === monId ? 'Tu l’as trouvé !' : `${g.nom} l’a trouvé !`;
  const tot = liste().reduce((s, j) => s + (fiche(j, m)?.n || 0), 0), ind = liste().reduce((s, j) => s + (fiche(j, m)?.i || 0), 0), f = g && fiche(g, m);
  const pl = (n, x) => `${n} ${x}${n > 1 ? 's' : ''}`;
  $('detailfin').textContent = coop ? `${pl(tot, 'essai')}, ${pl(ind, 'indice')}` : f ? `En ${pl(f.n, 'essai')}, avec ${pl(f.i, 'indice')}` : '';
  $('titre-class').hidden = $('classement').hidden = coop;
  if (!coop) {
    const p = points();
    $('classement').replaceChildren(...liste().sort((a, b) => p[b.id] - p[a.id] || a.nom.localeCompare(b.nom)).map(j => {
      const li = elem('li', present(j) ? '' : 'absent'), h = fiche(j, m); li.append(elem('span', '', j.id === monId ? 'Toi' : j.nom), elem('span', '', pl(p[j.id], 'pt')));
      if (h?.b) li.lastChild.prepend(elem('em', '', pc(h.b) + '   ')); return li;
    }));
  }
  $('voisins').replaceChildren(...c.ordre.filter(i => i < T().montre).slice(0, 14).map(i => elem('span', '', T().noms[i])));
  $('titre-essais').textContent = coop && !S.seul ? 'Vos essais' : 'Tes essais';
  essais($('essaisfin'), essaisVisibles(), c, coop && !S.seul);
}

/* iOS coupe les connexions en arrière-plan : on se reconnecte au retour */
let cache = 0;
document.addEventListener('visibilitychange', () => { if (document.hidden) cache = Date.now(); else if (S?.net && Date.now() - cache > 4000) { S.net.reveille(); dessine(); } });
addEventListener('online', () => S?.net?.reveille());
addEventListener('hashchange', () => { const c = location.hash.slice(1).toUpperCase(); if (RE_CODE.test(c) && c !== S?.code) location.reload(); });
accueil();
