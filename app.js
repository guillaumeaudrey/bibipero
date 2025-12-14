
const LS_KEY="bibipero_web_v1";
const POS_KEY="bibipero_positions_v1";
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const randint=(a,b)=>Math.floor(Math.random()*(b-a+1))+a;
const el=(id)=>document.getElementById(id);
const qs=new URLSearchParams(location.search);
const isAdmin = qs.get("admin")==="1";
const MAX_TILE = 30; // ✅ fin sur 30 (case 31 supprimée)

const ui={
  
  board:el("board"), boardImg:el("boardImg"),
  markersLayer:el("markersLayer"), pawnsLayer:el("pawnsLayer"),
  log:el("log"), playerCount:el("playerCount"), playersForm:el("playersForm"),
  btnCreatePlayers:el("btnCreatePlayers"), btnStart:el("btnStart"), btnRoll:el("btnRoll"),
  diceLabel:el("diceLabel"), turnLabel:el("turnLabel"), tileLabel:el("tileLabel"),
  modal:el("modal"), modalTitle:el("modalTitle"), modalTile:el("modalTile"), modalText:el("modalText"),
  modalClose:el("modalClose"), modalActions:el("modalActions"),
  btnReset:el("btnReset"),
  btnRank:el("btnRank"),
  adminBox:el("adminBox"), btnExport:el("btnExport"), btnResetPos:el("btnResetPos"), exportArea:el("exportArea"),
  adminPill:el("adminPill"),
  endScreen: el("endScreen"),
endWinner: el("endWinner"),
endTable: el("endTable"),
btnEndClose: el("btnEndClose"),
btnEndRestart: el("btnEndRestart"),
btnEndResetAll: el("btnEndResetAll"),

};
if(!ui.endScreen){
  console.warn("endScreen introuvable : vérifie le HTML (id='endScreen') et que app.js n’est chargé qu’une fois.");
}

const DEFAULT={
  players:[], turnIndex:0, started:false, dice:null,
  roundsToWin: 2,     // 👈 nombre de manches à gagner
  currentRound: 1,    // 👈 manche en cours

  tilePositions: window.BIBIPERO_TILE_POSITIONS,
  startPos: window.BIBIPERO_START_POS,
  cases: window.BIBIPERO_CASES,
  ownerIndex: 0
  

};

function loadState(){ const raw=localStorage.getItem(LS_KEY); if(!raw) return null; try{return JSON.parse(raw);}catch{return null;} }
function saveState(){ localStorage.setItem(LS_KEY, JSON.stringify(state)); }

function loadPositions(){
  const raw=localStorage.getItem(POS_KEY);
  if(!raw) return null;
  try{ const obj=JSON.parse(raw); if(obj&&obj.tiles&&obj.start) return obj; }catch{}
  return null;
}
function savePositions(){ localStorage.setItem(POS_KEY, JSON.stringify({tiles:state.tilePositions,start:state.startPos})); }

let state = loadState() ?? structuredClone(DEFAULT);
// ✅ compat anciennes sauvegardes
state.roundsToWin ??= DEFAULT.roundsToWin;
state.currentRound ??= DEFAULT.currentRound;
for (const p of state.players) p.roundsWon ??= 0;
saveState();

const savedPos = loadPositions();
if(savedPos){ state.tilePositions=savedPos.tiles; state.startPos=savedPos.start; }

function log(line){ const d=document.createElement("div"); d.className="line"; d.textContent=line; ui.log.appendChild(d); ui.log.scrollTop=ui.log.scrollHeight; }

function getImageBox(){
  const br = ui.board.getBoundingClientRect();
  const iw = ui.boardImg.naturalWidth || 16;
  const ih = ui.boardImg.naturalHeight || 9;
  const boardW = br.width, boardH = br.height;
  const imgRatio = iw/ih, boardRatio = boardW/boardH;
  let w,h,x,y;
  if(boardRatio > imgRatio){ h=boardH; w=h*imgRatio; x=(boardW-w)/2; y=0; }
  else { w=boardW; h=w/imgRatio; x=0; y=(boardH-h)/2; }
  return {x,y,w,h};
}
function toPixels(pos){ const b=getImageBox(); return {x:b.x+b.w*pos.x, y:b.y+b.h*pos.y}; }
function fromPixels(px){ const b=getImageBox(); return {x:clamp((px.x-b.x)/b.w,0,1), y:clamp((px.y-b.y)/b.h,0,1)}; }

function markerElement(i){ return ui.markersLayer.querySelector(`[data-tile="${i}"]`); }

function renderMarkers(){
  ui.markersLayer.innerHTML="";
  for(let i=1;i<=MAX_TILE;i++){

    const pos=state.tilePositions[String(i)];
    const m=document.createElement("div");
    m.className = "marker" + (isAdmin ? " admin" : " hidden");
    m.dataset.tile=String(i);
    m.textContent = isAdmin ? String(i) : "";
    const p=toPixels(pos); m.style.left=p.x+"px"; m.style.top=p.y+"px";
    if(isAdmin) attachDrag(m,false);
    ui.markersLayer.appendChild(m);
  }
  if(isAdmin){
    const ms=document.createElement("div");
    ms.className="marker admin"; ms.dataset.tile="start"; ms.textContent="S";
    const p=toPixels(state.startPos); ms.style.left=p.x+"px"; ms.style.top=p.y+"px";
    attachDrag(ms,true);
    ui.markersLayer.appendChild(ms);
  }
  highlightActiveTile();
}
function bumpPawn(playerIndex){
  const pawn = ui.pawnsLayer.children[playerIndex];
  if(!pawn) return;
  pawn.classList.remove("bump");
  void pawn.offsetWidth; // reflow
  pawn.classList.add("bump");
}

