'use strict';
const KEY='arena.v1';
const TYPES=['Local','Challenge','Cup','Regional','International'];
const CTX={test:'Testing',live:'PTCG Live',tour:'Torneo'};
const RES={W:'V',L:'S',T:'P'};
const SCORES={W:['2-0','2-1','1-0'],L:['0-2','1-2','0-1'],T:['1-1','0-0']};
const TOPS={8:'Top 8',4:'Top 4',2:'Finale'};
const empty=()=>({v:1,decks:[],meta:[],tours:[],matches:[],last:{ctx:'test',format:'BO3',deck:''},backup:null});
let db=empty();
try{const s=JSON.parse(localStorage.getItem(KEY));if(s&&s.v===1)db={...empty(),...s}}catch(e){}

const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const today=()=>{const d=new Date();d.setMinutes(d.getMinutes()-d.getTimezoneOffset());return d.toISOString().slice(0,10)};
const fdate=d=>d?d.split('-').reverse().join('/'):'';
function save(){try{localStorage.setItem(KEY,JSON.stringify(db))}catch(e){alert('Salvataggio fallito: memoria piena o navigazione privata.')}}
const deck=id=>db.decks.find(d=>d.id===id);
const opp=id=>db.meta.find(d=>d.id===id);
const name=d=>d?d.name:'?';
const tour=id=>db.tours.find(t=>t.id===id);
const big4=t=>t.type==='Regional'||t.type==='International';

/* ---------- router ---------- */
let page=['home'];
const TABS=[['home','Home'],['tours','Tornei'],['stats','Stats'],['decks','Mazzi'],['setup','Setup']];
function go(...p){page=p;draft=null;render();scrollTo(0,0)}
function render(){
  const [p,a,b]=page;
  $('#top').innerHTML=`<b>arena@${esc(p)}</b>:~$ <span class="cursor">_</span>`;
  const tab={match:'home',tour:'tours',newtour:'tours',deck:'decks'}[p]||p;
  $('#nav').innerHTML=TABS.map(([k,l])=>`<button class="${k===tab?'on':''}" data-go="${k}">${l}</button>`).join('');
  VIEWS[p](a,b);
}
const VIEWS={};
document.addEventListener('click',e=>{const g=e.target.closest('[data-go]');if(g)go(...g.dataset.go.split(':'))});

/* ---------- componenti ---------- */
const chips=(key,opts,val)=>`<div class="chips">${opts.map(([v,l])=>`<button type="button" class="${String(val)===String(v)?'on':''} ${v}" data-k="${key}" data-v="${v}">${l}</button>`).join('')}</div>`;
const options=(list,sel,first)=>(first!==undefined?`<option value="">${first}</option>`:'')+list.map(d=>`<option value="${d.id}" ${d.id===sel?'selected':''}>${esc(d.name)}</option>`).join('');
const live=(list,sel)=>list.filter(d=>!d.gone||d.id===sel).sort((a,b)=>a.name.localeCompare(b.name));
function count(ms){const c={W:0,L:0,T:0,n:ms.length};ms.forEach(m=>c[m.result]++);return c}
const pct=(n,t)=>t?Math.round(n*100/t):0;
const bar=c=>`<div class="bar">${['W','T','L'].map(k=>`<i class="${k}" style="width:${c.n?c[k]*100/c.n:0}%"></i>`).join('')}</div>`;
const summary=c=>`<div class="big">${[['W','Vittorie'],['T','Pareggi'],['L','Sconfitte']].map(([k,l])=>`<div class="${k}"><strong>${pct(c[k],c.n)}%</strong>${l}<br>${c[k]}</div>`).join('')}</div>${bar(c)}`;
const counted=()=>db.matches.filter(m=>m.kind==='normal');
function roundLabel(m){return m.phase==='top'?TOPS[m.round]:(tour(m.tid)&&big4(tour(m.tid))?`Day ${m.phase==='d2'?2:1} · `:'')+'R'+m.round}
function matchRow(m,inTour){
  const vs=m.kind==='bye'?'BYE':name(opp(m.opp))+(m.kind==='id'?' (ID)':'');
  const sub=[inTour?roundLabel(m):fdate(m.date),!inTour&&(m.tid?name(tour(m.tid))+' '+roundLabel(m):CTX[m.ctx]),!inTour&&name(deck(m.deck)),m.first&&(m.first==='1'?'primo':'secondo'),m.note].filter(Boolean).map(esc).join(' · ');
  return `<button class="row" data-go="match:${m.id}"><span>vs ${esc(vs)}<small>${sub}</small></span><span class="${m.result}"><b>${RES[m.result]}</b> ${m.score||''}</span></button>`;
}
function record(t){const ms=db.matches.filter(m=>m.tid===t.id),c=count(ms);return{...c,swiss:count(ms.filter(m=>m.phase!=='top')),str:`${c.W}-${c.L}-${c.T}`}}
const points=t=>{const p=record(t).swiss;return p.W*3+p.T};
const tourRow=t=>`<button class="row" data-go="tour:${t.id}"><span>${esc(t.name)}<small>${esc([t.type,t.place,fdate(t.date),t.placement&&'pos. '+t.placement].filter(Boolean).join(' · '))}</small></span><span>${record(t).str}<small>${t.closed?'chiuso':'in corso'}</small></span></button>`;
const newest=(a,b)=>b.date.localeCompare(a.date)||b.ts-a.ts;

