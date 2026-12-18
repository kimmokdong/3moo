'use strict';
(()=>{
const $=id=>document.getElementById(id),copy=structuredClone, same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),uid=()=>crypto.randomUUID(),now=()=>new Date().toISOString();
const esc=value=>String(value??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
let d,base,version,projectId,ix=0,view='write',side='feedback',dirty=false,writing=null,conflict=null,serial=0,timer,toastTimer,composing=false,prev,historyVersion,offline=false,locked=false;
let query='',filter='전체',prefix='',localKey='',session=uid(),setting='';
const key=name=>prefix+name;
const mem={get(k){try{return localStorage.getItem(k)}catch{return null}},set(k,v){try{localStorage.setItem(k,v);return true}catch{return false}},del(k){try{localStorage.removeItem(k)}catch{}}};
const darkMode=$('darkMode');
function setDarkMode(on){
 document.documentElement.classList.toggle('dark',on);
 darkMode.setAttribute('aria-pressed',String(on))
}
setDarkMode(mem.get('gh03.darkMode')==='on');
darkMode.onclick=()=>{
 const on=!document.documentElement.classList.contains('dark');
 setDarkMode(on);
 mem.set('gh03.darkMode',on?'on':'off')
};
const active=()=>d.원고[ix],notes=(r)=> (d.피드백||[]).filter(x=>(!r||x.화===r.화)&&x.범위!=='참고 메모'&&['미처리','제안됨'].includes(x.상태)&&x.의견?.trim()).length;
function toast(s){clearTimeout(toastTimer);$('toast').textContent=s;toastTimer=setTimeout(()=>$('toast').textContent='',3800)}
function state(t,c=''){$('status').textContent=t;$('status').className=c}
function saved(){state('저장 완료 '+new Date().toTimeString().slice(0,5))}
function dialog(title,body){$('title').textContent=title;$('modalbody').innerHTML=body;if(!$('modal').open)$('modal').showModal()}
function close(){$('modal').close()}
function download(file,s){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([s],{type:'text/plain;charset=utf-8'}));a.download=file;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)}
async function api(path,body){
 const res=await fetch('/api/'+path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,projectId})}:{cache:'no-store'});
 const v=await res.json();
 if(projectId&&v.projectId&&v.projectId!==projectId)throw Error('프로젝트가 바뀌었습니다. 작성한 내용을 별도로 보관하세요.');
 if(!res.ok)throw Object.assign(Error(v.error||'연결 상태 확인'),{detail:v,status:res.status});
 return v
}
function adopt(x){d=x.data;base=copy(d);version=x.version;ix=Math.min(ix,d.원고.length-1);dirty=false;conflict=null;offline=false;mem.del(localKey);saved()}
function keep(){if(dirty&&!mem.set(localKey,JSON.stringify({base,data:d,time:Date.now()})))state('저장 대기 · 창 유지','busy')}
function counters(){$('ncount').textContent=notes()||'';let e=$('chapters')?.querySelector('.sel .unread');if(e)e.textContent=notes(active())?'의견 '+notes(active()):''}
function changed(){
 dirty=true;serial++;clearTimeout(timer);counters();
 if(!conflict)state('저장 중','busy');keep();
 timer=setTimeout(()=>{if(!composing)flush()},850)
}
function redraw(){
 const el=document.activeElement, id=el?.id, range=el?.selectionStart, end=el?.selectionEnd,pos=el?.scrollTop,top=window.scrollY,left=$('chapters')?.scrollTop;
 render();
 if(id&&$(id)&&id!=='feedback-input'){const f=$(id);f.focus({preventScroll:true});if(range!=null&&f.setSelectionRange)f.setSelectionRange(range,end);f.scrollTop=pos}
 if(left!=null&&$('chapters'))$('chapters').scrollTop=left;
 window.scrollTo(0,top)
}
function difference(one,two){
 const lines=[];
 function scan(a,b,path){if(same(a,b)||lines.length>=45)return;
 if(a&&b&&typeof a==='object'&&typeof b==='object'){
 for(const k of new Set([...Object.keys(a),...Object.keys(b)]))scan(a[k],b[k],path.concat(Array.isArray(a)?Number(k)+1:k))
 }else lines.push('<details><summary>'+esc(path.join(' / '))+'</summary>폴더의 값<pre>'+esc(typeof a==='object'?JSON.stringify(a,null,2):a)+'</pre>가져올 값<pre>'+esc(typeof b==='object'?JSON.stringify(b,null,2):b)+'</pre></details>')}
 scan(one,two,[]);return lines.join('')+(lines.length===45?'<p>처음 45개 차이만 표시합니다.</p>':'')
}
function conflictView(){
 const x=conflict;dialog('같은 항목이 변경됐어요','<p>'+esc(x.conflicts.join(', '))+'</p><p>두 버전이 충돌해 저장을 멈췄어요. 작성본은 백업 폴더에도 남아 있어요. 차이를 확인한 뒤 폴더의 최신본에 필요한 문장만 옮겨 주세요.</p>'+difference(x.data,d)+'<div class="rowline"><button id="exportLocal">내 작성본 내려받기</button><button class="primary" id="takeDisk">폴더 최신본으로 돌아가기</button></div>');
 $('exportLocal').onclick=()=>download('내작성본.json',JSON.stringify(d,null,2));
 $('takeDisk').onclick=async()=>{if(!confirm('미반영 내용을 내려받았나요? 폴더의 최신본을 엽니다.'))return;try{const cur=await api('project');adopt(cur);close();render()}catch(e){toast(e.message)}}
}
async function flush(backup=false){
 clearTimeout(timer);
 if(!d||locked)return false;
 if(conflict){conflictView();return false}
 if(writing){if(!await writing)return false;return flush(backup)}
 if(!dirty&&!backup)return true;
 const sent=copy(d),old=base,n=serial;
 state('저장 중','busy');
 writing=(async()=>{try{
  const x=await api('save',{base:old,data:sent,backup});
  const merged=!same(x.data,sent);
  if(merged){prev=null;historyVersion=null}else if(!same(old,sent)){prev=old;historyVersion=x.version}
  if(serial===n){
   if(merged){adopt(x);redraw();toast('다른 작업의 변경도 함께 반영했어요.')}
   else{base=sent;version=x.version;dirty=false;offline=false;mem.del(localKey);saved()}
  }else{base=sent;version=x.version;keep();timer=setTimeout(()=>flush(),650)}
  if(backup)toast('저장과 백업을 완료했어요.');return true
 }catch(e){
  if(e.status===409){conflict=e.detail;state('변경 충돌 · 비교','error');conflictView()}
  else{offline=true;state('저장 실패 · 재시도','error');toast(e.detail?.error||'집필실 연결을 확인하세요. 작성 중인 창을 유지해 주세요.');keep()}
  return false
 }finally{writing=null}})();
 const ok=await writing;if(ok&&dirty&&backup)return flush(true);return ok
}
async function poll(){
 if(!d||dirty||writing||locked||conflict||composing||$('modal').open||document.hidden)return;
 const start=serial,v=version;
 try{
  const x=await api('version');
  if(start!==serial||dirty||writing||locked||v!==version)return;
  if(x.version!==version){
   const next=await api('project');
   if(dirty||writing||serial!==start||version!==v||locked||$('modal').open)return;
   adopt(next);redraw();toast('폴더의 최신 내용을 불러왔어요.')
  }else if(offline){offline=false;saved()}
 }catch{offline=true;if(!dirty)state('연결 확인','error')}
}
async function navigate(next,ep=ix){
 if(!d||locked)return;
 if(!await flush())return;
 if(dirty)return;
 view=next;ix=Math.max(0,Math.min(ep,d.원고.length-1));mem.set(key('화'),String(ix));render();window.scrollTo(0,0)
}
function openEpisode(n){query='';filter='전체';side='feedback';return navigate('write',Number(n)-1)}
window.app={get data(){return d},get current(){return active()},changed,render,openEpisode,esc,toast,uid,now,confirm:s=>confirm(s)};
const art='<svg viewBox="0 0 390 118" preserveAspectRatio="xMaxYMax meet" aria-hidden="true"><circle cx="302" cy="37" r="19" fill="#d89771" opacity=".68"/><path fill="#d2ded3" d="M5 118L75 92 119 78 148 48 177 63 220 29 240 38 263 69 288 76 322 58 356 41 390 52V118Z"/><path fill="#a5c0b3" d="M23 118L90 104 156 79 179 90 230 63 276 85 319 63 341 64 369 45 390 47V118Z"/><path fill="#6d9989" d="M118 118L202 99 233 80 252 94 282 98 330 77 344 84 390 67V118Z"/><path fill="#456f64" d="M181 118L244 103 269 110 314 93 333 95 390 79V118Z"/><g stroke="#587766" stroke-width="1.6" fill="none"><path d="M137 32q7 -2 11 4q4 -8 12 -8M170 20q6 0 9 4q3 -6 9 -6"/></g></svg>';
const badge=r=>'<span class="badge" data-s="'+esc(r.상태)+'">'+esc(r.상태)+'</span>';
function matches(r){return (filter==='전체'||r.상태===filter||filter==='의견'&&notes(r))&&[r.화+'화',r.장,r.지시,r.요약,r.본문].join(' ').includes(query)}
function groups(full){
 let html='',previous='',open=false;
 for(const [i,r] of d.원고.entries()){
  if(!matches(r))continue;
  const name=r.범위+'|'+r.장;
  if(!open||previous!==name){
   if(open)html+='</details>';
   const plot=d.플롯.find(x=>x.범위===r.범위);
   const on=full||query||filter!=='전체'||(active().범위===r.범위&&active().장===r.장);
   const range=esc(r.범위||r.화)+'화';
   html+='<details '+(on?'open':'')+' class="'+(full?'chapter':'')+'"><summary>'+(full?'<small>'+range+'</small>'+esc(r.장||'제목 미정'):esc(r.장||'제목 미정')+'<span>'+range+'</span>')+'</summary>';
   if(full&&plot)html+='<p>'+esc(plot.계획)+'</p>';previous=name;open=true
  }
  const n=notes(r),msg=n?'의견 '+n:'',line=esc(r.지시||r.요약||'계획을 입력하세요');
  html+='<button data-ep="'+i+'" class="'+(full?'overview':'ep')+(i===ix?' sel':'')+'">'+(full?'<b>'+r.화+'화</b>'+badge(r)+'<span>'+line+'</span><small>'+msg+'</small>':badge(r)+'<b>'+r.화+'화</b><small class="unread">'+msg+'</small><span class="line">'+line+'</span>')+'</button>'
 }
 return open?html+'</details>':'<div class="notice">일치하는 회차가 없습니다.</div>'
}
function wireList(full){
 const list=$('chapters');
 function refresh(){list.innerHTML=groups(full)}
 refresh();list.onclick=e=>{const btn=e.target.closest('[data-ep]');if(btn)openEpisode(+btn.dataset.ep+1)};
 $('query').oninput=e=>{query=e.target.value;refresh()};
 if(full)$('filter').onchange=e=>{filter=e.target.value;refresh()};
 $('add').onclick=()=>{if(!confirm((d.원고.length+1)+'화 계획을 추가할까요?'))return;
 const r=Object.fromEntries(Object.keys(d.원고[0]).map(k=>[k,'']));r.화=String(d.원고.length+1);r.상태='계획';r.범위=r.화;r.장='제목 미정';d.원고.push(r);mem.set(key('화'),String(d.원고.length-1));query='';filter='전체';ix=d.원고.length-1;view='write';side='plan';changed();render()};
 if(!full){const item=list.querySelector('.sel');if(item)list.scrollTop=Math.max(0,item.getBoundingClientRect().top-list.getBoundingClientRect().top-100)}
}
function plan(){
 $('surface').innerHTML='<div class="sectiontitle"><div><h1>전체 흐름</h1><p class="muted">총 '+d.원고.length+'화 중 '+d.원고.filter(x=>x.본문.trim()).length+'화 집필 · '+d.원고.filter(x=>x.상태==='확정').length+'화 확정</p></div><div class="rowline"><input id="query" aria-label="회차 검색" placeholder="회차 · 계획 · 본문 검색" value="'+esc(query)+'"><select id="filter" aria-label="회차 상태">'+['전체','계획','초안','검토','확정','의견'].map(x=>'<option '+(filter===x?'selected':'')+'>'+x+'</option>').join('')+'</select><button id="add" class="primary">＋ 회차</button></div></div><div id="chapters"></div>';
 wireList(true)
}
const hints={장:'장 제목',범위:'플롯 범위',지시:'이번 화 계획',요약:'줄거리 요약',변화:'인물과 설정의 변화',다음:'다음 화로 이어질 장면',기대:'독자가 기다린 장면',보상:'선택과 결과',공개:'독자가 아는 사실',속사정:'작가만 아는 사실',화말:'이번 화의 마지막 장면',첫장면:'다음 화의 첫 행동',복선기록:'복선 심기 · 진전 · 회수'};
function sidePanel(){
 const host=$('sub'),r=active();
 for(const b of document.querySelectorAll('[data-side]')){b.classList.toggle('pick',b.dataset.side===side);b.onclick=()=>{side=b.dataset.side;sidePanel()}};
 host.replaceChildren();
 if(side==='feedback'){window.feedbackPanel(host,false);return}
 function field(k){return '<label>'+hints[k]+(k==='장'||k==='범위'?'<input data-k="'+k+'" value="'+esc(r[k])+'">':'<textarea data-k="'+k+'" rows="'+(k==='지시'?5:3)+'">'+esc(r[k])+'</textarea>')+'</label>'}
 host.innerHTML='<div class="fields">'+(side==='plan'?['장','범위','지시'].map(field).join('')+'<small>장 전체 계획</small><p>'+esc(d.플롯.find(p=>p.범위===r.범위)?.계획||'연결된 플롯 없음')+'</p>':['요약','변화','다음'].map(field).join('')+'<details><summary>연재 편집 기록</summary>'+Object.keys(hints).slice(6).map(field).join('')+'</details>')+'</div>';
 host.querySelectorAll('[data-k]').forEach(f=>f.oninput=()=>{r[f.dataset.k]=f.value;if(f.dataset.k==='장')$('heading').textContent=f.value;if(f.dataset.k==='지시')$('guideline').textContent=f.value;changed()})
}
function editor(){
 const r=active(),fixed=r.상태==='확정';
 $('surface').innerHTML='<div class="desk"><aside class="card contents"><div class="intro"><div class="rowline"><h2>회차 목록</h2><small>'+d.원고.filter(x=>x.본문.trim()).length+' / '+d.원고.length+'화</small></div><input id="query" placeholder="회차 · 계획 · 본문 검색" aria-label="회차 검색" value="'+esc(query)+'"></div><div id="chapters" class="chapters"></div><button class="more" id="add">＋ 회차 추가</button></aside>'+
 '<article class="card manuscript"><div class="mshead">'+art+'<div class="byline">제 '+r.화+' 화 <span id="badge">'+badge(r)+'</span></div><h1 id="heading">'+esc(r.장||'제목 미정')+'</h1></div><div class="plantext"><strong>이번 화 계획</strong><span id="guideline">'+esc(r.지시||'오른쪽 계획 탭에서 내용을 작성하세요.')+'</span></div>'+
 '<div class="bar"><b>본문</b><span id="count">'+r.본문.length+'자</span><span class="warn" id="stale">'+(r.재검토==='필요'?'기록 재검토 필요':'')+'</span><button id="reader" class="small push">독자본 ↓</button></div>'+
 '<textarea id="paper" aria-label="본문" spellcheck="false" '+(fixed?'readonly':'')+' placeholder="아직 집필 전이에요.&#10;여기에 직접 쓰거나 같은 폴더의 Codex에 “'+r.화+'화 써 줘”라고 요청하세요."></textarea>'+
 '<div class="msfoot rowline"><button id="prev" '+(!ix?'disabled':'')+'>‹ 이전 화</button><button id="next" '+(ix===d.원고.length-1?'disabled':'')+'>다음 화 ›</button><button id="finalize" class="primary push">'+(fixed?'개정 시작':'이번 화 확정')+'</button></div></article>'+
 '<aside class="card rightdesk"><div class="switch"><button data-side="feedback">피드백</button><button data-side="plan">계획</button><button data-side="notes">집필 노트</button></div><div id="sub"></div></aside></div>';
 wireList(false);const paper=$('paper');paper.value=r.본문;
 paper.oninput=()=>{if(fixed)return;r.본문=paper.value;r.상태=r.본문.trim()?(r.상태==='검토'?'검토':'초안'):'계획';r.재검토='필요';$('badge').innerHTML=badge(r);$('stale').textContent='기록 재검토 필요';$('count').textContent=r.본문.length+'자';let label=$('chapters').querySelector('.sel .badge');if(label)label.outerHTML=badge(r);changed()};
 paper.onscroll=()=>mem.set(key('scroll'+r.화),String(paper.scrollTop));paper.scrollTop=Number(mem.get(key('scroll'+r.화)))||0;
 $('prev').onclick=()=>openEpisode(ix);$('next').onclick=()=>openEpisode(ix+2);
 $('reader').onclick=()=>{if(!r.본문.trim())return toast('아직 본문이 없어요.');download('제'+r.화+'화_독자본.txt','제'+r.화+'화\n\n'+r.본문.trim()+'\n')};
 $('finalize').onclick=async()=>{
  if(!r.본문.trim())return toast('본문을 먼저 작성하세요.');
  if(!confirm(fixed?'확정을 풀고 이 원고를 개정할까요?':(notes(r)?'처리 중인 의견이 '+notes(r)+'건 있어요. ':'')+r.화+'화의 현재 원고를 확정할까요? 설정 변경과 미처리 의견은 별도로 남겨요.'))return;
  r.상태=fixed?'검토':'확정';changed();render();await flush(true)
 };
 sidePanel()
}
function render(){
 if(!d)return;
 document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===view));counters();
 if(view==='write')editor();else if(view==='plan')plan();else{
 $('surface').innerHTML='<div class="sectiontitle"><h1>'+(view==='world'?'설정 자료실':'피드백 모아보기')+'</h1></div><div id="panel" class="pane"></div>';
 if(view==='world')window.libraryPanel($('panel'));else window.feedbackPanel($('panel'),true)}
}
function resumeDrafts(){
 const a=[];try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k!==localKey&&k.startsWith(key('draft.'))){const item=JSON.parse(mem.get(k));if(item?.base&&item.data&&item.data.원고)a.push({k,...item})}}}catch{}
 return a.sort((x,y)=>y.time-x.time)
}
async function tools(){
 if(!d||!await flush()||dirty)return;
 const drafts=resumeDrafts();
 dialog('도구와 복구','<div class="rowline"><button id="undo">직전 저장 취소</button><button id="export">작품 JSON 내려받기</button><button id="alltext">전체 원고 ↓</button></div>'+
 '<h3>이전 작업 가져오기</h3><p>예전 집필실에서 저장한 JSON 파일을 선택하면 현재 작품과 차이를 비교할 수 있어요.</p><input type="file" id="import" accept=".json">'+
 (drafts.length?'<h3>브라우저에 남은 작성본</h3><p>다른 창에서 작성 중인 내용도 포함될 수 있어요. 시간과 내용을 확인하세요.</p>'+drafts.map((s,i)=>'<button data-resume="'+i+'">'+new Date(s.time).toLocaleString('ko-KR')+' 비교</button>').join(' '):'')+
 '<h3>백업 복원</h3><div id="backupList">목록을 불러오는 중</div><h3>Codex에서 이어 쓰기</h3><p>이 집필실 폴더를 Codex에서 열고 “다음 화 써 줘” 또는 “피드백 반영해 줘”라고 요청하세요. 저장된 의견은 같은 폴더의 인계에 반영됩니다. 창에서 저장하는 것만으로 AI가 실행되지는 않습니다.</p>');
 $('undo').disabled=!prev||historyVersion!==version;
 $('undo').onclick=async()=>{if(!prev||!confirm('직전 저장 전의 작품으로 돌아갈까요?'))return;d=copy(prev);close();changed();render();await flush(true)};
 $('export').onclick=()=>download('강호군웅록_작품.json',JSON.stringify(d,null,2));
 $('alltext').onclick=()=>{const t=d.원고.filter(x=>x.본문.trim()).map(x=>'제'+x.화+'화\n\n'+x.본문).join('\n\n');if(t)download('강호군웅록_원고.txt',t);else alert('집필한 원고가 없습니다.')};
 $('import').onchange=async e=>{try{const file=e.target.files[0];if(file)compare(JSON.parse((await file.text()).replace(/^\uFEFF/,'')))}catch{alert('형식이 올바른 프로젝트 JSON을 선택하세요.')}};
 document.querySelectorAll('[data-resume]').forEach(b=>b.onclick=()=>{let x=drafts[b.dataset.resume];compare(x.data,x)});
 try{
  const list=(await api('backups')).items;if(!$('backupList'))return;
  $('backupList').innerHTML=list.length?'<div class="rowline"><select id="bak" aria-label="복원할 백업">'+list.map(f=>'<option value="'+esc(f)+'">'+esc(f)+'</option>').join('')+'</select><button id="restore">복원</button></div>':'<small>변경 전과 모두 저장 시 백업이 생성됩니다.</small>';
  if($('restore'))$('restore').onclick=async()=>{
   if(!confirm('현재 작품은 백업하고 선택한 시점의 전체 작품으로 되돌릴까요?'))return;
   locked=true;try{adopt(await api('restore',{name:$('bak').value,version}));prev=null;close();render();toast('복원 완료')}catch(e){alert(e.message)}finally{locked=false}
  }
 }catch(e){if($('backupList'))$('backupList').textContent=e.message}
}
function compare(data,draft){
 if(!data||data.작품!==d.작품||data.version!==1||!Array.isArray(data.원고)||data.원고.length<1||data.원고.some((r,i)=>r.화!==String(i+1)||typeof r.본문!=='string'))throw Error('작품 형식');
 for(const k of ['인물','장소','연표','지식','근거','세계관','복선','검토','플롯'])if(!Array.isArray(data[k]))throw Error('설정 형식');
 const diff=difference(d,data);
 dialog('가져올 내용 비교','<p>아래에서 달라진 내용을 펼쳐 보세요. '+(draft?'마지막 저장 이후의 수정분을 합칩니다.':'선택한 항목은 전체 목록이 교체됩니다. 적용 전에 현재 작품을 백업합니다.')+'</p>'+
 (diff&& !draft?'<div class="rowline">'+Object.keys(d).filter(k=>Array.isArray(d[k])&&Array.isArray(data[k])&&!same(d[k],data[k])).map(k=>'<label><input type="checkbox" class="picksection" value="'+esc(k)+'"> '+esc(k)+'</label>').join('')+'</div>':'')+(diff||'<p>같은 내용입니다.</p>')+
 '<div class="rowline">'+(diff?'<button class="primary" id="confirmImport">'+(draft?'수정분 복구':'선택한 목록 교체')+'</button>':'')+(draft?'<button id="forget">이 임시본 지우기</button>':'')+'</div>');
 if($('forget'))$('forget').onclick=()=>{if(confirm('이 브라우저 임시본을 지울까요?')){mem.del(draft.k);close()}};
 if($('confirmImport'))$('confirmImport').onclick=async()=>{
  const keys=[...document.querySelectorAll('.picksection:checked')].map(e=>e.value);
  if(!draft&&!keys.length)return alert('교체할 항목을 선택하세요.');
  if(!confirm(draft?'미저장 작업을 복구할까요?':'다음 목록 전체를 교체할까요? '+keys.join(', ')))return;
  const next=draft?data:copy(d);for(const name of keys)next[name]=data[name];
  locked=true;try{const answer=await api('save',{base:draft?draft.base:base,data:next,backup:true});adopt(answer);if(draft)mem.del(draft.k);prev=null;close();render();toast('저장 완료')}catch(e){alert(e.message)}finally{locked=false}
 }
}
async function start(){
 try{
  const initial=await api('project');projectId=initial.projectId;prefix='gh03.'+projectId+'.';localKey=key('draft.'+session);
  adopt(initial);ix=Math.max(0,Math.min(Number(mem.get(key('화')))||0,d.원고.length-1));render();
  const drafts=resumeDrafts();if(drafts.length)toast('브라우저에 남은 작성본이 있어요. 도구에서 비교할 수 있습니다.');
  document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{query='';filter='전체';navigate(b.dataset.view)});
  $('close').onclick=close;$('tools').onclick=tools;$('save').onclick=()=>flush(true);
  $('status').onclick=()=>conflict?conflictView():dirty?flush():offline?poll():toast('프로젝트 폴더의 project.json에 저장됩니다.');
  document.addEventListener('compositionstart',()=>{composing=true});
  document.addEventListener('compositionend',()=>{composing=false;if(dirty){clearTimeout(timer);timer=setTimeout(()=>flush(),850)}});
  document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();flush(true)}});
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&dirty&&!composing)flush();else poll()});
  window.addEventListener('beforeunload',e=>{if(dirty||writing){keep();e.preventDefault();e.returnValue=true}});
  window.addEventListener('focus',poll);setInterval(poll,2500)
 }catch(e){$('surface').innerHTML='<div class="notice"><strong>작품을 열 수 없어요</strong><p>집필실 열기.cmd가 실행 중인지 확인하세요. '+esc(e.message)+'</p><button id="retry">다시 연결</button></div>';$('retry').onclick=()=>location.reload();state('연결 실패','error');console.error(e)}
}
start()
})();