function renderPawns(){
  ui.pawnsLayer.innerHTML="";
  for(let idx=0; idx<state.players.length; idx++){
    const pl=state.players[idx];
    const pawn=document.createElement("div"); pawn.className="pawn"; pawn.style.background=pl.color;
    const label=document.createElement("div"); label.className="n"; label.textContent=String(idx+1);
    pawn.appendChild(label);
    const pos=(pl.tile===0)?state.startPos:(state.tilePositions[String(pl.tile)]||state.startPos);
    const p=toPixels(pos); pawn.style.left=p.x+"px"; pawn.style.top=p.y+"px";
    ui.pawnsLayer.appendChild(pawn);
  }
}
function highlightActiveTile(){
  ui.markersLayer.querySelectorAll(".marker").forEach(m=>m.classList.remove("active"));
  if(!state.started||state.players.length===0) return;
  const pl=state.players[state.turnIndex];
  if (pl.tile >= 1 && pl.tile <= MAX_TILE) {
  const m = markerElement(pl.tile);
  if (m) m.classList.add("active");
}

}

const palette=["#6ee7ff","#7CFFB2","#FFD166","#FF5B6E","#B892FF","#6C7CFF","#FF8FAB","#9BF6FF",
"#CAFFBF","#FDFFB6","#FFC6FF","#A0C4FF","#FFD6A5","#BDB2FF","#CAFFFF"];

function renderPlayersForm(){
  ui.playersForm.innerHTML="";
  for(let i=0;i<state.players.length;i++){
    const pl=state.players[i];
    const wrap=document.createElement("div"); wrap.className="player-item";

    const sw=document.createElement("div"); sw.className="swatch"; sw.style.background=pl.color;

    const inp=document.createElement("input"); inp.value=pl.name; inp.placeholder="Nom du joueur";
    inp.addEventListener("input",()=>{ pl.name=inp.value.trim()||pl.name; saveState(); });
    const genderWrap=document.createElement("div");
    genderWrap.className="genderWrap";

    const btnM=document.createElement("button");
    btnM.type="button";
    btnM.className="genderPill"+(((pl.gender||"M")==="M")?" active":"");
    btnM.textContent="👨";
    btnM.title="Mec";
    btnM.addEventListener("click",()=>{
      pl.gender="M";
      saveState();
      renderPlayersForm();
    });

    const btnF=document.createElement("button");
    btnF.type="button";
    btnF.className="genderPill"+(((pl.gender||"M")==="F")?" active":"");
    btnF.textContent="👩";
    btnF.title="Fille";
    btnF.addEventListener("click",()=>{
      pl.gender="F";
      saveState();
      renderPlayersForm();
    });

    genderWrap.appendChild(btnM);
    genderWrap.appendChild(btnF);
// READ-ONLY counter
    const badge=document.createElement("div"); badge.className="badge";
    badge.innerHTML = `<small>🍻</small> ${pl.drinks||0}`;
    badge.title = "Compteur automatique (pas de modification manuelle)";

    const star=document.createElement("button");
    star.className="iconbtn"+(state.ownerIndex===i?" active":"");
    star.textContent="👑"; star.title="Proprio du jeu";
    star.addEventListener("click",()=>{ state.ownerIndex=i; saveState(); renderPlayersForm(); log(`👑 Proprio = ${pl.name}`); });

    const actions = document.createElement("div");
actions.className = "player-actions";
actions.appendChild(genderWrap);
actions.appendChild(badge);
actions.appendChild(star);

wrap.appendChild(sw);
wrap.appendChild(inp);
wrap.appendChild(actions);

    ui.playersForm.appendChild(wrap);
  }
}

function createPlayers(n){
  state.players=[];
  for(let i=0;i<n;i++){
    state.players.push({
      id:"p"+(i+1),
      name:"Joueur "+(i+1),
      gender:"M",
      tile:0,
      skip:0,
      drinks:0,
      roundsWon: 0,        // ✅ AJOUT
      startPending:true,
      color:palette[i%palette.length]
    });
  }
  state.ownerIndex=0;
  state.turnIndex=0; state.started=false; state.dice=null;
  saveState(); renderPlayersForm(); renderPawns(); updateStatus();
  log("👥 Joueurs créés.Prénoms + genre + proprio 👑, puis démarre.");
}


function addDrinks(i,n){
  if(i<0||i>=state.players.length) return;
  state.players[i].drinks=(state.players[i].drinks||0)+n;
  saveState(); renderPlayersForm();
}
function addAll(n){ for(let i=0;i<state.players.length;i++) addDrinks(i,n); }
function addGender(g,n){ for(let i=0;i<state.players.length;i++) if((state.players[i].gender||"M")===g) addDrinks(i,n); }