/* ---------- home ---------- */
VIEWS.home=()=>{
  const open=db.tours.filter(t=>!t.closed).sort(newest);
  const last=[...db.matches].sort(newest).slice(0,8);
  $('#view').innerHTML=`<h2>record generale</h2>${summary(count(counted()))}
  <button class="main" data-go="match:new">+ Partita</button>
  <button class="ghost" data-go="newtour">+ Torneo</button>
  ${open.length?'<h2>in corso</h2>'+open.map(tourRow).join(''):''}
  <h2>ultime partite</h2>${last.map(m=>matchRow(m)).join('')||'<div class="box">Nessuna partita. Inizia da Mazzi: aggiungi il tuo mazzo e il pool meta.</div>'}`;
};

/* ---------- form partita ---------- */
let draft=null;
function nextRound(t){
  const ms=db.matches.filter(m=>m.tid===t.id);
  if(t.phase==='top'){
    const top=ms.filter(m=>m.phase==='top');
    if(top.some(m=>m.result==='L'))return;
    const done=top.map(m=>m.round);
    return [8,4,2].find(r=>r<=t.cut&&!done.includes(r));
  }
  const done=ms.filter(m=>m.phase===t.phase).map(m=>m.round);
  for(let r=1;r<=t.rounds[t.phase];r++)if(!done.includes(r))return r;
}
VIEWS.match=(id,tid)=>{
  if(!draft){
    const old=db.matches.find(m=>m.id===id);
    if(old)draft={...old};
    else{
      const t=tid&&tour(tid);
      draft={id:uid(),ts:Date.now(),date:t?t.date:today(),ctx:t?'tour':db.last.ctx,format:t?t.format:db.last.format,deck:t?t.deck:(deck(db.last.deck)&&!deck(db.last.deck).gone?db.last.deck:''),opp:'',result:'',score:'',first:'',note:'',kind:'normal',tid:t?t.id:null,phase:t?t.phase:null,round:t?nextRound(t):null};
      if(!draft.deck){const d=live(db.decks)[0];if(d)draft.deck=d.id}
    }
  }
  const d=draft,isNew=!db.matches.some(m=>m.id===d.id),t=d.tid&&tour(d.tid);
  const results=[['W','Vittoria'],['T','Pareggio'],['L','Sconfitta']].filter(r=>d.phase!=='top'||r[0]!=='T');
  $('#view').innerHTML=`<h2>${isNew?'nuova partita':'modifica partita'}${t?' · '+esc(t.name)+' · '+roundLabel(d):''}</h2>
  ${t?(d.phase!=='top'?'<label>Tipo di round</label>'+chips('kind',[['normal','Giocato'],['id','ID'],['bye','Bye']],d.kind):''):
   '<label>Contesto</label>'+chips('ctx',[['test','Testing'],['live','PTCG Live']],d.ctx)+'<label>Formato</label>'+chips('format',[['BO1','BO1'],['BO3','BO3']],d.format)+`<label>Data</label><input type="date" data-f="date" value="${d.date}">`}
  <label>Il tuo mazzo</label><select data-f="deck">${options(live(db.decks,d.deck),d.deck,'— scegli —')}</select>
  <button class="ghost" data-act="adddeck">+ nuovo mazzo</button>
  ${d.kind!=='bye'?`<label>Avversario</label><select data-f="opp">${options(live(db.meta,d.opp),d.opp,'— scegli dal pool —')}</select>
  ${opp(d.opp)&&opp(d.opp).note?`<small>nota: ${esc(opp(d.opp).note)}</small>`:''}
  <button class="ghost" data-act="addopp">+ nuovo nel pool</button>`:''}
  ${d.kind==='normal'?`<label>Risultato</label>${chips('result',results,d.result)}
  ${d.format==='BO3'&&d.result?'<label>Punteggio</label>'+chips('score',SCORES[d.result].filter(s=>d.phase!=='top'||s!=='0-0').map(s=>[s,s]),d.score):''}
  <label>${d.format==='BO3'?'In G1 hai iniziato':'Hai iniziato'} (facoltativo)</label>${chips('first',[['1','Primo'],['2','Secondo']],d.first)}`:''}
  <label>Note (facoltativo)</label><textarea data-f="note" placeholder="brick, carta chiave prizata...">${esc(d.note)}</textarea>
  <button class="main" data-act="savematch">Salva</button>
  <button class="ghost" data-go="${t?'tour:'+t.id:'home'}">Annulla</button>
  ${isNew?'':'<button class="danger" data-act="delmatch">Elimina partita</button>'}`;
};
function addName(list,label){
  const n=(prompt(label)||'').trim();if(!n)return null;
  let d=list.find(x=>x.name.toLowerCase()===n.toLowerCase());
  if(d)delete d.gone;else{d={id:uid(),name:n,note:''};list.push(d)}
  save();return d.id;
}

