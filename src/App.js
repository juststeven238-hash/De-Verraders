import { useState, useEffect, useRef, useCallback } from "react";

// ─── Firebase ─────────────────────────────────────────────────────────────────
import { initializeApp } from "firebase/app";
import { getDatabase, ref, set, get, onValue, off, update } from "firebase/database";

const firebaseConfig = {
  apiKey: "AIzaSyBHn-W2sEAsK9iTDlNgswLK9Kr3j-8-2cU",
  authDomain: "jachtseizoenscharne.firebaseapp.com",
  databaseURL: "https://jachtseizoenscharne-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "jachtseizoenscharne",
  storageBucket: "jachtseizoenscharne.firebasestorage.app",
  messagingSenderId: "812677624468",
  appId: "1:812677624468:web:02045c4871cc5b5051fa81",
};
const fbApp = initializeApp(firebaseConfig);
const db = getDatabase(fbApp);
const gameRef = code => ref(db, `verraders/${code}`);
const readGame = async code => { const s = await get(gameRef(code)); return s.exists() ? s.val() : null; };
const writeGame = async (code, data) => set(gameRef(code), data);
const updateGame = async (code, data) => update(gameRef(code), data);
const subscribeGame = (code, cb) => { const r = gameRef(code); onValue(r, s => cb(s.exists() ? s.val() : null)); return () => off(r); };

// ─── Utils ────────────────────────────────────────────────────────────────────
const randCode = () => Math.random().toString(36).substring(2, 7).toUpperCase();
const LS_KEY = "verraders_session";
const saveSession = d => { try { localStorage.setItem(LS_KEY, JSON.stringify(d)); } catch {} };
const loadSession = () => { try { const s = localStorage.getItem(LS_KEY); return s ? JSON.parse(s) : null; } catch { return null; } };
const clearSession = () => { try { localStorage.removeItem(LS_KEY); } catch {} };
const euro = n => `€${Number(n).toLocaleString("nl-NL")}`;

// ─── Kleuren ──────────────────────────────────────────────────────────────────
const C = {
  bg: "#08080f",
  cardTrouw: "rgba(30,60,120,.15)",
  cardVerrader: "rgba(120,20,20,.15)",
  card: "rgba(255,255,255,.05)",
  border: "rgba(255,255,255,.09)",
  borderBlue: "rgba(80,140,255,.35)",
  borderRed: "rgba(200,60,60,.4)",
  borderGold: "rgba(212,175,55,.35)",
  borderGreen: "rgba(46,204,113,.35)",
  blue: "#5080ff", blueLight: "#88aaff",
  red: "#c03030", redLight: "#e06060",
  gold: "#d4af37", goldLight: "#f0d060",
  green: "#2ecc71", text: "#ddd8f0", muted: "#5a5570", faint: "#141420",
};

const DEFAULT_MISSIES = [
  { titel: "De Brug", beschrijving: "Het team moet gezamenlijk een brug bouwen van spaghetti en marshmallows die een gewicht kan dragen. Elke 100 gram = €100.", maxBedrag: 500 },
  { titel: "Blinde Leider", beschrijving: "Eén speler is geblinddoekt en moet met mondelinge aanwijzingen van het team een parcours afleggen. Per checkpoint €150.", maxBedrag: 600 },
  { titel: "Geheime Code", beschrijving: "Het team krijgt een reeks aanwijzingen om een code te kraken. Per correct gekrakt cijfer €200.", maxBedrag: 800 },
  { titel: "Stilteproef", beschrijving: "Het team moet 5 minuten lang een taak uitvoeren zonder te praten. Elke seconde dat niemand spreekt telt. Max €500.", maxBedrag: 500 },
  { titel: "Collectief Geheugen", beschrijving: "20 voorwerpen, 2 minuten kijken, 5 verdwijnen. Per correct geraden voorwerp €100.", maxBedrag: 500 },
  { titel: "Vertrouwensval", beschrijving: "Eén speler valt achterover, het team vangt op. Per geslaagde val €100. Maar wie weigert te vangen?", maxBedrag: 400 },
  { titel: "Stemmenspel", beschrijving: "Het team moet unaniem een antwoord geven op 5 vragen. Per unanime correcte vraag €200.", maxBedrag: 1000 },
  { titel: "De Kluis", beschrijving: "5 aanwijzingen, 1 code. Stop vroeg voor meer geld: na 1 aanwijzing €1000, na 5 slechts €200.", maxBedrag: 1000 },
];