async function nextTurn(){
  state.turnIndex = (state.turnIndex + 1) % state.players.length;
  saveState();
  highlightActiveTile();
  updateStatus();

  // si le joueur suivant est au départ → popup +1
  await ensureStartForCurrent();

  // ✅ et on attend que la popup soit fermée (sinon impression que ça bloque)
  await waitModalClose();
}

let modalResolve = null;

function waitModalClose(){
  if (ui.modal.classList.contains("hidden")) return Promise.resolve();
  return new Promise(res => { modalResolve = res; });
}

function showModal(title, tileLabel, text, buttons=[]){
  ui.modalTitle.textContent = title;
  ui.modalTile.textContent  = tileLabel;
  ui.modalText.textContent  = text;
  ui.modalActions.innerHTML = "";

  // on ne ré-attache pas 1000 listeners
  ui.modalClose.onclick = () => hideModal();

  for(const b of buttons){
    if(b.node){ ui.modalActions.appendChild(b.node); continue; }

    const btn = document.createElement("button");
    btn.className = "btn " + (b.kind || "secondary");
    btn.textContent = b.label;

    btn.onclick = async () => {
      await (b.onClick?.() ?? Promise.resolve());
      if(!ui.modal.classList.contains("hidden")) hideModal();
    };

    ui.modalActions.appendChild(btn);
  }

  ui.modal.classList.remove("hidden");
}

function hideModal(){
  ui.modal.classList.add("hidden");
  ui.modalActions.innerHTML = "";

  if(modalResolve){
    const r = modalResolve;
    modalResolve = null;
    r();
  }
}

function playSfx(id){
  const a = document.getElementById(id);
  if(!a) return;
  a.currentTime = 0;
  a.play().catch(()=>{});
}


function playerPicker(filterFn=null){
  const sel=document.createElement("select"); sel.className="picker";
  const idxs=[];
  for(let i=0;i<state.players.length;i++) if(!filterFn || filterFn(state.players[i],i)) idxs.push(i);
  if(idxs.length===0){ const o=document.createElement("option"); o.value="-1"; o.textContent="(aucun)"; sel.appendChild(o); sel.disabled=true; return sel; }
  for(const i of idxs){ const o=document.createElement("option"); o.value=String(i); o.textContent=state.players[i].name; sel.appendChild(o); }
  return sel;
}

async function moveSteps(pl, steps){
  const dir=steps>=0?1:-1;
  for(let i=0;i<Math.abs(steps);i++){
    pl.tile = clamp(pl.tile + dir, 0, MAX_TILE);
    if(pl.tile===0){ pl.startPending=true; }
    saveState(); renderPawns();bumpPawn(state.players.indexOf(pl));
 highlightActiveTile(); updateStatus();
    await sleep(140);
  }
}
async function moveTo(pl,tile){
  tile = clamp(tile, 0, MAX_TILE);

while(pl.tile !== tile){
  pl.tile = clamp(pl.tile + (tile > pl.tile ? 1 : -1), 0, MAX_TILE);
    if(pl.tile===0){ pl.startPending=true; }
    saveState(); renderPawns(); highlightActiveTile(); updateStatus();
    await sleep(120);
  }
}

function caseText(tile){ return tile===0 ? (state.cases.start?.text||"Départ") : (state.cases[String(tile)]?.text||`Case ${tile}`); }

function showRanking(){
  const rows = state.players
    .map((p,i)=>({i,name:p.name,drinks:p.drinks||0,gender:p.gender||"M",owner:(state.ownerIndex===i)}))
    .sort((a,b)=>b.drinks-a.drinks);

  const table=document.createElement("table");
  table.className="table";
  table.innerHTML = `<thead><tr><th>#</th><th>Joueur</th><th>🍻</th><th>Genre</th></tr></thead>`;
  const tb=document.createElement("tbody");
  rows.forEach((r,idx)=>{
    const tr=document.createElement("tr");
    tr.innerHTML = `<td>${idx+1}</td><td>${r.name}${r.owner?" 👑":""}</td><td><strong>${r.drinks}</strong></td><td>${r.gender==="F"?"Fille":"Mec"}</td>`;
    tb.appendChild(tr);
  });
  table.appendChild(tb);

  showModal("🏆 Classement","BIBIPERO","Qui a bu le plus ?",[{node:table}]);
}
function buildRankingTable(){
  const rows = state.players
    .map((p,i)=>({i, name:p.name, drinks:p.drinks||0, gender:p.gender||"M", owner: state.ownerIndex===i}))
    .sort((a,b)=>b.drinks-a.drinks);

  const table=document.createElement("table");
  table.className="table";
  table.innerHTML = `<thead><tr><th>#</th><th>Joueur</th><th>🍻</th><th>🏆</th><th>Genre</th>
</tr></thead>`;
  const tb=document.createElement("tbody");

  rows.forEach((r,idx)=>{
    const tr=document.createElement("tr");
    tr.innerHTML = `<td>${idx+1}</td>
      <td>${r.name}${r.owner?" 👑":""}</td>
      <td><strong>${r.drinks}</strong></td>
<td><strong>${r.roundsWon || 0}</strong></td>
<td>${r.gender==="F"?"Fille":"Mec"}</td>
`;
    tb.appendChild(tr);
  });

  table.appendChild(tb);
  return table;
}