/* ---------- tornei ---------- */
VIEWS.tours=()=>{
  $('#view').innerHTML=`<button class="main" data-go="newtour">+ Torneo</button><h2>storico</h2>${[...db.tours].sort(newest).map(tourRow).join('')||'<div class="box">Nessun torneo.</div>'}`;
};
VIEWS.newtour=id=>{
  if(!draft){
    const old=id&&tour(id);
    draft=old?{...old,rounds:{...old.rounds}}:{id:uid(),ts:Date.now(),name:'',place:'',date:today(),type:'Challenge',players:'',format:'BO3',deck:(live(db.decks)[0]||{}).id||'',rounds:{d1:'',d2:''},phase:'d1',cut:0,placement:'',closed:false};
  }
  const d=draft,has=db.matches.some(m=>m.tid===d.id);
  $('#view').innerHTML=`<h2>${tour(d.id)?'modifica torneo':'nuovo torneo'}</h2>
  <label>Nome</label><input data-f="name" value="${esc(d.name)}">
  <label>Luogo</label><input data-f="place" value="${esc(d.place)}">
  <label>Data</label><input type="date" data-f="date" value="${d.date}">
  <label>Tipo</label>${chips('type',TYPES.map(x=>[x,x]),d.type)}
  <label>Formato</label>${has?`<div class="box">${d.format} (bloccato: ci sono partite)</div>`:chips('format',[['BO1','BO1'],['BO3','BO3']],d.format)}
  <label>Il tuo mazzo</label><select data-f="deck">${options(live(db.decks,d.deck),d.deck,'— scegli —')}</select>
  <button class="ghost" data-act="adddeck">+ nuovo mazzo</button>
  <label>Giocatori</label><input type="number" inputmode="numeric" data-f="players" value="${esc(d.players)}">
  <label>Round di svizzera${big4(d)?' · Day 1':''}</label><input type="number" inputmode="numeric" data-r="d1" value="${esc(d.rounds.d1)}">
  ${big4(d)?`<label>Round di svizzera · Day 2</label><input type="number" inputmode="numeric" data-r="d2" value="${esc(d.rounds.d2||'')}" placeholder="puoi inserirlo dopo">`:''}
  <label>Piazzamento finale</label><input type="number" inputmode="numeric" data-f="placement" value="${esc(d.placement)}" placeholder="a fine torneo">
  <button class="main" data-act="savetour">Salva</button>
  <button class="ghost" data-go="${tour(d.id)?'tour:'+d.id:'tours'}">Annulla</button>`;
};
VIEWS.tour=id=>{
  const t=tour(id);if(!t)return go('tours');
  const ms=db.matches.filter(m=>m.tid===id);
  const next=!t.closed&&nextRound(t);
  const section=(ph,title)=>{const l=ms.filter(m=>m.phase===ph).sort((a,b)=>ph==='top'?b.round-a.round:a.round-b.round);return l.length?`<h2>${title}</h2>`+l.map(m=>matchRow(m,true)).join(''):''};
  let actions='';
  if(!t.closed){
    if(next)actions+=`<button class="main" data-go="match:new:${id}">+ ${t.phase==='top'?TOPS[next]:(big4(t)?'Day '+(t.phase==='d2'?2:1)+' · ':'')+'Round '+next}</button>`;
    if(t.phase==='d1'&&big4(t))actions+=`<button class="ghost" data-act="day2">Passo al Day 2</button>`;
    if(t.phase!=='top')actions+=`<div class="chips ghost"><button data-act="top" data-n="8">Vai in Top 8</button><button data-act="top" data-n="4">Vai in Top 4</button></div>`;
    else if(!ms.some(m=>m.phase==='top'))actions+=`<button class="ghost" data-act="notop">Annulla Top ${t.cut}</button>`;
    actions+=`<button class="ghost" data-act="close">Chiudi torneo</button><button class="ghost" data-act="drop">Drop</button>`;
  }else actions=`<button class="ghost" data-act="reopen">Riapri torneo</button>`;
  $('#view').innerHTML=`<h2>${esc(t.type)} · ${t.format}</h2>
  <div class="box"><b>${esc(t.name)}</b><small>${esc([t.place,fdate(t.date),t.players&&t.players+' giocatori',name(deck(t.deck))].filter(Boolean).join(' · '))}</small>
  <p>record ${record(t).str} <small>V-S-P · ${points(t)} punti in svizzera${t.placement?' · piazzamento '+esc(t.placement):''}${t.dropped?' · drop':''}</small></p></div>
  ${actions}
  ${section('top','top cut')}${section('d2','svizzera day 2')}${section('d1',big4(t)?'svizzera day 1':'svizzera')}
  <button class="ghost" data-go="newtour:${id}">Modifica dati / piazzamento</button>
  <button class="danger" data-act="deltour">Elimina torneo</button>`;
};