export default function App() {
  // ─── State ──────────────────────────────────────────────────────────────────
  const [screen, setScreen] = useState("home");
  const [name, setName] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [game, setGame] = useState(null);
  const [myId] = useState(() => loadSession()?.myId || Math.random().toString(36).slice(2));
  const [isHost, setIsHost] = useState(false);
  const [err, setErr] = useState("");
  const [restoring, setRestoring] = useState(true);
  const [tab, setTab] = useState("spelers");

  // create
  const [createOpen, setCreateOpen] = useState(true);
  const [aantalVerraders, setAantalVerraders] = useState(2);
  const [manualName, setManualName] = useState("");

  // missies
  const [newMissie, setNewMissie] = useState({ titel: "", beschrijving: "", maxBedrag: "" });
  const [showDefaultMissies, setShowDefaultMissies] = useState(false);
  const [verdiendeInput, setVerdiendeInput] = useState({});
  const [potInput, setPotInput] = useState("");

  // nachtronde (verraders)
  const [nachtStem, setNachtStem] = useState(null);

  // dagronde stemmen
  const [dagStem, setDagStem] = useState(null);
  const [dagStemIngediend, setDagStemIngediend] = useState(false);

  // gesloten party: naam kiezen voor stemmen
  const [gekozenNaam, setGekozenNaam] = useState(null); // { id, name }
  const [naamGekozen, setNaamGekozen] = useState(false);

  // schilden/dolken uitdelen
  const [showBeloningen, setShowBeloningen] = useState(false);

  // rol reveal
  const [rolShown, setRolShown] = useState(false);

  // fullscreen overlay
  const [overlay, setOverlay] = useState(null);
  const [overlayData, setOverlayData] = useState(null);

  const unsubRef = useRef(null);
  const codeRef = useRef(null);
  const prevGameRef = useRef(null);

  const subscribe = useCallback((code) => {
    if (unsubRef.current) unsubRef.current();
    codeRef.current = code;
    unsubRef.current = subscribeGame(code, g => {
      if (g) { setGame(prev => { prevGameRef.current = prev; return g; }); }
    });
  }, []);

  // Watch for game start → show rol
  useEffect(() => {
    if (!game || isHost) return;
    const prev = prevGameRef.current;
    if (game.status === "playing" && prev?.status === "lobby") setRolShown(true);
  }, [game, isHost]);

  // Watch for nacht reveal directed at me
  useEffect(() => {
    if (!game || isHost) return;
    const me = game.members?.[myId];
    const prev = prevGameRef.current?.members?.[myId];
    if (!me || !prev) return;
    if (me.geëlimineerd && !prev.geëlimineerd) {
      setOverlay("geëlimineerd");
    }
    if (me.verbannen && !prev.verbannen) {
      setOverlay("verbannen");
    }
  }, [game, myId, isHost]);

  // Restore session
  useEffect(() => {
    async function restore() {
      const s = loadSession();
      if (!s) { setRestoring(false); return; }
      const g = await readGame(s.code);
      if (!g) { clearSession(); setRestoring(false); return; }
      if (!s.isHost && !g.members?.[s.myId]) { clearSession(); setRestoring(false); return; }
      setName(s.name); setIsHost(s.isHost); setGame(g);
      subscribe(s.code);
      setTab(s.isHost ? "spelers" : "overzicht");
      setScreen("game");
      setRestoring(false);
    }
    restore();
  }, []); // eslint-disable-line

  useEffect(() => () => { if (unsubRef.current) unsubRef.current(); }, []);

  // ─── Acties ───────────────────────────────────────────────────────────────
  async function createGame() {
    if (!name.trim()) return setErr("Voer een naam in");
    const code = randCode();
    const g = {
      code, pot: 0, status: "lobby", open: createOpen,
      aantalVerraders, members: {}, host: myId, hostName: name.trim(),
      ronde: 0, fase: null, // "nacht" | "dag"
      missies: {}, nachtStemmen: {}, dagStemmen: {},
      nachtelimResult: null, verbannResult: null,
      createdAt: Date.now(),
    };
    await writeGame(code, g);
    setGame(g); setIsHost(true); setErr("");
    saveSession({ code, myId, name: name.trim(), isHost: true });
    subscribe(code); setTab("spelers"); setScreen("game");
  }

  async function joinGame() {
    if (!name.trim()) return setErr("Voer een naam in");
    const code = joinCode.trim().toUpperCase();
    if (!code) return setErr("Voer een code in");
    const g = await readGame(code);
    if (!g) return setErr("Spel niet gevonden");
    if (!g.open) return setErr("Deze party is gesloten");
    if (g.status !== "lobby") return setErr("Het spel is al begonnen");
    const updated = { ...g, members: { ...g.members, [myId]: { name: name.trim(), rol: null, geëlimineerd: false, verbannen: false } } };
    await writeGame(code, updated);
    setGame(updated); setIsHost(false); setErr("");
    saveSession({ code, myId, name: name.trim(), isHost: false });
    subscribe(code); setTab("overzicht"); setScreen("game");
  }

  async function addManualPlayer() {
    if (!manualName.trim()) return;
    const g = await readGame(codeRef.current);
    const id = `p_${Date.now()}`;
    const members = { ...g.members, [id]: { name: manualName.trim(), rol: null, geëlimineerd: false, verbannen: false } };
    await updateGame(codeRef.current, { members });
    setManualName("");
  }

  async function removeManualPlayer(id) {
    const g = await readGame(codeRef.current);
    const members = { ...g.members }; delete members[id];
    await updateGame(codeRef.current, { members });
  }

  async function startGame() {
    const g = await readGame(codeRef.current);
    const mList = Object.values(g.members || {});
    if (mList.length < 2) return setErr("Voeg minstens 2 spelers toe!");
    if (g.aantalVerraders >= mList.length) return setErr("Meer verraders dan spelers!");
    // Wijs rollen toe
    const ids = Object.keys(g.members);
    const shuffled = [...ids].sort(() => Math.random() - 0.5);
    const verraderIds = shuffled.slice(0, g.aantalVerraders);
    const members = {};
    ids.forEach(id => {
      members[id] = { ...g.members[id], rol: verraderIds.includes(id) ? "verrader" : "trouwe" };
    });
    await updateGame(codeRef.current, { members, status: "playing", ronde: 1, fase: "dag" });
    setErr("");
  }

  async function updatePot() {
    if (!potInput) return;
    await updateGame(codeRef.current, { pot: Number(potInput) }); setPotInput("");
  }

  // ─── Missies ──────────────────────────────────────────────────────────────
  async function addMissie(m) {
    const g = await readGame(codeRef.current);
    const id = `m_${Date.now()}`;
    const missies = { ...(g.missies || {}), [id]: { ...m, id, status: "open", verdiend: null } };
    await updateGame(codeRef.current, { missies });
    setNewMissie({ titel: "", beschrijving: "", maxBedrag: "" }); setShowDefaultMissies(false);
  }

  async function saveVerdiend(missieId) {
    const bedrag = Number(verdiendeInput[missieId] || 0);
    const g = await readGame(codeRef.current);
    await updateGame(codeRef.current, { [`missies/${missieId}/verdiend`]: bedrag, [`missies/${missieId}/status`]: "klaar", pot: (g.pot || 0) + bedrag });
    setVerdiendeInput(v => ({ ...v, [missieId]: "" }));
  }

  async function deleteMissie(id) {
    const g = await readGame(codeRef.current);
    const missies = { ...(g.missies || {}) }; delete missies[id];
    await updateGame(codeRef.current, { missies });
  }

  // ─── Rondes ──────────────────────────────────────────────────────────────
  async function startNacht() {
    await updateGame(codeRef.current, { fase: "nacht", nachtStemmen: {} });
  }

  async function startDag() {
    await updateGame(codeRef.current, { fase: "dag", dagStemmen: {}, verbannResult: null });
    setDagStem(null); setDagStemIngediend(false);
  }

  async function volgendeRonde() {
    const g = await readGame(codeRef.current);
    await updateGame(codeRef.current, { ronde: (g.ronde || 1) + 1, fase: "dag", nachtStemmen: {}, dagStemmen: {}, nachtelimResult: null, verbannResult: null });
    setDagStem(null); setDagStemIngediend(false); setNachtStem(null);
    setGekozenNaam(null); setNaamGekozen(false);
  }

  // ─── Nacht: verraders stemmen ─────────────────────────────────────────────
  async function stuurNachtStem(targetId) {
    await updateGame(codeRef.current, { [`nachtStemmen/${myId}`]: targetId });
    setNachtStem(targetId);
  }

  async function verwerkNachtStemmen() {
    const g = await readGame(codeRef.current);
    const stemmen = g.nachtStemmen || {};
    const count = {};
    Object.values(stemmen).forEach(t => { count[t] = (count[t] || 0) + 1; });
    const slachtofferId = Object.entries(count).sort((a, b) => b[1] - a[1])[0]?.[0];
    if (!slachtofferId) return setErr("Geen stemmen uitgebracht");
    const slachtoffer = g.members[slachtofferId];
    const naam = slachtoffer?.name;
    // Check schild
    if (slachtoffer?.schild) {
      // Shield blocks the murder
      const members = { ...g.members, [slachtofferId]: { ...slachtoffer, schild: false } };
      await updateGame(codeRef.current, { members, nachtelimResult: { id: slachtofferId, naam, rol: slachtoffer?.rol, geblokkeerd: true }, fase: "nacht_result" });
    } else {
      const members = { ...g.members, [slachtofferId]: { ...slachtoffer, geëlimineerd: true } };
      await updateGame(codeRef.current, { members, nachtelimResult: { id: slachtofferId, naam, rol: slachtoffer?.rol, geblokkeerd: false }, fase: "nacht_result" });
    }
  }

  // Gesloten party: verraders stemmen via naamkeuze
  async function stuurNachtStemGesloten(targetId) {
    const g = await readGame(codeRef.current);
    // In gesloten party stemmen via gekozenNaam (verrader-ID = hun naam-ID)
    const stemId = gekozenNaam?.id || myId;
    await updateGame(codeRef.current, { [`nachtStemmen/${stemId}`]: targetId });
    setNachtStem(targetId);
  }

  // Gesloten party: dagStem via gekozen naam
  async function stuurDagStemGesloten(targetId) {
    if (dagStemIngediend) return;
    const stemId = gekozenNaam?.id || myId;
    await updateGame(codeRef.current, { [`dagStemmen/${stemId}`]: targetId });
    setDagStem(targetId); setDagStemIngediend(true);
  }

  async function stuurDagStem(targetId) {
    if (dagStemIngediend) return;
    await updateGame(codeRef.current, { [`dagStemmen/${myId}`]: targetId });
    setDagStem(targetId); setDagStemIngediend(true);
  }

  async function verwerkDagStemmen() {
    const g = await readGame(codeRef.current);
    const stemmen = g.dagStemmen || {};
    const count = {};
    // Dolk: stem telt dubbel
    Object.entries(stemmen).forEach(([stemmerId, targetId]) => {
      const stemmer = g.members[stemmerId];
      const gewicht = stemmer?.dolk ? 2 : 1;
      count[targetId] = (count[targetId] || 0) + gewicht;
    });
    const verbannenId = Object.entries(count).sort((a, b) => b[1] - a[1])[0]?.[0];
    if (!verbannenId) return setErr("Geen stemmen uitgebracht");
    const naam = g.members[verbannenId]?.name;
    const rol = g.members[verbannenId]?.rol;
    // Verwijder dolk na gebruik
    const members = { ...g.members, [verbannenId]: { ...g.members[verbannenId], verbannen: true } };
    Object.keys(members).forEach(k => { if (members[k].dolk) members[k] = { ...members[k], dolk: false }; });
    await updateGame(codeRef.current, { members, verbannResult: { id: verbannenId, naam, rol }, fase: "dag_result" });
  }

  // ─── Reset ───────────────────────────────────────────────────────────────
  function reset() {
    if (unsubRef.current) unsubRef.current();
    clearSession(); codeRef.current = null;
    setGame(null); setIsHost(false); setErr(""); setName(""); setJoinCode("");
    setRolShown(false); setOverlay(null); setOverlayData(null);
    setDagStem(null); setDagStemIngediend(false); setNachtStem(null);
    setGekozenNaam(null); setNaamGekozen(false);
    setScreen("home");
  }

  async function geefSchild(memberId) {
    const g = await readGame(codeRef.current);
    const heeft = g.members[memberId]?.schild;
    await updateGame(codeRef.current, { [`members/${memberId}/schild`]: !heeft });
  }

  async function geefDolk(memberId) {
    const g = await readGame(codeRef.current);
    const heeft = g.members[memberId]?.dolk;
    await updateGame(codeRef.current, { [`members/${memberId}/dolk`]: !heeft });
  }

  // ─── Derived ─────────────────────────────────────────────────────────────
  const members = game?.members ? Object.entries(game.members).map(([id, m]) => ({ id, ...m })) : [];
  const actief = members.filter(m => !m.geëlimineerd && !m.verbannen);
  const verraders = members.filter(m => m.rol === "verrader" && !m.geëlimineerd && !m.verbannen);
  const missies = game?.missies ? Object.values(game.missies) : [];
  const myMember = game?.members?.[myId];
  const iAmVerrader = myMember?.rol === "verrader";
  const iAmUit = myMember?.geëlimineerd || myMember?.verbannen;
  const pot = game?.pot || 0;
  const gameStarted = game?.status === "playing";
  const fase = game?.fase;
  const ronde = game?.ronde || 1;
  const nachtStemmen = game?.nachtStemmen || {};
  const dagStemmen = game?.dagStemmen || {};
  const nachtelimResult = game?.nachtelimResult;
  const verbannResult = game?.verbannResult;

  // Stijlen
  const card = { background: C.card, border: `1px solid ${C.border}`, borderRadius: 14, padding: "14px 16px", marginBottom: 10 };
  const btnRed = { background: `linear-gradient(135deg,#7a0000,${C.red})`, border: "none", borderRadius: 10, color: "#fff", fontFamily: "inherit", fontWeight: 700, fontSize: 15, padding: "12px 0", width: "100%", cursor: "pointer" };
  const btnBlue = { background: `linear-gradient(135deg,#1a2a8a,${C.blue})`, border: "none", borderRadius: 10, color: "#fff", fontFamily: "inherit", fontWeight: 700, fontSize: 15, padding: "12px 0", width: "100%", cursor: "pointer" };
  const btnGhost = { background: "rgba(255,255,255,.06)", border: `1px solid ${C.border}`, borderRadius: 10, color: C.muted, fontFamily: "inherit", fontSize: 14, padding: "11px 0", width: "100%", cursor: "pointer" };
  const btnGold = { background: `linear-gradient(135deg,#b8960c,${C.gold})`, border: "none", borderRadius: 10, color: "#1a1200", fontFamily: "inherit", fontWeight: 700, fontSize: 15, padding: "12px 0", width: "100%", cursor: "pointer" };

  return (
    <div style={{ fontFamily: "'Segoe UI',system-ui,sans-serif", minHeight: "100dvh", maxWidth: 430, margin: "0 auto", background: C.bg, color: C.text, overflowX: "hidden" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Cinzel:wght@400;700&family=Inter:wght@300;400;500;600&display=swap');
        *{box-sizing:border-box;margin:0;padding:0;-webkit-tap-highlight-color:transparent}
        ::-webkit-scrollbar{width:0}
        @keyframes fadeIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
        @keyframes fadeInBig{from{opacity:0;transform:scale(.93)}to{opacity:1;transform:scale(1)}}
        @keyframes spin{to{transform:rotate(360deg)}}
        @keyframes pulse{0%,100%{opacity:1}50%{opacity:.4}}
        @keyframes flicker{0%,100%{opacity:1}50%{opacity:.7}30%{opacity:.9}}
        .fa{animation:fadeIn .3s ease both}
        .fab{animation:fadeInBig .4s ease both}
        .btn{border:none;cursor:pointer;transition:all .15s;font-family:inherit}
        .btn:active{transform:scale(.96);opacity:.85}
        input,textarea{background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.09);border-radius:10px;color:#ddd8f0;font-family:inherit;font-size:15px;padding:11px 13px;width:100%;outline:none;resize:vertical}
        input:focus,textarea:focus{border-color:rgba(80,140,255,.4)}
        input::placeholder,textarea::placeholder{color:#3a3550}
      `}</style>

      {/* ══ LOADING ══ */}
      {restoring && (
        <div style={{ minHeight:"100dvh",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:18 }}>
          <div style={{ width:36,height:36,border:`3px solid ${C.faint}`,borderTop:`3px solid ${C.blue}`,borderRadius:"50%",animation:"spin 1s linear infinite" }}/>
          <div style={{ fontSize:12,color:C.muted,letterSpacing:3,fontFamily:"'Inter',sans-serif" }}>LADEN...</div>
        </div>
      )}

      {/* ══ OVERLAY: ROL REVEAL ══ */}
      {!restoring && rolShown && screen==="game" && (
        <div className="fab" style={{ position:"fixed",inset:0,zIndex:100,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",padding:32,background:iAmVerrader?"radial-gradient(ellipse at center,#2a0000 0%,#0a0005 100%)":"radial-gradient(ellipse at center,#000a2a 0%,#05000a 100%)" }}>
          <div style={{ fontSize:80,marginBottom:20 }}>{iAmVerrader?"🗡️":"🛡️"}</div>
          <div style={{ fontFamily:"'Cinzel',serif",fontSize:11,color:C.muted,letterSpacing:6,marginBottom:8 }}>JOUW ROL</div>
          <div style={{ fontFamily:"'Cinzel',serif",fontSize:40,fontWeight:700,color:iAmVerrader?C.redLight:C.blueLight,marginBottom:16,textAlign:"center" }}>
            {iAmVerrader?"Verrader":"Trouwe"}
          </div>
          {iAmVerrader && (
            <div style={{ ...card,borderColor:C.borderRed,background:"rgba(120,0,0,.2)",marginBottom:20,maxWidth:320 }}>
              <div style={{ fontSize:12,color:C.red,letterSpacing:2,marginBottom:8 }}>MEDEVERRADERS</div>
              {verraders.filter(v=>v.id!==myId).map(v=>(
                <div key={v.id} style={{ fontSize:15,color:C.redLight,padding:"4px 0" }}>🗡️ {v.name}</div>
              ))}
              {verraders.filter(v=>v.id!==myId).length===0&&<div style={{ fontSize:13,color:C.muted,fontStyle:"italic" }}>Jij bent de enige verrader.</div>}
            </div>
          )}
          <div style={{ fontSize:15,color:C.muted,textAlign:"center",lineHeight:1.6,marginBottom:36,maxWidth:280,fontFamily:"'Inter',sans-serif" }}>
            {iAmVerrader?"Verraad het team. Stem elke nacht iemand weg. Blijf onopgemerkt.":"Ontmasker de verraders. Verban ze overdag. Vertrouw niemand."}
          </div>
          <button className="btn" onClick={()=>setRolShown(false)} style={{ ...iAmVerrader?btnRed:btnBlue,width:"auto",padding:"13px 36px",fontSize:17 }}>
            Begrepen →
          </button>
        </div>
      )}

      {/* ══ OVERLAY: GEËLIMINEERD ══ */}
      {!restoring && overlay==="geëlimineerd" && (
        <div className="fab" style={{ position:"fixed",inset:0,zIndex:100,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",padding:32,background:"radial-gradient(ellipse at center,#1a0000 0%,#050000 100%)" }}>
          <div style={{ fontSize:80,marginBottom:20 }}>🌙</div>
          <div style={{ fontFamily:"'Cinzel',serif",fontSize:36,color:C.redLight,marginBottom:12 }}>Vermoord</div>
          <div style={{ fontSize:16,color:C.muted,textAlign:"center",fontStyle:"italic",marginBottom:36 }}>De verraders hebben je uitgekozen. Je bent vannacht vermoord.</div>
          <button className="btn" onClick={()=>setOverlay(null)} style={{ ...btnRed,width:"auto",padding:"13px 36px" }}>OK</button>
        </div>
      )}

      {/* ══ OVERLAY: VERBANNEN ══ */}
      {!restoring && overlay==="verbannen" && (
        <div className="fab" style={{ position:"fixed",inset:0,zIndex:100,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",padding:32,background:"radial-gradient(ellipse at center,#0a0a00 0%,#050500 100%)" }}>
          <div style={{ fontSize:80,marginBottom:20 }}>🗳️</div>
          <div style={{ fontFamily:"'Cinzel',serif",fontSize:36,color:C.goldLight,marginBottom:12 }}>Verbannen</div>
          <div style={{ fontSize:16,color:C.muted,textAlign:"center",fontStyle:"italic",marginBottom:36 }}>De groep heeft op jou gestemd. Je bent verbannen uit het kasteel.</div>
          <button className="btn" onClick={()=>setOverlay(null)} style={{ ...btnGold,width:"auto",padding:"13px 36px" }}>OK</button>
        </div>
      )}

      {/* ══ HOME ══ */}
      {!restoring && screen==="home" && (
        <div style={{ minHeight:"100dvh",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",padding:"40px 24px" }}>
          <div className="fa" style={{ textAlign:"center",marginBottom:44 }}>
            <div style={{ fontSize:10,letterSpacing:7,color:C.muted,marginBottom:16,fontFamily:"'Inter',sans-serif" }}>HET SPEL</div>
            <div style={{ fontFamily:"'Cinzel',serif",fontSize:50,fontWeight:700,lineHeight:1,color:C.redLight,textShadow:`0 0 60px ${C.red}55` }}>DE</div>
            <div style={{ fontFamily:"'Cinzel',serif",fontSize:50,fontWeight:700,lineHeight:1,color:C.text,marginBottom:18 }}>VERRADERS</div>
            <div style={{ display:"flex",justifyContent:"center",gap:8 }}>
              {[0,1,2].map(i=><div key={i} style={{ width:i===1?32:8,height:2,background:i===1?C.red:C.faint,borderRadius:2 }}/>)}
            </div>
          </div>

          <div className="fa" style={{ width:"100%",display:"flex",flexDirection:"column",gap:12,animationDelay:".1s" }}>
            <div>
              <div style={{ fontSize:11,color:C.muted,letterSpacing:3,marginBottom:8,fontFamily:"'Inter',sans-serif" }}>JOUW NAAM</div>
              <input value={name} onChange={e=>{setName(e.target.value);setErr("");}} placeholder="bijv. Thomas" maxLength={18}/>
            </div>

            {/* Party type */}
            <div style={{ ...card,padding:"14px 16px" }}>
              <div style={{ fontSize:11,color:C.muted,letterSpacing:3,marginBottom:10,fontFamily:"'Inter',sans-serif" }}>TYPE PARTY (spelleider)</div>
              <div style={{ display:"flex",gap:8,marginBottom:14 }}>
                {[[true,"🌐 Open","Iedereen joint met code"],[false,"🔒 Gesloten","Spelleider voegt spelers toe"]].map(([val,label,desc])=>(
                  <button key={String(val)} className="btn" onClick={()=>setCreateOpen(val)} style={{ flex:1,padding:"10px 8px",borderRadius:10,border:`1px solid ${createOpen===val?C.borderRed:C.border}`,background:createOpen===val?"rgba(192,48,48,.12)":"rgba(255,255,255,.04)",cursor:"pointer",textAlign:"center" }}>
                    <div style={{ fontSize:13,marginBottom:3 }}>{label}</div>
                    <div style={{ fontSize:11,color:C.muted,lineHeight:1.4 }}>{desc}</div>
                  </button>
                ))}
              </div>
              <div style={{ fontSize:11,color:C.muted,letterSpacing:3,marginBottom:8,fontFamily:"'Inter',sans-serif" }}>AANTAL VERRADERS</div>
              <div style={{ display:"flex",gap:6,flexWrap:"wrap" }}>
                {[1,2,3,4,5].map(n=>(
                  <button key={n} className="btn" onClick={()=>setAantalVerraders(n)} style={{ padding:"8px 16px",borderRadius:8,border:`1px solid ${aantalVerraders===n?C.borderRed:C.border}`,background:aantalVerraders===n?"rgba(192,48,48,.2)":"rgba(255,255,255,.06)",color:aantalVerraders===n?C.redLight:C.muted,fontSize:16,fontWeight:700,cursor:"pointer" }}>{n}</button>
                ))}
              </div>
            </div>

            {err&&<div style={{ color:C.redLight,fontSize:13,textAlign:"center" }}>{err}</div>}
            <button className="btn" onClick={()=>{if(!name.trim())return setErr("Voer eerst een naam in");createGame();}} style={{ ...btnRed,fontSize:17,padding:"15px 0" }}>
              🗡️ SPEL AANMAKEN
            </button>

            <div style={{ borderTop:`1px solid ${C.faint}`,paddingTop:12 }}>
              <div style={{ fontSize:11,color:C.muted,letterSpacing:3,marginBottom:8,fontFamily:"'Inter',sans-serif" }}>JOINEN ALS SPELER</div>
              <div style={{ display:"flex",gap:10,alignItems:"center" }}>
                <input value={joinCode} onChange={e=>{setJoinCode(e.target.value.toUpperCase());setErr("");}} placeholder="Partycode" maxLength={10} style={{ fontSize:20,letterSpacing:5,textAlign:"center" }}/>
                <button className="btn" onClick={()=>{if(!name.trim())return setErr("Voer eerst een naam in");joinGame();}} style={{ background:"rgba(255,255,255,.09)",border:`1px solid ${C.border}`,borderRadius:10,color:C.text,fontSize:15,padding:"11px 18px",cursor:"pointer",whiteSpace:"nowrap",fontFamily:"inherit" }}>
                  JOIN →
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ══ GAME ══ */}
      {!restoring && screen==="game" && game && !rolShown && !overlay && (
        <div style={{ minHeight:"100dvh",display:"flex",flexDirection:"column" }}>

          {/* Header */}
          <div style={{ padding:"18px 20px 0",background:"rgba(0,0,0,.5)",borderBottom:`1px solid ${C.faint}`,flexShrink:0 }}>
            <div style={{ display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:14 }}>
              <div>
                <div style={{ fontFamily:"'Cinzel',serif",fontSize:17,color:isHost?C.gold:iAmVerrader?C.redLight:C.blueLight }}>
                  {isHost?"🎭 Spelleider":iAmVerrader?"🗡️ Verrader":"🛡️ Trouwe"}
                </div>
                <div style={{ fontSize:11,color:C.muted,letterSpacing:1,marginTop:2,fontFamily:"'Inter',sans-serif" }}>
                  {isHost?game.hostName:myMember?.name} · <span style={{ letterSpacing:3 }}>{game.code}</span>
                  {gameStarted&&<span style={{ marginLeft:8,color:fase==="nacht"?C.muted:C.blueLight }}>· Ronde {ronde} · {fase==="nacht"?"🌙 Nacht":"🌅 Dag"}</span>}
                </div>
              </div>
              <div style={{ textAlign:"right" }}>
                <div style={{ fontSize:10,color:C.muted,letterSpacing:3,fontFamily:"'Inter',sans-serif" }}>POT</div>
                <div style={{ fontFamily:"'Cinzel',serif",fontSize:24,color:C.goldLight }}>{euro(pot)}</div>
              </div>
            </div>
            <div style={{ display:"flex" }}>
              {(isHost
                ?[["spelers","Spelers"],["rondes","Rondes"],["missies","Missies"]]
                :[["overzicht","Overzicht"],["missies","Missies"],["stem","Stemmen"]]
              ).map(([t,l])=>(
                <button key={t} className="btn" onClick={()=>setTab(t)} style={{ flex:1,padding:"9px 0",fontSize:12,background:"none",border:"none",borderBottom:tab===t?`2px solid ${C.red}`:"2px solid transparent",color:tab===t?C.redLight:C.muted,letterSpacing:.3,fontFamily:"'Inter',sans-serif" }}>{l}</button>
              ))}
            </div>
          </div>

          {/* Content */}
          <div style={{ flex:1,padding:"16px 18px 100px",overflowY:"auto" }}>

            {/* ═══ SPELLEIDER: SPELERS ═══ */}
            {isHost && tab==="spelers" && (
              <div className="fa">
                <div style={{ ...card,borderColor:C.borderRed,textAlign:"center",padding:"20px 16px" }}>
                  <div style={{ fontSize:10,color:C.muted,letterSpacing:5,marginBottom:6,fontFamily:"'Inter',sans-serif" }}>{game.open?"OPEN PARTY — DEEL CODE":"GESLOTEN PARTY"}</div>
                  <div style={{ fontFamily:"'Cinzel',serif",fontSize:52,color:C.redLight,letterSpacing:12 }}>{game.code}</div>
                  <div style={{ fontSize:12,color:C.muted,marginTop:6,fontFamily:"'Inter',sans-serif" }}>{game.open?"🌐 Iedereen met de code kan joinen":"🔒 Spelleider voegt spelers toe"} · {members.length} spelers · {game.aantalVerraders} verrader{game.aantalVerraders!==1?"s":""}</div>
                </div>

                {!game.open&&!gameStarted&&(
                  <>
                    <Label color={C.red} style={{ marginTop:14 }}>Speler Toevoegen</Label>
                    <div style={{ display:"flex",gap:8,marginBottom:10 }}>
                      <input value={manualName} onChange={e=>setManualName(e.target.value)} placeholder="Naam van speler" onKeyDown={e=>e.key==="Enter"&&addManualPlayer()}/>
                      <button className="btn" onClick={addManualPlayer} style={{ ...btnRed,width:"auto",padding:"11px 18px",fontSize:16 }}>+</button>
                    </div>
                  </>
                )}

                <Label color={C.red} style={{ marginTop:!game.open&&!gameStarted?0:14 }}>Spelers</Label>
                {members.length===0&&<div style={{ color:C.muted,fontSize:14,fontStyle:"italic",marginBottom:12 }}>Nog geen spelers.</div>}
                {members.map(m=>(
                  <div key={m.id} style={{ ...card,display:"flex",alignItems:"center",gap:12,borderColor:m.rol==="verrader"?C.borderRed:m.geëlimineerd||m.verbannen?"rgba(100,100,100,.2)":C.border,opacity:m.geëlimineerd||m.verbannen?.5:1 }}>
                    <div style={{ fontSize:22 }}>{m.geëlimineerd?"💀":m.verbannen?"🚪":m.rol==="verrader"?"🗡️":m.rol==="trouwe"?"🛡️":"👤"}</div>
                    <div style={{ flex:1 }}>
                      <div style={{ fontSize:15,color:m.geëlimineerd||m.verbannen?C.muted:m.rol==="verrader"?C.redLight:C.text }}>{m.name}</div>
                      <div style={{ fontSize:11,color:m.geëlimineerd?C.muted:m.verbannen?C.muted:m.rol==="verrader"?C.red:m.rol==="trouwe"?C.blue:C.muted,letterSpacing:1,fontFamily:"'Inter',sans-serif" }}>
                        {m.geëlimineerd?"VERMOORD":m.verbannen?"VERBANNEN":m.rol==="verrader"?"VERRADER":m.rol==="trouwe"?"TROUWE":"GEEN ROL"}
                      </div>
                    </div>
                    {!game.open&&!gameStarted&&(
                      <button className="btn" onClick={()=>removeManualPlayer(m.id)} style={{ background:"none",border:"none",color:C.muted,fontSize:16,cursor:"pointer" }}>🗑</button>
                    )}
                  </div>
                ))}

                {!gameStarted?(
                  <>
                    {err&&<div style={{ color:C.redLight,fontSize:13,textAlign:"center",marginBottom:8 }}>{err}</div>}
                    <button className="btn" onClick={startGame} style={{ ...btnRed,marginTop:12,fontSize:17,padding:"15px 0" }}>🗡️ SPEL STARTEN</button>
                  </>
                ):(
                  <div style={{ ...card,borderColor:C.borderRed,textAlign:"center",marginTop:8 }}>
                    <div style={{ fontSize:13,color:C.redLight,letterSpacing:2,fontFamily:"'Inter',sans-serif" }}>🗡️ SPEL BEZIG — RONDE {ronde}</div>
                  </div>
                )}

                <Label color={C.gold} style={{ marginTop:20 }}>Pot Aanpassen</Label>
                <div style={{ display:"flex",gap:8 }}>
                  <input type="number" value={potInput} onChange={e=>setPotInput(e.target.value)} placeholder={`Huidig: ${euro(pot)}`}/>
                  <button className="btn" onClick={updatePot} style={{ ...btnGold,width:"auto",padding:"11px 20px",fontSize:14 }}>OK</button>
                </div>

                {gameStarted && (
                  <>
                    <button className="btn" onClick={()=>setShowBeloningen(v=>!v)} style={{ ...btnGhost,marginTop:14 }}>
                      {showBeloningen?"▲ Verberg":"▼ 🛡️ Schilden & 🗡️ Dolken uitdelen"}
                    </button>
                    {showBeloningen && (
                      <div style={{ ...card,borderColor:C.borderGold,marginTop:2 }}>
                        <div style={{ fontSize:12,color:C.muted,marginBottom:12,fontStyle:"italic",lineHeight:1.6 }}>
                          🛡️ <strong style={{ color:C.text }}>Schild</strong> — beschermt één keer tegen nachtmoord.<br/>
                          🗡️ <strong style={{ color:C.text }}>Dolk</strong> — stem telt 2× bij verbanning (verdwijnt na gebruik).
                        </div>
                        {actief.map(m=>(
                          <div key={m.id} style={{ display:"flex",alignItems:"center",gap:10,padding:"7px 0",borderBottom:`1px solid ${C.faint}` }}>
                            <div style={{ flex:1,fontSize:15,color:C.text }}>{m.name}</div>
                            <button className="btn" onClick={()=>geefSchild(m.id)} style={{ background:m.schild?"rgba(80,140,255,.2)":"rgba(255,255,255,.07)",border:`1px solid ${m.schild?C.borderBlue:C.border}`,borderRadius:8,padding:"6px 12px",fontSize:13,color:m.schild?C.blueLight:C.muted,cursor:"pointer" }}>
                              🛡️ {m.schild?"✓":""}
                            </button>
                            <button className="btn" onClick={()=>geefDolk(m.id)} style={{ background:m.dolk?"rgba(192,48,48,.2)":"rgba(255,255,255,.07)",border:`1px solid ${m.dolk?C.borderRed:C.border}`,borderRadius:8,padding:"6px 12px",fontSize:13,color:m.dolk?C.redLight:C.muted,cursor:"pointer" }}>
                              🗡️ {m.dolk?"✓":""}
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}

                <button className="btn" onClick={reset} style={{ ...btnGhost,marginTop:14 }}>Spel verlaten</button>
              </div>
            )}

            {/* ═══ SPELLEIDER: RONDES ═══ */}
            {isHost && tab==="rondes" && (
              <div className="fab" style={{ position:"fixed",inset:0,zIndex:80,background:C.bg,overflowY:"auto",padding:"24px 20px 80px" }}>
                <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:20 }}>
                  <div style={{ fontFamily:"'Cinzel',serif",fontSize:20,color:C.redLight }}>⚔️ Rondes</div>
                  <button className="btn" onClick={()=>{ setTab("spelers"); setGekozenNaam(null); setNaamGekozen(false); }} style={{ background:"rgba(255,255,255,.07)",border:`1px solid ${C.border}`,borderRadius:8,padding:"7px 14px",fontSize:13,color:C.muted,cursor:"pointer" }}>✕</button>
                </div>

                {!gameStarted ? (
                  <div style={{ color:C.muted,textAlign:"center",padding:"40px 0",fontStyle:"italic" }}>Start het spel eerst via het Spelers-tabblad.</div>
                ) : (
                  <>
                    {/* Status */}
                    <div style={{ ...card,borderColor:fase==="nacht"||fase==="nacht_result"?C.borderRed:C.borderBlue,textAlign:"center",padding:"16px",marginBottom:16 }}>
                      <div style={{ fontSize:28,marginBottom:6 }}>{fase==="nacht"||fase==="nacht_result"?"🌙":"🌅"}</div>
                      <div style={{ fontFamily:"'Cinzel',serif",fontSize:20,color:fase==="nacht"||fase==="nacht_result"?C.redLight:C.blueLight }}>
                        Ronde {ronde} — {fase==="nacht"?"Nacht":fase==="nacht_result"?"Nacht resultaat":fase==="dag"?"Dag":"Dag resultaat"}
                      </div>
                    </div>

                    {/* ── GESLOTEN PARTY DAG: naam lijst ── */}
                    {!game.open && fase==="dag" && !gekozenNaam && (
                      <>
                        <Label color={C.blue}>Dagronde — Laat iedereen stemmen</Label>
                        <div style={{ fontSize:13,color:C.muted,fontStyle:"italic",marginBottom:12,lineHeight:1.6 }}>
                          Tik op een naam → geef de telefoon aan die persoon → zij stemmen → telefoon terug.
                        </div>
                        <div style={{ ...card,borderColor:C.borderBlue,marginBottom:12 }}>
                          <div style={{ fontSize:11,color:C.blue,letterSpacing:2,marginBottom:8,fontFamily:"'Inter',sans-serif" }}>
                            GESTEMD: {Object.keys(dagStemmen).length} / {actief.length}
                          </div>
                          {actief.map(m=>(
                            <div key={m.id} style={{ display:"flex",alignItems:"center",gap:10,padding:"8px 0",borderBottom:`1px solid ${C.faint}` }}>
                              <div style={{ flex:1,fontSize:15,color:dagStemmen[m.id]?C.muted:C.text }}>
                                {m.name}{m.dolk?" 🗡️":""}
                              </div>
                              {dagStemmen[m.id]
                                ? <div style={{ fontSize:12,color:C.green }}>✓ gestemd</div>
                                : <button className="btn" onClick={()=>{ setGekozenNaam({id:m.id,name:m.name}); setDagStemIngediend(false); setDagStem(null); }} style={{ background:"rgba(80,140,255,.15)",border:`1px solid ${C.borderBlue}`,borderRadius:8,padding:"7px 16px",fontSize:14,color:C.blueLight,cursor:"pointer" }}>
                                    Stemmen →
                                  </button>
                              }
                            </div>
                          ))}
                        </div>
                        {err&&<div style={{ color:C.redLight,fontSize:13,marginBottom:8 }}>{err}</div>}
                        <button className="btn" onClick={verwerkDagStemmen} style={{ ...btnBlue,marginBottom:8 }}>
                          🗳️ VERBANNING VERWERKEN ({Object.keys(dagStemmen).length} stem{Object.keys(dagStemmen).length!==1?"men":""})
                        </button>
                        <button className="btn" onClick={startNacht} style={btnGhost}>🌙 Sla dag over → Start nacht</button>
                      </>
                    )}

                    {/* ── GESLOTEN PARTY DAG: stem scherm ── */}
                    {!game.open && fase==="dag" && gekozenNaam && (
                      <div style={{ ...card,borderColor:C.borderBlue,padding:"20px 16px" }}>
                        <div style={{ fontFamily:"'Cinzel',serif",fontSize:20,color:C.blueLight,marginBottom:4 }}>🌅 {gekozenNaam.name}</div>
                        <div style={{ fontSize:13,color:C.muted,fontStyle:"italic",marginBottom:18 }}>
                          Stem op wie je wilt verbannen.{game.members?.[gekozenNaam.id]?.dolk?" 🗡️ Jouw stem telt dubbel!":""}
                        </div>
                        {actief.filter(m=>m.id!==gekozenNaam.id).map(m=>(
                          <button key={m.id} className="btn" onClick={async()=>{
                            await stuurDagStemGesloten(m.id);
                            setGekozenNaam(null); setDagStemIngediend(false); setDagStem(null);
                          }} style={{ ...card,display:"flex",alignItems:"center",gap:14,width:"100%",textAlign:"left",cursor:"pointer",marginBottom:6,padding:"14px 16px" }}>
                            <div style={{ fontSize:22 }}>🙋</div>
                            <div style={{ fontSize:17,color:C.text }}>{m.name}</div>
                          </button>
                        ))}
                        <button className="btn" onClick={()=>setGekozenNaam(null)} style={{ ...btnGhost,marginTop:8,fontSize:13 }}>← Annuleer</button>
                      </div>
                    )}

                    {/* ── GESLOTEN PARTY NACHT: verrader lijst ── */}
                    {!game.open && fase==="nacht" && !gekozenNaam && (
                      <>
                        <Label color={C.red}>Nachtronde — Laat verraders stemmen</Label>
                        <div style={{ fontSize:13,color:C.muted,fontStyle:"italic",marginBottom:12,lineHeight:1.6 }}>
                          Tik op een naam → geef de telefoon aan die verrader → zij stemmen → telefoon terug.
                        </div>
                        <div style={{ ...card,borderColor:C.borderRed,marginBottom:12 }}>
                          <div style={{ fontSize:11,color:C.red,letterSpacing:2,marginBottom:8,fontFamily:"'Inter',sans-serif" }}>
                            GESTEMD: {Object.keys(nachtStemmen).length} / {verraders.length}
                          </div>
                          {verraders.map(v=>(
                            <div key={v.id} style={{ display:"flex",alignItems:"center",gap:10,padding:"8px 0",borderBottom:`1px solid ${C.faint}` }}>
                              <div style={{ flex:1,fontSize:15,color:nachtStemmen[v.id]?C.muted:C.redLight }}>🗡️ {v.name}</div>
                              {nachtStemmen[v.id]
                                ? <div style={{ fontSize:12,color:C.green }}>✓ gestemd</div>
                                : <button className="btn" onClick={()=>{ setGekozenNaam({id:v.id,name:v.name}); setNachtStem(null); }} style={{ background:"rgba(192,48,48,.15)",border:`1px solid ${C.borderRed}`,borderRadius:8,padding:"7px 16px",fontSize:14,color:C.redLight,cursor:"pointer" }}>
                                    Stemmen →
                                  </button>
                              }
                            </div>
                          ))}
                        </div>
                        {err&&<div style={{ color:C.redLight,fontSize:13,marginBottom:8 }}>{err}</div>}
                        <button className="btn" onClick={verwerkNachtStemmen} style={{ ...btnRed }}>
                          🌙 NACHT VERWERKEN ({Object.keys(nachtStemmen).length} stem{Object.keys(nachtStemmen).length!==1?"men":""})
                        </button>
                      </>
                    )}

                    {/* ── GESLOTEN PARTY NACHT: mooord stem scherm ── */}
                    {!game.open && fase==="nacht" && gekozenNaam && (
                      <div style={{ ...card,borderColor:C.borderRed,background:"rgba(50,0,0,.25)",padding:"20px 16px" }}>
                        <div style={{ fontFamily:"'Cinzel',serif",fontSize:20,color:C.redLight,marginBottom:4 }}>🌙 {gekozenNaam.name}</div>
                        <div style={{ fontSize:13,color:C.muted,fontStyle:"italic",marginBottom:18 }}>
                          Kies wie je vannacht wilt vermoorden. Alleen jij ziet dit scherm.
                        </div>
                        {actief.filter(m=>m.id!==gekozenNaam.id && game.members?.[m.id]?.rol!=="verrader").map(m=>(
                          <button key={m.id} className="btn" onClick={async()=>{
                            await stuurNachtStemGesloten(m.id);
                            setGekozenNaam(null); setNachtStem(null);
                          }} style={{ ...card,display:"flex",alignItems:"center",gap:14,width:"100%",textAlign:"left",cursor:"pointer",marginBottom:6,padding:"14px 16px" }}>
                            <div style={{ fontSize:22 }}>🛡️</div>
                            <div style={{ flex:1,fontSize:17,color:C.text }}>{m.name}</div>
                            {m.schild&&<div style={{ fontSize:14 }}>🛡️✨</div>}
                          </button>
                        ))}
                        <button className="btn" onClick={()=>setGekozenNaam(null)} style={{ ...btnGhost,marginTop:8,fontSize:13 }}>← Annuleer</button>
                      </div>
                    )}

                    {/* ── OPEN PARTY DAG ── */}
                    {game.open && fase==="dag" && (
                      <>
                        <Label color={C.blue}>Dagronde</Label>
                        <div style={{ ...card,fontSize:14,color:C.muted,lineHeight:1.6,marginBottom:14 }}>Spelers stemmen via hun eigen app.</div>
                        <div style={{ ...card,borderColor:C.borderBlue }}>
                          <div style={{ fontSize:12,color:C.blue,letterSpacing:2,marginBottom:10,fontFamily:"'Inter',sans-serif" }}>STEMMEN ({Object.keys(dagStemmen).length}/{actief.length})</div>
                          {actief.map(m=>{
                            const stemOp=Object.entries(dagStemmen).filter(([,v])=>v===m.id).length;
                            return(
                              <div key={m.id} style={{ display:"flex",justifyContent:"space-between",padding:"5px 0",borderBottom:`1px solid ${C.faint}`,fontSize:14 }}>
                                <span style={{ color:dagStemmen[m.id]?C.muted:C.text }}>{m.name}{dagStemmen[m.id]?" ✓":""}</span>
                                {stemOp>0&&<span style={{ color:C.blueLight,fontWeight:600 }}>{stemOp}×</span>}
                              </div>
                            );
                          })}
                        </div>
                        {err&&<div style={{ color:C.redLight,fontSize:13,marginBottom:8 }}>{err}</div>}
                        <button className="btn" onClick={verwerkDagStemmen} style={{ ...btnBlue,marginTop:8 }}>🗳️ VERBANNING VERWERKEN</button>
                        <button className="btn" onClick={startNacht} style={{ ...btnGhost,marginTop:8 }}>🌙 Sla over → Start nacht</button>
                      </>
                    )}

                    {/* ── OPEN PARTY NACHT ── */}
                    {game.open && fase==="nacht" && (
                      <>
                        <Label color={C.red}>Nachtronde</Label>
                        <div style={{ ...card,fontSize:14,color:C.muted,lineHeight:1.6,marginBottom:14 }}>Verraders stemmen via hun eigen app.</div>
                        <div style={{ ...card,borderColor:C.borderRed }}>
                          <div style={{ fontSize:12,color:C.red,letterSpacing:2,marginBottom:10,fontFamily:"'Inter',sans-serif" }}>NACHT-STEMMEN ({Object.keys(nachtStemmen).length}/{verraders.length})</div>
                          {verraders.map(v=>(
                            <div key={v.id} style={{ display:"flex",justifyContent:"space-between",padding:"5px 0",borderBottom:`1px solid ${C.faint}`,fontSize:14 }}>
                              <span style={{ color:nachtStemmen[v.id]?C.muted:C.redLight }}>🗡️ {v.name}{nachtStemmen[v.id]?" ✓":""}</span>
                              {nachtStemmen[v.id]&&<span style={{ fontSize:12,color:C.muted }}>→ {members.find(m=>m.id===nachtStemmen[v.id])?.name||"?"}</span>}
                            </div>
                          ))}
                        </div>
                        {err&&<div style={{ color:C.redLight,fontSize:13,marginBottom:8 }}>{err}</div>}
                        <button className="btn" onClick={verwerkNachtStemmen} style={{ ...btnRed,marginTop:8 }}>🌙 NACHT VERWERKEN</button>
                      </>
                    )}

                    {/* Dag resultaat */}
                    {fase==="dag_result" && verbannResult && (
                      <>
                        <Label color={C.gold}>Verbanning Resultaat</Label>
                        <div style={{ ...card,textAlign:"center",padding:"24px 16px",borderColor:C.borderGold,marginBottom:14 }}>
                          <div style={{ fontSize:48,marginBottom:10 }}>🚪</div>
                          <div style={{ fontFamily:"'Cinzel',serif",fontSize:22,color:C.goldLight,marginBottom:6 }}>{verbannResult.naam}</div>
                          <div style={{ fontSize:14,color:verbannResult.rol==="verrader"?C.redLight:C.blueLight }}>was een <strong>{verbannResult.rol==="verrader"?"🗡️ Verrader":"🛡️ Trouwe"}</strong></div>
                        </div>
                        <button className="btn" onClick={startNacht} style={{ ...btnRed,marginBottom:8 }}>🌙 NACHTRONDE STARTEN</button>
                        <button className="btn" onClick={volgendeRonde} style={btnGhost}>🌅 Volgende dagronde (sla nacht over)</button>
                      </>
                    )}

                    {/* Nacht resultaat */}
                    {fase==="nacht_result" && nachtelimResult && (
                      <>
                        <Label color={C.red}>Nacht Resultaat</Label>
                        <div style={{ ...card,textAlign:"center",padding:"24px 16px",borderColor:nachtelimResult.geblokkeerd?"rgba(80,140,255,.4)":C.borderRed,marginBottom:14 }}>
                          <div style={{ fontSize:48,marginBottom:10 }}>{nachtelimResult.geblokkeerd?"🛡️":"🌙"}</div>
                          <div style={{ fontFamily:"'Cinzel',serif",fontSize:22,color:nachtelimResult.geblokkeerd?C.blueLight:C.redLight,marginBottom:6 }}>{nachtelimResult.naam}</div>
                          {nachtelimResult.geblokkeerd
                            ? <div style={{ fontSize:14,color:C.blueLight }}>Had een <strong>schild</strong> — aanval geblokkeerd! Schild verbruikt.</div>
                            : <div style={{ fontSize:14,color:nachtelimResult.rol==="verrader"?C.redLight:C.blueLight }}>was een <strong>{nachtelimResult.rol==="verrader"?"🗡️ Verrader":"🛡️ Trouwe"}</strong></div>
                          }
                        </div>
                        <button className="btn" onClick={volgendeRonde} style={btnBlue}>🌅 VOLGENDE RONDE STARTEN</button>
                      </>
                    )}
                  </>
                )}
              </div>
            )}

            {/* ═══ SPELLEIDER: MISSIES ═══ */}
            {isHost && tab==="missies" && (
              <div className="fa">
                <Label color={C.red}>Eigen Missie Invoeren</Label>
                <div style={card}>
                  <div style={{ display:"flex",flexDirection:"column",gap:8 }}>
                    <input value={newMissie.titel} onChange={e=>setNewMissie(o=>({...o,titel:e.target.value}))} placeholder="Titel van de missie"/>
                    <textarea rows={3} value={newMissie.beschrijving} onChange={e=>setNewMissie(o=>({...o,beschrijving:e.target.value}))} placeholder="Beschrijving / spelregels..."/>
                    <input type="number" value={newMissie.maxBedrag} onChange={e=>setNewMissie(o=>({...o,maxBedrag:e.target.value}))} placeholder="Max te verdienen (€)"/>
                    <button className="btn" onClick={()=>{if(!newMissie.titel.trim()||!newMissie.maxBedrag)return;addMissie({...newMissie,maxBedrag:Number(newMissie.maxBedrag)});}} style={btnRed}>
                      + MISSIE TOEVOEGEN
                    </button>
                  </div>
                </div>
                <button className="btn" onClick={()=>setShowDefaultMissies(v=>!v)} style={{ ...btnGhost,marginBottom:10 }}>
                  {showDefaultMissies?"▲ Verberg":"▼ Standaard missies"}
                </button>
                {showDefaultMissies&&DEFAULT_MISSIES.map((m,i)=>(
                  <div key={i} style={{ ...card,borderColor:C.borderRed }}>
                    <div style={{ display:"flex",justifyContent:"space-between",gap:10 }}>
                      <div style={{ flex:1 }}>
                        <div style={{ fontFamily:"'Cinzel',serif",fontSize:14,color:C.redLight,marginBottom:5 }}>{m.titel}</div>
                        <div style={{ fontSize:13,color:C.muted,lineHeight:1.6 }}>{m.beschrijving}</div>
                        <div style={{ fontSize:12,color:C.gold,marginTop:6 }}>Max: {euro(m.maxBedrag)}</div>
                      </div>
                      <button className="btn" onClick={()=>addMissie(m)} style={{ background:"rgba(192,48,48,.12)",border:`1px solid ${C.borderRed}`,borderRadius:8,padding:"8px 12px",color:C.redLight,fontSize:13,cursor:"pointer",whiteSpace:"nowrap",alignSelf:"flex-start" }}>+ Voeg toe</button>
                    </div>
                  </div>
                ))}
                {missies.length>0&&(
                  <>
                    <Label color={C.red} style={{ marginTop:20 }}>Missies</Label>
                    {missies.map(m=>(
                      <div key={m.id} style={{ ...card,borderColor:m.status==="klaar"?C.borderGreen:C.border }}>
                        <div style={{ display:"flex",justifyContent:"space-between",marginBottom:6 }}>
                          <div style={{ fontFamily:"'Cinzel',serif",fontSize:14,color:m.status==="klaar"?C.green:C.redLight,flex:1 }}>{m.titel}</div>
                          <button className="btn" onClick={()=>deleteMissie(m.id)} style={{ background:"none",border:"none",color:C.muted,fontSize:16,cursor:"pointer",padding:"0 4px" }}>🗑</button>
                        </div>
                        <div style={{ fontSize:13,color:C.muted,lineHeight:1.5,marginBottom:8 }}>{m.beschrijving}</div>
                        <div style={{ fontSize:13,color:C.gold }}>Max: {euro(m.maxBedrag)}</div>
                        {m.status==="klaar"
                          ?<div style={{ marginTop:8,fontSize:14,color:C.green }}>✓ Verdiend: {euro(m.verdiend)}</div>
                          :<div style={{ display:"flex",gap:8,marginTop:10 }}>
                            <input type="number" value={verdiendeInput[m.id]||""} onChange={e=>setVerdiendeInput(v=>({...v,[m.id]:e.target.value}))} placeholder={`Verdiend (max ${euro(m.maxBedrag)})`} style={{ fontSize:14 }}/>
                            <button className="btn" onClick={()=>saveVerdiend(m.id)} style={{ ...btnGold,width:"auto",padding:"11px 16px",fontSize:14 }}>+ Pot</button>
                          </div>
                        }
                      </div>
                    ))}
                  </>
                )}
              </div>
            )}

            {/* ═══ SPELER: OVERZICHT ═══ */}
            {!isHost && tab==="overzicht" && (
              <div className="fa">
                {!gameStarted?(
                  <div style={{ ...card,textAlign:"center",padding:"30px 16px",borderColor:C.borderRed }}>
                    <div style={{ fontSize:36,marginBottom:12 }}>⏳</div>
                    <div style={{ fontFamily:"'Cinzel',serif",fontSize:18,color:C.redLight }}>Wachten op spelleider...</div>
                    <div style={{ fontSize:13,color:C.muted,marginTop:8,fontStyle:"italic" }}>Het spel is nog niet gestart.</div>
                  </div>
                ):(
                  <>
                    <div style={{ ...card,borderColor:C.borderGold,textAlign:"center",padding:"22px 16px" }}>
                      <div style={{ fontSize:10,color:C.muted,letterSpacing:5,marginBottom:6,fontFamily:"'Inter',sans-serif" }}>POT</div>
                      <div style={{ fontFamily:"'Cinzel',serif",fontSize:52,color:C.goldLight }}>{euro(pot)}</div>
                      <div style={{ fontSize:12,color:C.muted,marginTop:6,fontFamily:"'Inter',sans-serif" }}>Ronde {ronde} · {fase==="nacht"||fase==="nacht_result"||fase==="nacht_onthul"?"🌙 Nacht":"🌅 Dag"}</div>
                    </div>

                    {/* Eigen rol reminder */}
                    {myMember&&(
                      <div style={{ ...card,borderColor:iAmVerrader?C.borderRed:C.borderBlue,background:iAmVerrader?"rgba(120,0,0,.1)":"rgba(0,30,120,.1)" }}>
                        <div style={{ display:"flex",alignItems:"center",gap:14 }}>
                          <div style={{ fontSize:32 }}>{iAmVerrader?"🗡️":"🛡️"}</div>
                          <div style={{ flex:1 }}>
                            <div style={{ fontFamily:"'Cinzel',serif",fontSize:16,color:iAmVerrader?C.redLight:C.blueLight }}>{iAmVerrader?"Verrader":"Trouwe"}</div>
                            <div style={{ fontSize:12,color:C.muted,fontStyle:"italic",marginTop:2 }}>
                              {iAmVerrader?"Verraad het team. Blijf onopgemerkt.":"Ontmasker de verraders."}
                            </div>
                          </div>
                          <div style={{ display:"flex",flexDirection:"column",gap:4,alignItems:"flex-end" }}>
                            {myMember.schild&&<div style={{ fontSize:13,color:C.blueLight }}>🛡️ Schild</div>}
                            {myMember.dolk&&<div style={{ fontSize:13,color:C.redLight }}>🗡️ Dolk</div>}
                          </div>
                        </div>
                        {iAmVerrader&&verraders.filter(v=>v.id!==myId).length>0&&(
                          <div style={{ marginTop:10,paddingTop:10,borderTop:`1px solid ${C.faint}` }}>
                            <div style={{ fontSize:11,color:C.red,letterSpacing:2,marginBottom:6,fontFamily:"'Inter',sans-serif" }}>MEDEVERRADERS</div>
                            {verraders.filter(v=>v.id!==myId).map(v=>(
                              <div key={v.id} style={{ fontSize:14,color:C.redLight }}>🗡️ {v.name}</div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}

                <Label color={C.muted} style={{ marginTop:16 }}>Deelnemers ({actief.length} actief)</Label>
                {members.map(m=>(
                  m.id===myId?null:
                  <div key={m.id} style={{ ...card,display:"flex",alignItems:"center",gap:12,opacity:m.geëlimineerd||m.verbannen?.4:1,borderColor:m.geëlimineerd?"rgba(100,0,0,.2)":m.verbannen?"rgba(100,100,0,.2)":C.border }}>
                    <div style={{ fontSize:20 }}>{m.geëlimineerd?"💀":m.verbannen?"🚪":"🙋"}</div>
                    <div>
                      <div style={{ fontSize:15,color:m.geëlimineerd||m.verbannen?C.muted:C.text }}>{m.name}</div>
                      {(m.geëlimineerd||m.verbannen)&&<div style={{ fontSize:11,color:C.muted,letterSpacing:1,fontFamily:"'Inter',sans-serif" }}>{m.geëlimineerd?"VERMOORD":"VERBANNEN"}</div>}
                    </div>
                  </div>
                ))}

                <button className="btn" onClick={reset} style={{ ...btnGhost,marginTop:20 }}>Spel verlaten</button>
              </div>
            )}

            {/* ═══ SPELER: MISSIES ═══ */}
            {!isHost && tab==="missies" && (
              <div className="fa">
                <Label color={C.red}>Missies</Label>
                {!gameStarted
                  ?<div style={{ color:C.muted,fontSize:14,textAlign:"center",padding:"36px 0",fontStyle:"italic" }}>Het spel is nog niet gestart.</div>
                  :missies.length===0
                    ?<div style={{ color:C.muted,fontSize:14,textAlign:"center",padding:"36px 0",fontStyle:"italic" }}>Nog geen missies toegevoegd.</div>
                    :missies.map(m=>(
                      <div key={m.id} style={{ ...card,borderColor:m.status==="klaar"?C.borderGreen:C.border }}>
                        <div style={{ display:"flex",justifyContent:"space-between",marginBottom:6 }}>
                          <div style={{ fontFamily:"'Cinzel',serif",fontSize:14,color:m.status==="klaar"?C.green:C.redLight }}>{m.titel}</div>
                          <div style={{ fontSize:11,color:m.status==="klaar"?C.green:C.red,letterSpacing:1,fontFamily:"'Inter',sans-serif" }}>{m.status==="klaar"?"✓ KLAAR":"OPEN"}</div>
                        </div>
                        <div style={{ fontSize:13,color:C.muted,lineHeight:1.6,marginBottom:6 }}>{m.beschrijving}</div>
                        <div style={{ fontSize:13,color:C.gold }}>Max: {euro(m.maxBedrag)}{m.status==="klaar"&&<span style={{ color:C.green,marginLeft:14 }}>Verdiend: {euro(m.verdiend)}</span>}</div>
                      </div>
                    ))
                }
              </div>
            )}

            {/* ═══ SPELER: STEMMEN ═══ */}
            {!isHost && tab==="stem" && (
              <div className="fa">
                {!gameStarted ? (
                  <div style={{ color:C.muted,textAlign:"center",padding:"40px 0",fontStyle:"italic" }}>Het spel is nog niet gestart.</div>

                /* ── GESLOTEN PARTY: naam nog niet gekozen ── */
                ) : !game.open && !naamGekozen ? (
                  <>
                    <div style={{ ...card,borderColor:C.borderBlue,padding:"18px 16px",marginBottom:14 }}>
                      <div style={{ fontFamily:"'Cinzel',serif",fontSize:16,color:C.blueLight,marginBottom:6 }}>Wie ben jij?</div>
                      <div style={{ fontSize:13,color:C.muted,fontStyle:"italic" }}>Kies jouw naam om te stemmen of te moorden.</div>
                    </div>
                    {actief.map(m=>(
                      <button key={m.id} className="btn" onClick={()=>{
                        setGekozenNaam({id:m.id, name:m.name});
                        setNaamGekozen(true);
                        setDagStemIngediend(!!dagStemmen[m.id]);
                        setDagStem(dagStemmen[m.id]||null);
                        setNachtStem(nachtStemmen[m.id]||null);
                      }} style={{ ...card,display:"flex",alignItems:"center",gap:12,width:"100%",textAlign:"left",cursor:"pointer" }}>
                        <div style={{ fontSize:22 }}>🙋</div>
                        <div style={{ flex:1,fontSize:16,color:C.text }}>{m.name}</div>
                        {m.schild&&<div style={{ fontSize:14 }}>🛡️</div>}
                        {m.dolk&&<div style={{ fontSize:14 }}>🗡️</div>}
                        {dagStemmen[m.id]&&fase==="dag"&&<div style={{ fontSize:11,color:C.green }}>✓ gestemd</div>}
                        {nachtStemmen[m.id]&&fase==="nacht"&&<div style={{ fontSize:11,color:C.red }}>✓ gestemd</div>}
                      </button>
                    ))}
                  </>

                /* ── GESLOTEN PARTY: naam gekozen, nacht, is verrader ── */
                ) : !game.open && naamGekozen && (fase==="nacht"||fase==="nacht_result") && game.members?.[gekozenNaam?.id]?.rol==="verrader" ? (
                  <>
                    <div style={{ ...card,borderColor:C.borderRed,background:"rgba(80,0,0,.15)",padding:"18px 16px",marginBottom:14 }}>
                      <div style={{ fontFamily:"'Cinzel',serif",fontSize:16,color:C.redLight,marginBottom:4 }}>🌙 {gekozenNaam?.name} — Verrader</div>
                      <div style={{ fontSize:13,color:C.muted,fontStyle:"italic" }}>Kies wie je vannacht wilt vermoorden.</div>
                    </div>
                    {nachtStemmen[gekozenNaam?.id] ? (
                      <div style={{ ...card,textAlign:"center",padding:"18px 16px",borderColor:C.borderRed }}>
                        <div style={{ fontSize:13,color:C.redLight }}>✓ {gekozenNaam?.name} heeft gestemd op {members.find(m=>m.id===nachtStemmen[gekozenNaam?.id])?.name||"?"}</div>
                      </div>
                    ) : (
                      actief.filter(m=>m.id!==gekozenNaam?.id && game.members?.[m.id]?.rol!=="verrader").map(m=>(
                        <button key={m.id} className="btn" onClick={()=>stuurNachtStemGesloten(m.id)} style={{ ...card,display:"flex",alignItems:"center",gap:12,width:"100%",textAlign:"left",cursor:"pointer" }}>
                          <div style={{ fontSize:22 }}>🛡️</div>
                          <div style={{ flex:1,fontSize:16,color:C.text }}>{m.name}</div>
                          {m.schild&&<div style={{ fontSize:14 }}>🛡️✨</div>}
                        </button>
                      ))
                    )}
                    <button className="btn" onClick={()=>{setGekozenNaam(null);setNaamGekozen(false);setNachtStem(null);}} style={{ ...btnGhost,marginTop:8,fontSize:13 }}>← Andere naam</button>
                  </>

                /* ── GESLOTEN PARTY: naam gekozen, nacht, is trouwe ── */
                ) : !game.open && naamGekozen && (fase==="nacht"||fase==="nacht_result") ? (
                  <div style={{ ...card,textAlign:"center",padding:"30px 16px",borderColor:C.borderBlue }}>
                    <div style={{ fontSize:48,marginBottom:12,animation:"pulse 2s infinite" }}>🌙</div>
                    <div style={{ fontFamily:"'Cinzel',serif",fontSize:18,color:C.blueLight }}>{gekozenNaam?.name} wacht...</div>
                    <div style={{ fontSize:13,color:C.muted,marginTop:8,fontStyle:"italic" }}>De verraders zijn aan het stemmen.</div>
                    <button className="btn" onClick={()=>{setGekozenNaam(null);setNaamGekozen(false);}} style={{ ...btnGhost,width:"auto",padding:"8px 20px",marginTop:14,fontSize:13 }}>← Andere naam</button>
                  </div>

                /* ── GESLOTEN PARTY: naam gekozen, dag stemmen ── */
                ) : !game.open && naamGekozen && fase==="dag" ? (
                  <>
                    <div style={{ ...card,borderColor:C.borderBlue,padding:"18px 16px",marginBottom:14 }}>
                      <div style={{ fontFamily:"'Cinzel',serif",fontSize:16,color:C.blueLight,marginBottom:4 }}>🌅 {gekozenNaam?.name} stemt</div>
                      <div style={{ fontSize:13,color:C.muted,fontStyle:"italic" }}>
                        Kies wie je wilt verbannen.{game.members?.[gekozenNaam?.id]?.dolk?" 🗡️ Jouw stem telt dubbel!":""}
                      </div>
                    </div>
                    {dagStemIngediend ? (
                      <div style={{ ...card,textAlign:"center",padding:"20px 16px",borderColor:C.borderGreen }}>
                        <div style={{ fontSize:32,marginBottom:8 }}>✅</div>
                        <div style={{ fontFamily:"'Cinzel',serif",fontSize:15,color:C.green }}>Stem van {gekozenNaam?.name} uitgebracht!</div>
                        <button className="btn" onClick={()=>{setGekozenNaam(null);setNaamGekozen(false);setDagStemIngediend(false);setDagStem(null);}} style={{ ...btnGhost,width:"auto",padding:"8px 20px",marginTop:12,fontSize:13 }}>← Volgende persoon</button>
                      </div>
                    ) : actief.filter(m=>m.id!==gekozenNaam?.id).map(m=>(
                      <button key={m.id} className="btn" onClick={()=>stuurDagStemGesloten(m.id)} style={{ ...card,display:"flex",alignItems:"center",gap:12,width:"100%",textAlign:"left",cursor:"pointer" }}>
                        <div style={{ fontSize:22 }}>🙋</div>
                        <div style={{ fontSize:16,color:C.text }}>{m.name}</div>
                      </button>
                    ))}
                    <button className="btn" onClick={()=>{setGekozenNaam(null);setNaamGekozen(false);setDagStemIngediend(false);setDagStem(null);}} style={{ ...btnGhost,marginTop:8,fontSize:13 }}>← Andere naam kiezen</button>
                  </>

                /* ── OPEN PARTY: uitgeschakeld ── */
                ) : game.open && iAmUit ? (
                  <div style={{ ...card,textAlign:"center",padding:"30px 16px" }}>
                    <div style={{ fontSize:36,marginBottom:12 }}>💀</div>
                    <div style={{ fontFamily:"'Cinzel',serif",fontSize:18,color:C.muted }}>Je bent niet meer actief.</div>
                  </div>

                /* ── OPEN PARTY: nacht verrader ── */
                ) : game.open && fase==="nacht" && iAmVerrader ? (
                  <>
                    <div style={{ ...card,borderColor:C.borderRed,background:"rgba(80,0,0,.15)",padding:"18px 16px",marginBottom:14 }}>
                      <div style={{ fontFamily:"'Cinzel',serif",fontSize:16,color:C.redLight,marginBottom:6 }}>🌙 Nachtronde</div>
                      <div style={{ fontSize:13,color:C.muted,fontStyle:"italic" }}>Kies wie je vannacht wilt vermoorden.</div>
                    </div>
                    {nachtStemmen[myId] ? (
                      <div style={{ ...card,textAlign:"center",padding:"18px 16px",borderColor:C.borderRed }}>
                        <div style={{ fontSize:13,color:C.redLight }}>✓ Je hebt gestemd op {members.find(m=>m.id===nachtStemmen[myId])?.name||"?"}</div>
                      </div>
                    ) : actief.filter(m=>m.id!==myId&&m.rol!=="verrader").map(m=>(
                      <button key={m.id} className="btn" onClick={()=>stuurNachtStem(m.id)} style={{ ...card,display:"flex",alignItems:"center",gap:12,width:"100%",textAlign:"left",cursor:"pointer",borderColor:nachtStemmen[myId]===m.id?C.borderRed:C.border,background:nachtStemmen[myId]===m.id?"rgba(150,0,0,.2)":C.card }}>
                        <div style={{ fontSize:22 }}>🛡️</div>
                        <div style={{ flex:1,fontSize:16 }}>{m.name}</div>
                        {m.schild&&<div style={{ fontSize:14 }}>🛡️✨</div>}
                      </button>
                    ))}
                  </>

                /* ── OPEN PARTY: nacht trouwe ── */
                ) : game.open && fase==="nacht" ? (
                  <div style={{ ...card,textAlign:"center",padding:"30px 16px",borderColor:C.borderBlue }}>
                    <div style={{ fontSize:48,marginBottom:12,animation:"pulse 2s infinite" }}>🌙</div>
                    <div style={{ fontFamily:"'Cinzel',serif",fontSize:18,color:C.blueLight }}>Het is nacht...</div>
                    <div style={{ fontSize:13,color:C.muted,marginTop:8,fontStyle:"italic" }}>De verraders stemmen. Wacht tot ochtend.</div>
                  </div>

                /* ── OPEN PARTY: dag stemmen ── */
                ) : game.open && fase==="dag" ? (
                  <>
                    <div style={{ ...card,borderColor:C.borderBlue,padding:"18px 16px",marginBottom:14 }}>
                      <div style={{ fontFamily:"'Cinzel',serif",fontSize:16,color:C.blueLight,marginBottom:6 }}>🌅 Verbanning</div>
                      <div style={{ fontSize:13,color:C.muted,fontStyle:"italic" }}>Stem op wie jij denkt dat een verrader is.{myMember?.dolk?" 🗡️ Jouw stem telt dubbel!":""}</div>
                    </div>
                    {dagStemIngediend ? (
                      <div style={{ ...card,textAlign:"center",padding:"20px 16px",borderColor:C.borderGreen }}>
                        <div style={{ fontSize:36,marginBottom:8 }}>✅</div>
                        <div style={{ fontFamily:"'Cinzel',serif",fontSize:16,color:C.green }}>Stem uitgebracht!</div>
                        <div style={{ fontSize:13,color:C.muted,marginTop:6 }}>Wacht op de spelleider.</div>
                      </div>
                    ) : actief.filter(m=>m.id!==myId).map(m=>(
                      <button key={m.id} className="btn" onClick={()=>stuurDagStem(m.id)} style={{ ...card,display:"flex",alignItems:"center",gap:12,width:"100%",textAlign:"left",cursor:"pointer",borderColor:dagStem===m.id?C.borderBlue:C.border,background:dagStem===m.id?"rgba(0,40,150,.2)":C.card }}>
                        <div style={{ fontSize:22 }}>🙋</div>
                        <div style={{ flex:1,fontSize:16,color:dagStem===m.id?C.blueLight:C.text }}>{m.name}</div>
                        {dagStem===m.id&&<div style={{ fontSize:12,color:C.blue }}>✓</div>}
                      </button>
                    ))}
                  </>

                ) : null}
              </div>
            )}

          </div>
        </div>
      )}
    </div>
  );
}

function Label({ children, style, color }) {
  return <div style={{ fontFamily:"'Cinzel',serif",fontSize:12,color:color||"#d4af37",letterSpacing:2.5,marginBottom:10,marginTop:4,...style }}>{children}</div>;
}