function showEndScreen(winnerIndex){
  const winner = state.players[winnerIndex];
  ui.endWinner.textContent = `🎉 Vainqueur : ${winner?.name ?? "—"}`;

  ui.endTable.innerHTML = "";
  ui.endTable.appendChild(buildRankingTable());

  ui.endScreen.classList.remove("hidden");
}

function hideEndScreen(){
  ui.endScreen.classList.add("hidden");
}


function flashDrinkCounter(playerIndex){
  const badges = ui.playersForm.querySelectorAll(".badge");
  const badge = badges[playerIndex];
  if(!badge) return;

  badge.classList.remove("flash"); // reset si déjà là
  void badge.offsetWidth;          // force reflow
  badge.classList.add("flash");
}

async function applyCase(pl, tile){
  const txt=caseText(tile);
  ui.tileLabel.textContent =
  pl.tile===0
    ? `DÉPART — Manche ${state.currentRound}/${state.roundsToWin}`
    : `Case ${pl.tile} — Manche ${state.currentRound}/${state.roundsToWin}`;


  // START: automatic +1, no manual
  if(tile===0){
    addDrinks(state.turnIndex,1);
    pl.startPending=false;
    log(`🍻 ${pl.name} +1 (DÉPART)`);
    playSfx("sfxStart");

    flashDrinkCounter(state.turnIndex); // ✅ feedback visuel
    showModal("DÉPART", "DÉPART", txt + "\n\n✅ +1 compté automatiquement.", [
      {label:"OK", kind:"primary", onClick:()=>hideModal()}
    ]);
    return;
  }

  if(tile===1){
  showModal(`Action — ${pl.name}`,`Case ${tile}`,txt,[
    {label:"OK",kind:"primary",onClick:()=>{
      addAll(1);
      log("🍻 Tout le monde +1");
    }}
  ]);
  return;
}

if(tile===2){
  const sel = playerPicker();
  showModal(`Action — ${pl.name}`,`Case ${tile}`,txt,[
    {node: sel},
    {label:"Valider",kind:"primary",onClick:()=>{
      const i = Number(sel.value);
      if(i>=0){
        addDrinks(i,1);
        log(`👉 ${pl.name} → ${state.players[i].name} +1`);
      }
    }}
  ]);
  return;
}

// ✅ Case 3 / 13 / 19 : boit +1 puis RELANCE le dé et enchaîne l'action d'arrivée
if (tile === 3 || tile === 13 || tile === 19) {
  showModal(`Action — ${pl.name}`, `Case ${tile}`, txt, [
    {
      label: "Boire & relancer 🎲",
      kind: "primary",
      onClick: async () => {
        // ✅ fermer la popup actuelle tout de suite
        hideModal();

        // 🍻 +1
        addDrinks(state.turnIndex, 1);
        log(`🍻 ${pl.name} +1`);

        // 🎲 relance
        const d = randint(1, 6);
        state.dice = d;
        saveState();
        ui.diceLabel.textContent = String(d);
        log(`🎲 ${pl.name} relance et fait ${d}`);

        // ➡️ déplacement
        await moveSteps(pl, d);

        // 🔁 action de la nouvelle case (ouvre sa popup)
        await applyCase(pl, pl.tile);

        // ✅ (optionnel mais clean) attendre la fermeture de cette nouvelle popup
        await waitModalClose();
      }
    }
  ]);
  return;
}



if(tile===4){
  const left = (state.turnIndex-1+state.players.length)%state.players.length;
  showModal(`Action — ${pl.name}`,`Case ${tile}`,txt,[
    {label:"OK",kind:"primary",onClick:()=>{
      addDrinks(left,1);
      log(`🍻 ${state.players[left].name} +1`);
    }}
  ]);
  return;
}

if(tile===5){
  const d = randint(1,6);
  showModal(`Action — ${pl.name}`,`Case ${tile}`,txt+`\n\nDé: ${d}`,[
    {label:"Appliquer",kind:"primary",onClick:()=>{
      if(d<=3){
        addDrinks(state.turnIndex,1);
        log(`🍻 ${pl.name} +1`);
      } else {
        for(let i=0;i<state.players.length;i++){
          if(i!==state.turnIndex) addDrinks(i,1);
        }
        log("🍻 Tous les autres +1");
      }
    }}
  ]);
  return;
}

  if(tile===6){
  showModal(`Action — ${pl.name}`,`Case ${tile}`,txt,[
    {label:"OK",kind:"primary",onClick:()=>{
      for(let i=0;i<state.players.length;i++){
        if(i!==state.turnIndex) addDrinks(i,1);
      }
      log("🍻 Tous sauf toi +1");
    }}
  ]);
  return;
}

if(tile===7){
  const inp=document.createElement("input");
  inp.type="number"; inp.min="0"; inp.max="20";
  inp.value="0"; inp.style.width="120px";

  showModal(`Action — ${pl.name}`,`Case ${tile}`,txt,[
    {node: inp},
    {label:"Valider",kind:"primary",onClick:()=>{
      const n = clamp(Number(inp.value||0), 0, 20);
      addDrinks(state.turnIndex,n);
      log(`🍻 ${pl.name} +${n}`);
    }}
  ]);
  return;
}

// ✅ Case 8 / 29 : Pause identique
if (tile === 8 || tile === 29) {
  showModal(`Pause — ${pl.name}`, `Case ${tile}`, txt, [
    { label: "OK", kind: "primary", onClick: () => {} }
  ]);
  return;
}

if(tile===9){
  showModal(`Action — ${pl.name}`,`Case ${tile}`,txt,[
    {label:"OK",kind:"primary",onClick:async()=>{
      addDrinks(state.turnIndex,1);
      log(`🍻 ${pl.name} +1`);
      await moveSteps(pl,-7);
      await applyCase(pl,pl.tile); // enchaîne l'action de la case d’arrivée
    }}
  ]);
  return;
}

if(tile===10){
  const o = clamp(state.ownerIndex||0,0,state.players.length-1);
  showModal(`Action — ${pl.name}`,`Case ${tile}`,txt,[
    {label:"OK",kind:"primary",onClick:()=>{
      addDrinks(o,2);
      log(`👑 ${state.players[o].name} +2`);
    }}
  ]);
  return;
}

if(tile===11){
  showModal(`Action — ${pl.name}`,`Case ${tile}`,txt,[
    {label:"OK",kind:"primary",onClick:()=>{
      addGender("F",1);
      log("👧 Filles +1");
    }}
  ]);
  return;
}

if (tile === 12) {
  showModal(`Action — ${pl.name}`, `Case ${tile}`, txt, [
    {
      label: "OK",
      kind: "primary",
      onClick: async () => {
        hideModal();

        log("↩️ Tout le monde recule d’1 case");

        // On mémorise le joueur actif
        const currentTurn = state.turnIndex;

        for (let i = 0; i < state.players.length; i++) {
          const p = state.players[i];

          await moveSteps(p, -1);

          // Appliquer l'action de la nouvelle case (sauf départ)
          if (p.tile !== 0) {
            state.turnIndex = i;      // ⚠️ important pour que applyCase sache qui agit
            await applyCase(p, p.tile);
            await waitModalClose();
          }
        }

        // On restaure le vrai tour
        state.turnIndex = currentTurn;
        saveState();
        updateStatus();
      }
    }
  ]);
  return;
}



if(tile===14){
  showModal(`Action — ${pl.name}`,`Case ${tile}`,txt,[
    {label:"Boire 3",kind:"primary",onClick:()=>{
      addDrinks(state.turnIndex,3);
      log(`🍻 ${pl.name} +3`);
    }},
    {label:"Retour case 8",kind:"secondary",onClick:async()=>{
      await moveTo(pl,8);
      await applyCase(pl,8); // enchaîne l'action de la case 8
    }}
  ]);
  return;
}

if(tile===15){
  const d = state.dice ?? 1;
  showModal(`Action — ${pl.name}`,`Case ${tile}`,txt+`\n\nDé: ${d}`,[
    {label:"OK",kind:"primary",onClick:()=>{
      addDrinks(state.turnIndex,d);
      log(`🍻 ${pl.name} +${d}`);
    }}
  ]);
  return;
}

if(tile===16){
  const s1=playerPicker(), s2=playerPicker(), s3=playerPicker();
  const row=document.createElement("div");
  row.style.display="flex";
  row.style.gap="10px";
  row.style.flexWrap="wrap";
  row.appendChild(s1); row.appendChild(s2); row.appendChild(s3);

  showModal(`Action — ${pl.name}`,`Case ${tile}`,txt,[
    {node: row},
    {label:"Valider",kind:"primary",onClick:()=>{
      const picks=[Number(s1.value),Number(s2.value),Number(s3.value)];
      [...new Set(picks)].forEach(i=>addDrinks(i,1));
      log(`🍻 ${picks.map(i=>state.players[i]?.name).filter(Boolean).join(", ")} +1`);
    }}
  ]);
  return;
}

if(tile===17){
  const ahead=[];
  for(let i=0;i<state.players.length;i++){
    if(i!==state.turnIndex && state.players[i].tile>pl.tile) ahead.push(i);
  }

  showModal(
    `Action — ${pl.name}`,
    `Case ${tile}`,
    txt + (ahead.length ? `\nEn avance: ${ahead.map(i=>state.players[i].name).join(", ")}` : "\nPersonne en avance."),
    [{label:"OK",kind:"primary",onClick:()=>{
      ahead.forEach(i=>addDrinks(i,1));
      if(ahead.length) log(`🍻 En avance +1 : ${ahead.map(i=>state.players[i].name).join(", ")}`);
      else log("✅ Personne en avance → personne ne boit");
    }}]
  );
  return;
}

if(tile===18){
  showModal(`Action — ${pl.name}`,`Case ${tile}`,txt,[
    {label:"OK",kind:"primary",onClick:()=>{
      addGender("M",1);
      log("👦 Mecs +1");
    }}
  ]);
  return;
}

  if(tile===20){
    const sel=playerPicker(p=> (p.gender||"M")==="F");
    showModal(`Action — ${pl.name}`,`Case ${tile}`,txt,[{node: sel},{label:"Valider",kind:"primary",onClick:()=>{ const i=Number(sel.value); if(i>=0){ addDrinks(i,2); log(`👧 ${state.players[i].name} +2`);} hideModal(); }}]); return;
  }
  if(tile===21){ showModal(`Action — ${pl.name}`,`Case ${tile}`,txt,[{label:"OK",kind:"primary",onClick:async()=>{ hideModal(); await moveTo(pl,15); await applyCase(pl,15); }}]); return; }
  if (tile === 22) {
  showModal(`🎲 Action — ${pl.name}`, `Case ${tile}`, txt, [
    {
      label: "Lancer pour tout le monde",
      kind: "primary",
      onClick: async () => {
        hideModal(); // ferme la première popup (règle de la case)

        // On garde le tour actuel (important)
        const currentTurn = state.turnIndex;

        const results = [];
        const hitSix = [];

        for (let i = 0; i < state.players.length; i++) {
          const p = state.players[i];
          const d = randint(1, 6);
          results.push({ i, name: p.name, d });

          log(`🎲 ${p.name} fait ${d}`);

          if (d === 6) {
            hitSix.push(i);

            // retour départ immédiat (sans popup départ)
            p.tile = 0;
            p.startPending = false;

            // +1 automatique
            addDrinks(i, 1);
            log(`🍻 ${p.name} +1 (retour DÉPART)`);
            playSfx("sfx6");

            if (typeof flashDrinkCounter === "function") {
              flashDrinkCounter(i);
            }
          }
        }

        // On restaure le tour (au cas où un addDrinks/save/refresh a bougé des choses)
        state.turnIndex = currentTurn;

        saveState();
        renderPawns();
        updateStatus();

        // Popup résultats
        const box = document.createElement("div");
        box.style.display = "grid";
        box.style.gap = "8px";

        for (const r of results) {
          const line = document.createElement("div");
          line.style.display = "flex";
          line.style.justifyContent = "space-between";
          line.style.alignItems = "center";
          line.style.padding = "10px 12px";
          line.style.borderRadius = "12px";
          line.style.border = "1px solid rgba(255,255,255,.10)";
          line.style.background =
            r.d === 6 ? "rgba(255,91,110,.15)" : "rgba(255,255,255,.06)";

          const left = document.createElement("div");
          left.textContent = r.name + (r.d === 6 ? " ✅ départ (+1)" : "");

          const right = document.createElement("div");
          right.style.fontWeight = "900";
          right.textContent = "🎲 " + r.d;

          line.appendChild(left);
          line.appendChild(right);
          box.appendChild(line);
        }

        showModal(
          "📊 Résultats — Case 22",
          "Tout le monde lance le dé",
          hitSix.length
            ? `✅ ${hitSix.length} joueur(s) ont fait 6 → retour DÉPART +1`
            : "Personne n’a fait 6 😅",
          [
            { node: box },
            { label: "OK", kind: "primary", onClick: () => hideModal() }
          ]
        );
      }
    },
    { label: "OK", kind: "secondary", onClick: () => hideModal() }
  ]);

  return;
}




  if(tile===23){
    let best=0; for(let i=1;i<state.players.length;i++) if(state.players[i].tile>state.players[best].tile) best=i;
    showModal(`Action — ${pl.name}`,`Case ${tile}`,txt,[{label:"OK",kind:"primary",onClick:()=>{ addDrinks(best,1); log(`🍻 ${state.players[best].name} +1`); hideModal(); }}]); return;
  }
  if(tile===24){
    const sel=playerPicker(p=> (p.gender||"M")==="M");
    showModal(`Action — ${pl.name}`,`Case ${tile}`,txt,[{node: sel},{label:"Valider",kind:"primary",onClick:()=>{ const i=Number(sel.value); if(i>=0){ addDrinks(i,2); log(`👦 ${state.players[i].name} +2`);} hideModal(); }}]); return;
  }
  if(tile===25){
    const s1=playerPicker(), s2=playerPicker();
    const row=document.createElement("div"); row.style.display="flex"; row.style.gap="10px"; row.style.flexWrap="wrap"; row.appendChild(s1); row.appendChild(s2);
    showModal(`Action — ${pl.name}`,`Case ${tile}`,txt,[{node: row},{label:"Valider",kind:"primary",onClick:()=>{ const picks=[Number(s1.value),Number(s2.value)]; [...new Set(picks)].forEach(i=>addDrinks(i,1)); hideModal(); }}]); return;
  }
  if(tile===26){ showModal(`Action — ${pl.name}`,`Case ${tile}`,txt,[{label:"OK",kind:"primary",onClick:()=>{ pl.skip+=1; saveState(); log(`⏸️ ${pl.name} passera son prochain tour`); hideModal(); }}]); return; }
  if(tile===27){
    const d=randint(1,6);
    showModal("Case 27","🎲 Dé spécial",`Tu as fait ${d}. Bois ${d} (+${d}) puis recule de ${d}.`,[{label:"Appliquer",kind:"primary",onClick:async()=>{ addDrinks(state.turnIndex,d); log(`🍻 ${pl.name} +${d}`); hideModal(); await moveSteps(pl,-d); await applyCase(pl,pl.tile); }}]); return;
  }
  if(tile===28){
    const o=clamp(state.ownerIndex||0,0,state.players.length-1);
    showModal(`Action — ${pl.name}`,`Case ${tile}`,txt,[{label:"OK",kind:"primary",onClick:()=>{ addDrinks(state.turnIndex,1);
    pl.startPending=false; addDrinks(o,1); log(`🥂 ${pl.name} +1 & 👑 ${state.players[o].name} +1`); hideModal(); }}]); return;
  }
  
  if (tile === 30) {
  showModal(`🥂 Santé ! — ${pl.name}`, `Fin de manche`, txt, [
    {
      label: "OK",
      kind: "primary",
      onClick: async () => {
        hideModal();

        // 🍻 tout le monde boit
        addAll(1);
        log("🍻 Tout le monde boit (+1)");

        // 🏆 victoire de manche
        pl.roundsWon = (pl.roundsWon || 0) + 1;
        log(`🏆 ${pl.name} gagne la manche ${state.currentRound}`);

        // 🔚 victoire finale ?
        if (pl.roundsWon >= state.roundsToWin) {
          state.started = false;
          saveState();
          showEndScreen(state.turnIndex);
          return;
        }

        // 🔄 nouvelle manche
        state.currentRound += 1;

        // reset positions (PAS les compteurs 🍻)
        for (const p of state.players) {
          p.tile = 0;
          p.skip = 0;
          p.startPending = true;
        }

        state.turnIndex = 0;
        state.dice = null;

        saveState();
        renderPawns();
        updateStatus();

        log(`🔁 Début de la manche ${state.currentRound}`);
      }
    }
  ]);
  return;
}





  showModal("Action",`Case ${tile}`,txt,[{label:"OK",kind:"primary",onClick:()=>hideModal()}]);
  await waitOk();
}