/* ---------- statistiche ---------- */
const noFilters=()=>({ctx:['test','live','tour'],types:[...TYPES],deck:'',opp:'',period:'0',from:'',to:'',first:''});
let F=noFilters();
let filtersOpen=false;
function filtered(){
  let from=F.from,to=F.to;
  if(F.period!=='c'){to='';from='';if(+F.period){const d=new Date();d.setDate(d.getDate()-F.period+1);d.setMinutes(d.getMinutes()-d.getTimezoneOffset());from=d.toISOString().slice(0,10)}}
  return counted().filter(m=>F.ctx.includes(m.ctx)&&(m.ctx!=='tour'||F.types.includes(tour(m.tid)?.type))&&(!F.deck||m.deck===F.deck)&&(!F.opp||m.opp===F.opp)&&(!F.first||m.first===F.first)&&(!from||m.date>=from)&&(!to||m.date<=to));
}
const multi=(key,opts)=>`<div class="chips">${opts.map(([v,l])=>`<button class="${F[key].includes(v)?'on':''}" data-m="${key}" data-v="${v}">${l}</button>`).join('')}</div>`;
function group(ms,key,label){
  const g={};ms.forEach(m=>(g[m[key]]??=[]).push(m));
  return Object.entries(g).sort((a,b)=>b[1].length-a[1].length).map(([id,l])=>{const c=count(l),w=pct(c.W,c.n);
    return `<button class="row" data-pick="${key}" data-v="${id}"><span style="flex:1">${label(id)}${bar(c)}<small><span class="W">${w}% V</span> · <span class="T">${pct(c.T,c.n)}% P</span> · <span class="L">${pct(c.L,c.n)}% S</span></small></span><span class="${w>=50?'W':'L'}"><b>${w}%</b><small>[${c.W}-${c.L}-${c.T}]</small></span></button>`}).join('');
}
VIEWS.stats=()=>{
  const ms=filtered(),c=count(ms);
  $('#view').innerHTML=`<details ${filtersOpen?'open':''}><summary>&gt; filtri</summary>
  <label>Contesto</label>${multi('ctx',Object.entries(CTX))}
  <label>Tipo di torneo</label>${multi('types',TYPES.map(x=>[x,x]))}
  <label>Il tuo mazzo</label><select data-s="deck">${options(db.decks,F.deck,'tutti')}</select>
  <label>Matchup</label><select data-s="opp">${options(db.meta,F.opp,'tutti')}</select>
  <label>Periodo</label>${chips('period',[['0','Tutto'],['7','7 gg'],['30','30 gg'],['90','90 gg'],['c','Date']],F.period)}
  ${F.period==='c'?`<label>Dal</label><input type="date" data-s="from" value="${F.from}"><label>Al</label><input type="date" data-s="to" value="${F.to}">`:''}
  <label>Turno di inizio</label>${chips('first',[['','Entrambi'],['1','Primo'],['2','Secondo']],F.first)}
  <button class="ghost" data-act="reset">Azzera filtri</button></details>
  <h2>${c.n} partite</h2>${summary(c)}
  <h2>matchup</h2>${group(ms,'opp',id=>'vs '+esc(name(opp(id))))||'<div class="box">Nessun dato con questi filtri.</div>'}
  <h2>i tuoi mazzi</h2>${group(ms,'deck',id=>esc(name(deck(id))))}`;
  $('details').ontoggle=e=>filtersOpen=e.target.open;
};

/* ---------- mazzi ---------- */
VIEWS.decks=()=>{
  const sec=(kind,list,title,btn)=>`<h2>${title}</h2>${live(list).map(d=>`<button class="row" data-go="deck:${kind}:${d.id}"><span>${esc(d.name)}<small>${esc(kind==='meta'?d.note:[d.note,d.list&&'lista salvata'].filter(Boolean).join(' · '))}</small></span><span>&gt;</span></button>`).join('')}<button class="ghost" data-act="${btn}">+ aggiungi</button>`;
  $('#view').innerHTML=sec('mine',db.decks,'i miei mazzi','adddeck')+sec('meta',db.meta,'pool meta','addopp');
};
VIEWS.deck=(kind,id)=>{
  const d=(kind==='meta'?db.meta:db.decks).find(x=>x.id===id);if(!d)return go('decks');
  $('#view').innerHTML=`<h2>${kind==='meta'?'mazzo del pool':'mio mazzo'}</h2>
  <label>Nome</label><input id="dn" value="${esc(d.name)}">
  <label>Nota</label><input id="dt" value="${esc(d.note)}" placeholder="es. con doppia candy">
  ${kind==='mine'?`<label>Lista (incolla da PTCG Live)</label><textarea id="dl" rows="14">${esc(d.list)}</textarea><button class="ghost" data-act="copy">Copia lista</button>`:''}
  <button class="main" data-act="savedeck">Salva</button>
  <button class="ghost" data-go="decks">Annulla</button>
  <button class="danger" data-act="deldeck">Rimuovi</button>`;
};