async function ensureStartForCurrent(){
  if(!state.started || state.players.length===0) return;
  const pl = state.players[state.turnIndex];
  if(pl.tile===0 && pl.startPending){
    await applyCase(pl,0); // ouvre la popup départ
  }
}

function updateStatus(){
  if(state.players.length===0){ ui.turnLabel.textContent="—"; ui.diceLabel.textContent="—"; ui.tileLabel.textContent="—"; ui.btnRoll.disabled=true; return; }
  const pl=state.players[state.turnIndex];
  ui.turnLabel.textContent = pl.name + (pl.skip>0?" (tour sauté)":"");
  ui.diceLabel.textContent = state.dice ?? "—";
  ui.tileLabel.textContent = pl.tile===0 ? "DÉPART" : String(pl.tile);
  ui.btnRoll.disabled = !state.started;
}

async function rollDice(){
  const pl = state.players[state.turnIndex];

  // départ auto
  if(pl.tile===0 && pl.startPending){
    await applyCase(pl,0);
    return;
  }

  // tour sauté
  if(pl.skip>0){
    pl.skip -= 1;
    saveState();
    log(`⏸️ ${pl.name} passe son tour.`);
    await nextTurn();
    return;
  }

  // lancer du dé
  const d = randint(1,6);
  state.dice = d;
  saveState();
  ui.diceLabel.textContent = String(d);
  log(`🎲 ${pl.name} fait ${d}.`);

  // jeu de l’oie (rebond si dépasse)
  let target = pl.tile + d;
  if(target > MAX_TILE){
    const excess = target - MAX_TILE;
    target = MAX_TILE - excess;
    log(`↩️ Dépassement ! ${pl.name} recule de ${excess}.`);
  }

  // déplacement + action
  await moveTo(pl, target);
  await applyCase(pl, pl.tile);

  // attendre popup si une case en a ouvert une
  await waitModalClose();

  // tour suivant (si la partie n’a pas été stoppée dans applyCase)
  if(state.started) await nextTurn();
}