/* ---------- setup / backup ---------- */
VIEWS.setup=()=>{
  $('#view').innerHTML=`<h2>backup</h2><div class="box">I dati sono solo su questo dispositivo.<small>Ultimo backup: ${db.backup?fdate(db.backup):'mai'} · ${db.matches.length} partite, ${db.tours.length} tornei</small></div>
  <button class="main" data-act="export">Esporta backup</button>
  <label>Importa un backup (sostituisce i dati attuali)</label><input type="file" id="imp" accept=".json,application/json">`;
};
async function exportData(){
  const file=new File([JSON.stringify({...db,backup:today()})],`arena-backup-${today()}.json`,{type:'application/json'});
  if(navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file]})}catch(e){return}}
  else{const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=file.name;a.click()}
  db.backup=today();save();render();
}
function validBackup(s){
  const id=x=>typeof x==='string'&&/^[a-z0-9]+$/i.test(x);
  const date=x=>typeof x==='string'&&/^(\d{4}-\d\d-\d\d)?$/.test(x);
  return s&&s.v===1&&['decks','meta','tours','matches'].every(k=>Array.isArray(s[k])&&s[k].every(x=>x&&id(x.id)))
    &&[...s.decks,...s.meta].every(x=>typeof x.name==='string')
    &&s.tours.every(t=>typeof t.name==='string'&&date(t.date)&&t.rounds&&['BO1','BO3'].includes(t.format))
    &&s.matches.every(m=>RES[m.result]&&date(m.date)&&/^(\d-\d)?$/.test(m.score||''));
}

/* ---------- eventi ---------- */
document.addEventListener('input',e=>{
  const x=e.target;
  if(draft&&x.dataset.f)draft[x.dataset.f]=x.value;
  if(draft&&x.dataset.r)draft.rounds[x.dataset.r]=x.value;
});
document.addEventListener('change',e=>{
  const x=e.target;
  if(x.dataset.s){F[x.dataset.s]=x.value;render()}
  else if(x.dataset.f==='opp')render();
  else if(x.id==='imp'&&x.files[0])x.files[0].text().then(txt=>{
    let s;try{s=JSON.parse(txt)}catch(e){}
    if(!validBackup(s))return alert('File non valido.');
    if(confirm(`Sostituire i dati con il backup (${s.matches.length} partite)?`)){db={...empty(),...s};save();go('home')}
  });
});
document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  const {k,v,m,pick,act}=b.dataset;
  if(k){
    if(page[0]==='stats')F[k]=v;
    else{
      draft[k]=(k==='first'&&draft.first===v)?'':v;
      if(k==='result'||k==='format')draft.score='';
      if(k==='kind'){draft.result='';draft.score='';draft.first=''}
    }
    return render();
  }
  if(m){F[m]=F[m].includes(v)?F[m].filter(x=>x!==v):[...F[m],v];return render()}
  if(pick){F[pick]=F[pick]===v?'':v;render();return scrollTo(0,0)}
  if(act)ACTS[act](b);
});
const ACTS={
  adddeck(){const id=addName(db.decks,'Nome del tuo mazzo');if(id){if(draft)draft.deck=id;render()}},
  addopp(){const id=addName(db.meta,'Mazzo avversario da aggiungere al pool');if(id){if(draft)draft.opp=id;render()}},
  savematch(){
    const d=draft;
    if(d.kind==='bye'){d.result='W';d.opp='';d.score='';d.first=''}
    if(d.kind==='id'){d.result='T';d.score='';d.first=''}
    if(!d.deck)return alert('Scegli il tuo mazzo.');
    if(d.kind!=='bye'&&!d.opp)return alert('Scegli il mazzo avversario.');
    if(!d.result)return alert('Scegli il risultato.');
    if(d.format!=='BO3')d.score='';
    else if(d.kind==='normal'&&!d.score)return alert('Scegli il punteggio.');
    if(!d.date)d.date=today();
    const i=db.matches.findIndex(x=>x.id===d.id);
    if(i<0)db.matches.push(d);else db.matches[i]=d;
    if(!d.tid)db.last={ctx:d.ctx,format:d.format,deck:d.deck};
    save();d.tid?go('tour',d.tid):go('home');
  },
  delmatch(){if(!confirm('Eliminare la partita?'))return;const t=draft.tid;db.matches=db.matches.filter(x=>x.id!==draft.id);save();t?go('tour',t):go('home')},
  savetour(){
    const d=draft;d.name=d.name.trim();
    if(!d.name)return alert('Inserisci il nome del torneo.');
    if(!d.deck)return alert('Scegli il tuo mazzo.');
    if(!(+d.rounds.d1>0))return alert('Inserisci il numero di round di svizzera.');
    d.rounds={d1:+d.rounds.d1,d2:+d.rounds.d2||0};
    if(!big4(d)&&d.phase==='d2')d.phase='d1';
    if(!d.date)d.date=today();
    const i=db.tours.findIndex(x=>x.id===d.id);
    if(i<0)db.tours.push(d);else db.tours[i]=d;
    db.matches.filter(m=>m.tid===d.id).forEach(m=>{m.date=d.date;m.deck=d.deck});
    save();go('tour',d.id);
  },
  day2(){
    const t=tour(page[1]);
    if(!t.rounds.d2){const n=parseInt(prompt('Quanti round nel Day 2?'),10);if(!(n>0))return;t.rounds.d2=n}
    t.phase='d2';save();render();
  },
  top(b){const t=tour(page[1]);t.before=t.phase;t.phase='top';t.cut=+b.dataset.n;save();render()},
  notop(){const t=tour(page[1]);t.phase=t.before||'d1';t.cut=0;save();render()},
  close(){const t=tour(page[1]);const p=prompt('Piazzamento finale (facoltativo)',t.placement||'');if(p===null)return;t.placement=p.trim();t.closed=true;save();render()},
  drop(){if(!confirm('Drop dal torneo?'))return;const t=tour(page[1]);t.closed=true;t.dropped=true;save();render()},
  reopen(){const t=tour(page[1]);t.closed=false;t.dropped=false;save();render()},
  deltour(){if(!confirm('Eliminare il torneo e tutte le sue partite?'))return;const id=page[1];db.tours=db.tours.filter(t=>t.id!==id);db.matches=db.matches.filter(m=>m.tid!==id);save();go('tours')},
  savedeck(){
    const [,kind,id]=page,d=(kind==='meta'?db.meta:db.decks).find(x=>x.id===id),n=$('#dn').value.trim();
    if(!n)return alert('Il nome è obbligatorio.');
    d.name=n;d.note=$('#dt').value.trim();if($('#dl'))d.list=$('#dl').value.trim();
    save();go('decks');
  },
  deldeck(){
    if(!confirm('Rimuovere il mazzo? Le partite registrate restano nelle statistiche.'))return;
    const [,kind,id]=page;(kind==='meta'?db.meta:db.decks).find(x=>x.id===id).gone=true;save();go('decks');
  },
  copy(){navigator.clipboard.writeText($('#dl').value).then(()=>alert('Lista copiata.'),()=>alert('Copia non riuscita.'))},
  reset(){F=noFilters();render()},
  export:exportData
};
if(navigator.storage&&navigator.storage.persist)navigator.storage.persist();
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js');
render();