// Admin drag
// ===== ADMIN DRAG CORRIGÉ (1 SEUL LISTENER GLOBAL) =====
let activeDrag = null;

function attachDrag(elm, isStart){
  elm.addEventListener("pointerdown",(e)=>{
    activeDrag = {
      elm,
      isStart: isStart || elm.dataset.tile === "start"
    };
    elm.setPointerCapture?.(e.pointerId);
    elm.style.cursor = "grabbing";
    e.preventDefault();
  });
}

window.addEventListener("pointermove",(e)=>{
  if(!activeDrag) return;

  const br = ui.board.getBoundingClientRect();
  const px = { x:e.clientX - br.left, y:e.clientY - br.top };
  const norm = fromPixels(px);

  if(activeDrag.isStart){
    state.startPos = norm;
  } else {
    state.tilePositions[activeDrag.elm.dataset.tile] = norm;
  }

  savePositions();

  const p = toPixels(norm);
  activeDrag.elm.style.left = p.x + "px";
  activeDrag.elm.style.top  = p.y + "px";
});

window.addEventListener("pointerup",()=>{
  if(!activeDrag) return;
  activeDrag.elm.style.cursor = "grab";
  activeDrag = null;
});
// =====================================================

function exportPositions(){
  ui.exportArea.value = JSON.stringify({tiles:state.tilePositions, start: state.startPos}, null, 2);
  ui.exportArea.select();
  try{ document.execCommand("copy"); log("📋 Positions copiées (JSON)."); }catch{ log("ℹ️ JSON prêt à copier."); }
}
function resetPositions(){
  if(!confirm("Remettre les positions par défaut ?")) return;
  localStorage.removeItem(POS_KEY);
  state.tilePositions = structuredClone(DEFAULT.tilePositions);
  state.startPos = structuredClone(DEFAULT.startPos);
  savePositions();
  renderMarkers(); renderPawns();
  log("♻️ Positions reset.");
}

ui.btnCreatePlayers.addEventListener("click",()=>createPlayers(clamp(Number(ui.playerCount.value||2),2,15)));
ui.btnStart.addEventListener("click",async()=>{
  if(state.players.length<2){ log("⚠️ Crée d’abord les joueurs (2 à 15)."); return; }
  state.started=true; state.turnIndex=0; state.dice=null; saveState();
  ui.btnRoll.disabled=false; log("▶️ Partie démarrée !");
  updateStatus(); renderPawns(); highlightActiveTile();
  await applyCase(state.players[state.turnIndex], 0);
});
ui.btnRoll.addEventListener("click",async()=>{ ui.btnRoll.disabled=true; try{ await rollDice(); } finally{ ui.btnRoll.disabled=!state.started; } });
ui.modalClose.addEventListener("click",hideModal);
ui.btnReset.addEventListener("click",()=>{
  if(!confirm("Reset de la partie ?")) return;
  for(const p of state.players){ p.tile=0; p.skip=0; p.drinks=0; p.startPending=true; }
  state.turnIndex=0; state.started=false; state.dice=null;
  ui.log.innerHTML="";
  saveState(); renderPawns(); renderPlayersForm(); updateStatus();
  log("♻️ Partie réinitialisée.");
});
ui.btnRank.addEventListener("click",showRanking);

if(isAdmin){
  ui.adminBox.classList.remove("hidden");
  ui.adminPill.classList.remove("hidden");
  ui.btnExport.addEventListener("click",exportPositions);
  ui.btnResetPos.addEventListener("click",resetPositions);
}

window.addEventListener("resize",()=>{ renderMarkers(); renderPawns(); });

function init(){
  if(state.players.length===0) createPlayers(4);
  else { renderPlayersForm(); renderPawns(); updateStatus(); }
  const run=()=>{ renderMarkers(); renderPawns(); };
  if(ui.boardImg.complete) run(); else ui.boardImg.addEventListener("load",run,{once:true});
  log(isAdmin ? "🔧 ADMIN : déplace les points 1..30 + S" : "✅ Prêt (compteurs automatiques)." );
  ensureStartForCurrent();
}

init();
// 🎵 Musique de fond (SAFE mobile)
window.addEventListener("DOMContentLoaded", () => {
  const audio = document.getElementById("bgm");
  const btn = document.getElementById("btnMusic");
  const vol = document.getElementById("musicVol");

  if (!audio || !btn || !vol) {
    console.warn("🎵 Audio elements missing");
    return;
  }

  const KEY_ON = "bibipero_music_on";
  const KEY_VOL = "bibipero_music_vol";

  let musicOn = localStorage.getItem(KEY_ON) === "1";
  let musicVol = Number(localStorage.getItem(KEY_VOL) ?? 0.25);

  audio.volume = Math.max(0, Math.min(1, musicVol));
  vol.value = audio.volume;

  function refreshUI() {
    btn.textContent = musicOn ? "🔊" : "🔇";
  }

  async function startMusic() {
    try {
      await audio.play();
      console.log("🎵 Music playing");
    } catch (e) {
      console.warn("🎵 play() blocked:", e);
    }
  }
ui.btnEndClose?.addEventListener("click", hideEndScreen);

ui.btnEndRestart?.addEventListener("click", ()=>{
  // Rejouer = on garde les joueurs/noms/genres/proprio mais on remet positions/compteurs
  for(const p of state.players){
    p.tile=0; p.skip=0; p.drinks=0; p.startPending=true;
  }
  state.turnIndex=0; state.started=false; state.dice=null;
  ui.log.innerHTML="";
  saveState();
  renderPawns(); renderPlayersForm(); updateStatus();
  hideEndScreen();
  log("🔁 Nouvelle partie prête. Clique ▶️ Démarrer.");
});

ui.btnEndResetAll?.addEventListener("click", ()=>{
  if(!confirm("Reset complet (joueurs + partie) ?")) return;
  localStorage.removeItem(LS_KEY);
  location.reload();
});

  btn.addEventListener("click", async () => {
    musicOn = !musicOn;
    localStorage.setItem(KEY_ON, musicOn ? "1" : "0");
    refreshUI();
    if (musicOn) startMusic();
    else audio.pause();
  });

  vol.addEventListener("input", () => {
    audio.volume = Number(vol.value);
    localStorage.setItem(KEY_VOL, audio.volume);
  });

  // 🔥 iPhone / mobile : démarre au premier geste utilisateur
  document.addEventListener("pointerdown", () => {
    if (musicOn) startMusic();
  }, { once: true });

  refreshUI();
});

