/* 회차 의견은 최초 입력 때 한 건만 만들고 같은 ID를 계속 갱신한다. */
(() => {
  'use strict';
  const scopes = ['이번 화만', '앞으로도 적용', '참고 메모'];
  const states = ['미처리', '제안됨', '반영', '보류', '철회'];
  const style=document.createElement('style');
  style.textContent=`
  .fb-surface{color:#243f39;overflow-wrap:anywhere;min-width:0;line-height:1.6;font-size:14px}
  .fb-surface button{font-size:12px;padding:5px 9px;line-height:1.6;border-radius:7px;cursor:pointer}
  .fb-surface :is(textarea,input,select){padding:8px 10px;font-size:14px;line-height:1.6;min-width:0;max-width:100%;border:1px solid #d8dcd0;border-radius:7px;background:#fffefb;color:#243f39;font-family:inherit}
  .fb-surface textarea{display:block;width:100%;resize:vertical;min-height:112px;margin:9px 0}
  .fb-surface .fb-row{display:flex;align-items:center;flex-wrap:wrap;gap:6px}
  .fb-surface .fb-split{justify-content:space-between}
  .fb-surface .fb-scopes{display:flex;gap:3px;flex-wrap:wrap;background:#efefe7;padding:3px;border-radius:9px}
  .fb-scopes button{flex:auto;background:transparent;border:1px solid transparent;color:#536961;padding:4px 5px;white-space:nowrap}
  .fb-scopes button[aria-pressed=true]{background:white;color:#17473f;border-color:#d4dacb;box-shadow:0 1px 3px #203d3312;font-weight:650}
  .fb-surface .fb-detail{margin-top:7px;font-size:12px;color:#66756b}
  .fb-surface .fb-detail input{flex:1;width:90px}
  .fb-surface .fb-detail :is(input,select){font-size:13px;padding:5px 7px}
  .fb-surface .fb-meta{color:#65776f;font-size:12px}
  .fb-surface .fb-badge{border-radius:5px;background:#e6eee5;padding:1px 6px;font-size:12px;font-weight:600;color:#17473f}
  .fb-surface .fb-soft{background:transparent;border:0;color:#33685a;text-decoration:underline;text-underline-offset:3px;padding:4px 1px}
  .fb-surface .fb-alert{color:#98442c;font-size:12px}
  .fb-surface .fb-card{border:1px solid #dddcd0;border-radius:10px;background:#fffef9;padding:12px 13px;margin:10px 0}
  .fb-surface .fb-card p{margin:7px 0;white-space:pre-wrap}
  .fb-surface blockquote{margin:7px 0;background:#f4f2e9;color:#54645d;padding:6px 10px;border-left:3px solid #b99a6b;white-space:pre-wrap;max-height:9rem;overflow:auto;font-size:13px}
  .fb-surface details{padding:0;background:transparent;border:0;min-width:0;box-shadow:none;margin:8px 0}
  .fb-surface summary{font-size:13px;cursor:pointer;font-weight:650}
  .fb-surface .fb-head{display:flex;align-items:center;justify-content:space-between;margin:18px 0 7px;border-top:1px solid #e4e2d7;padding-top:13px;font-size:13px;font-weight:650}
  .fb-surface .fb-list-wide{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(325px,100%),1fr));gap:12px;align-items:start}
  .fb-surface .fb-list-wide .fb-card{margin:0}
  .fb-surface .fb-filter{gap:9px}
  .fb-surface .fb-filter input{flex:1;min-width:145px}
  .fb-surface .fb-old,.fb-surface .fb-new{white-space:pre-wrap;font-size:14px;max-height:280px;overflow:auto;line-height:1.8;padding:9px;margin:6px 0;background:#fbf0e9;border-radius:6px}
  .fb-surface .fb-new{background:#eaf2e9}
  .fb-surface mark{background:#efc8b6;color:inherit}
  .fb-surface .fb-new mark{background:#c2e2c4}
  .fb-surface .fb-hint{padding:9px 0;color:#728075;font-size:12px}
  .fb-surface .fb-edit{margin:10px 0 14px}
  .fb-surface .fb-actions{margin-top:9px}
  .fb-surface .fb-trim{overflow:hidden;display:-webkit-box;-webkit-line-clamp:5;-webkit-box-orient:vertical}
  `;
  document.head.appendChild(style);
  const get = () => window.app;
  const esc = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const notes = () => get().data.피드백 || [];
  const proposals = () => get().data.수정안 || [];
  const find = id => notes().find(f=>f.id===id);
  const episode = n => get().data.원고.find(r=>r.화===n);
  const stamp = s => {const d=new Date(s);return isNaN(d)?'':d.toLocaleString('ko-KR',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false})};
  const action = (node, fn) => node.addEventListener('click',fn);
  const opts = (values,selected='') => values.map(v=>`<option${selected===v?' selected':''}>${esc(v)}</option>`).join('');
  const same = (f,g) => ['의견','범위','인물','시작','인용','앞','뒤'].every(k=>(f[k]||'')===(g[k]||''));
  function locate(f) {
    if(!f.인용)return -1;
    const text=episode(f.화)?.본문||'';
    const i=text.indexOf(f.인용);
    if(i<0||text.indexOf(f.인용,i+1)<0)return i;
    const exact=(f.앞||'')+f.인용+(f.뒤||'');
    const j=text.indexOf(exact);
    return j>=0&&text.indexOf(exact,j+1)<0?j+(f.앞||'').length:-1;
  }
  function changeStatus(f,state,why) {
    f.상태=state;f.근거=why;f.수정=get().now();
  }
  function drawComposer(box, n, old, done) {
    let id=old?.id, logged=false;
    const fields={의견:'',범위:scopes[0],인물:'',시작:n,인용:'',앞:'',뒤:''};
    if(old)for (const k of Object.keys(fields))fields[k]=old[k]??fields[k];
    box.className='fb-edit';
    box.innerHTML=`<div class="fb-scopes">${scopes.map(s=>`<button type="button">${s}</button>`).join('')}</div>
      <div class="fb-detail"></div><div class="fb-quote"></div>
      <textarea rows="4" aria-label="${old?'의견 수정':'새 피드백'}" ${old?'':'id="feedback-input"'} placeholder="이 화에서 바꾸거나 살리고 싶은 점을 적어 주세요."></textarea>
      <div class="fb-row fb-split"><button class="fb-soft fb-cite">선택한 본문 인용</button>
      <button class="fb-done primary">${old?'닫기':'＋ 새 의견'}</button></div>
      <div class="fb-hint"></div>`;
    const q=s=>box.querySelector(s),ta=q('textarea');
    ta.value=fields.의견;
    if(!document.getElementById('paper'))q('.fb-cite').hidden=true;
    function hint() {
      q('.fb-hint').textContent=fields.범위===scopes[2]?'참고용입니다. 집필 지시에서 제외됩니다.':
        fields.범위===scopes[1]?'지정한 화부터 이후 집필 때도 참조해요.':
        '입력하면 자동 저장됩니다. 다음 의견은 ‘새 의견’으로 시작하세요.';
    }
    function save() {
      let f=id&&find(id);
      if(!fields.의견.trim()){
        if(f && !old){
          get().data.피드백.splice(notes().indexOf(f),1);
          id=undefined;get().changed();
        }
        if(old)q('.fb-hint').textContent='빈 내용은 저장되지 않습니다. 의견을 지우려면 철회하세요.';
        return;
      }
      if(id&&!f){get().toast('다른 화면에서 의견이 변경되었습니다.');return}
      if(!f) {
        id=get().uid();
        f={id,화:n,작성:get().now(),...fields};
        (get().data.피드백??=[]).push(f);
      } else {
        if(same(f,fields))return;
        if(old&&!logged){
          (f.이력??=[]).push({...Object.fromEntries(Object.keys(fields).map(k=>[k,f[k]||''])),상태:f.상태,수정:f.수정,근거:f.근거||''});
          logged=true;
        }
        Object.assign(f,fields);
      }
      changeStatus(f,'미처리','');hint();get().changed();
    }
    function scope(){
      box.querySelectorAll('.fb-scopes button').forEach(b=>b.setAttribute('aria-pressed',String(b.textContent===fields.범위)));
      const target=q('.fb-detail');
      target.innerHTML=fields.범위===scopes[1]?`<div class="fb-row">시작 <select aria-label="적용 시작 화">${get().data.원고.map(r=>`<option value="${esc(r.화)}"${r.화===fields.시작?' selected':''}>${esc(r.화)}화</option>`).join('')}</select>
        <input aria-label="관련 인물" placeholder="인물 (선택)"></div>`:'';
      if(target.firstChild){
        const input=target.querySelector('input');
        input.value=fields.인물;
        input.oninput=()=>{fields.인물=input.value;save()};
        target.querySelector('select').onchange=e=>{fields.시작=e.target.value;save()};
      }
      hint();
    }
    function quote(){
      const out=q('.fb-quote');
      out.innerHTML=fields.인용?`<blockquote>${esc(fields.인용)}</blockquote><button class="fb-soft">인용 빼기</button>`:'';
      if(out.firstChild)action(out.querySelector('button'),()=>{fields.앞=fields.뒤=fields.인용='';quote();save()});
    }
    box.querySelectorAll('.fb-scopes button').forEach(b=>action(b,()=>{
      fields.범위=b.textContent;
      if(fields.범위!==scopes[1]){fields.시작=n;fields.인물=''}
      scope();save();
    }));
    action(q('.fb-cite'),()=>{
      const p=document.getElementById('paper');
      if(!p||p.selectionStart===p.selectionEnd){get().toast('원고에서 인용할 부분을 먼저 선택하세요.');return}
      const a=p.selectionStart,b=p.selectionEnd;
      fields.인용=p.value.slice(a,b);
      fields.앞=p.value.slice(Math.max(0,a-40),a);
      fields.뒤=p.value.slice(b,b+40);
      quote();save();ta.focus();
    });
    ta.oninput=()=>{fields.의견=ta.value;save()};
    action(q('.fb-done'),()=>{if(!old&&!fields.의견.trim()){ta.focus();return}done()});
    quote();scope();
  }
  function card(f,repaint){
    const el=document.createElement('div');
    el.className='fb-card';
    const off=f.상태==='철회';
    const meta=f.범위===scopes[1]?` · ${esc(f.시작||f.화)}화부터${f.인물?' · '+esc(f.인물):''}`:'';
    el.innerHTML=`<div class="fb-row fb-split"><button class="fb-soft fb-go">${esc(f.화)}화 ↗</button>
      <span class="fb-meta">${stamp(f.수정)}</span><span class="fb-badge">${f.범위===scopes[2]&&!off?'참고':esc(f.상태)}</span></div>
      <div class="fb-meta">${esc(f.범위)}${meta}</div>
      ${f.인용?`<blockquote>${esc(f.인용)}</blockquote>${locate(f)<0?'<div class="fb-alert">인용 위치 확인 필요</div>':''}`:''}
      <p>${esc(f.의견)}</p>${f.근거?`<div class="fb-meta">처리 기록 · ${esc(f.근거)}</div>`:''}
      ${f.이력?.length?`<details><summary>이전 의견 ${f.이력.length}개</summary>${f.이력.map(v=>`<p class="fb-meta">${stamp(v.수정)} · ${esc(v.범위)}<br>${esc(v.의견)}</p>`).join('')}</details>`:''}
      <div class="fb-row fb-actions">${off?'':'<button class="fb-edit-btn">수정</button>'}<button class="fb-withdraw">${off?'복원':'철회'}</button></div>`;
    action(el.querySelector('.fb-go'),async()=>{
      await get().openEpisode(f.화);
      const p=document.getElementById('paper'),i=locate(f);
      if(p&&i>=0){p.focus();p.setSelectionRange(i,i+f.인용.length)}
    });
    if(!off)action(el.querySelector('.fb-edit-btn'),()=>{
      const box=document.createElement('div');el.replaceChildren(box);
      drawComposer(box,f.화,find(f.id),repaint);box.querySelector('textarea').focus();
    });
    action(el.querySelector('.fb-withdraw'),()=>{
      const active=find(f.id);if(!active)return;
      changeStatus(active,off?'미처리':'철회',off?'작가가 복원함':'작가가 철회함');
      get().changed();repaint();
    });
    return el;
  }
  function comparison(a,b){
    let i=0,j=0;
    while(i<a.length&&a[i]===b[i])i++;
    while(j<Math.min(a.length,b.length)-i&&a[a.length-j-1]===b[b.length-j-1])j++;
    function marked(s){
      const end=s.length-j;
      return (i>60?'…':'')+esc(s.slice(Math.max(0,i-60),i))+'<mark>'+esc(s.slice(i,end))+'</mark>'+esc(s.slice(end,end+60))+(j>60?'…':'');
    }
    return `<div class="fb-meta">기존 원고</div><div class="fb-old">${marked(a)}</div><div class="fb-meta">수정안</div><div class="fb-new">${marked(b)}</div>
      <details><summary>전체 원고 대조</summary><div class="fb-old">${esc(a)}</div><div class="fb-new">${esc(b)}</div></details>`;
  }
  function stale(p){
    return !episode(p.화)||episode(p.화).본문!==p.이전||(p.피드백||[]).some(id=>{
      const f=find(id);
      return !f||f.상태==='철회'||(p.의견판?.[id]?p.의견판[id]!==f.수정:f.상태==='미처리');
    });
  }
  function proposal(p){
    const el=document.createElement('details');
    const pending=p.상태==='검토중', undo=p.상태==='채택'&&!p.되돌림&&episode(p.화)?.본문===p.이후;
    el.className='fb-card';el.open=pending;
    el.innerHTML=`<summary>${esc(p.화)}화 수정안 · ${p.되돌림?'되돌림':esc(p.상태)}</summary>
      <p>${esc(p.이유)}</p>${comparison(p.이전,p.이후)}
      ${pending&&stale(p)?'<div class="fb-alert">원고 또는 의견이 바뀌어 재검토가 필요합니다. 새 수정안을 요청하세요.</div>':''}
      <div class="fb-row">${pending?'<button class="primary fb-accept">수정안 채택</button><button class="fb-reject">거절</button>':undo?'<button class="fb-undo">채택 되돌리기</button>':''}</div>`;
    function decide(mode){
      const x=proposals().find(v=>v.id===p.id),r=episode(p.화);
      const revert=mode==='되돌림',accept=mode==='채택';
      if(!r||!x||x.상태!==(revert?'채택':'검토중')||accept&&stale(x)||revert&&(x.되돌림||r.본문!==x.이후)){
        get().toast('원고나 의견이 변경되어 적용할 수 없습니다.');return;
      }
      if(mode!=='거절'){
        if(!get().confirm(revert?'선택한 수정안 적용 전 원고로 되돌릴까요?':'수정안을 원고에 반영할까요? 회차 확정은 별도로 진행합니다.'))return;
        r.본문=revert?x.이전:x.이후;
        r.재검토='필요';
        if(['확정','계획'].includes(r.상태))r.상태='검토';
      }
      if(revert)x.되돌림=get().now();else x.상태=mode;
      x.처리일=get().now();
      for(const id of x.피드백||[]){
        const f=find(id);
        if(!f||f.상태==='철회'||(!accept&&!revert&&(f.상태!=='제안됨'||(x.의견판?.[id]&&x.의견판[id]!==f.수정)))||(revert&&(f.상태!=='반영'||(x.채택판?.[id]&&x.채택판[id]!==f.수정))))continue;
        changeStatus(f,accept?'반영':revert?'미처리':'보류',`${p.화}화 수정안 ${mode} · ${p.이유}`);
        if(accept)(x.채택판??={})[id]=f.수정;
      }
      get().changed();get().render();get().toast('수정안 '+mode);
    }
    if(pending){
      el.querySelector('.fb-accept').disabled=stale(p);
      action(el.querySelector('.fb-accept'),()=>decide('채택'));action(el.querySelector('.fb-reject'),()=>decide('거절'));
    }else if(undo)action(el.querySelector('.fb-undo'),()=>decide('되돌림'));
    return el;
  }
  window.feedbackPanel=(host,all=false)=>{
    const n=get().current?.화;
    const wrap=document.createElement('div');wrap.className='fb-surface';
    host.replaceChildren(wrap);
    const rev=document.createElement('div'),list=document.createElement('div');
    let query='',status='',scope='';
    if(all){
      const controls=document.createElement('div');controls.className='fb-filter fb-row';
      controls.innerHTML=`<input type="search" aria-label="피드백 검색" placeholder="회차, 의견, 인용, 인물 검색"><select aria-label="피드백 범위"><option value="">모든 범위</option>${opts(scopes)}</select><select aria-label="처리 상태"><option value="">모든 상태</option>${opts(states)}</select>`;
      controls.children[0].oninput=e=>{query=e.target.value.toLowerCase().trim();refresh()};
      controls.children[1].onchange=e=>{scope=e.target.value;refresh()};
      controls.children[2].onchange=e=>{status=e.target.value;refresh()};
      wrap.append(controls);
    } else {
      const box=document.createElement('div');
      wrap.append(box);
      function next(){drawComposer(box,n,null,next);refresh();box.querySelector('textarea').focus()}
      drawComposer(box,n,null,next);
    }
    wrap.append(rev,list);
    function refresh(){
      const match=f=>(all||f.화===n)&&(!scope||scope===f.범위)&&(!status||status===f.상태&&(status!=='미처리'||f.범위!==scopes[2]))&&(!query||[f.화+'화',f.의견,f.인용,f.인물,f.근거].join(' ').toLowerCase().includes(query));
      const rows=notes().filter(match).slice().reverse().sort((a,b)=>(Date.parse(b.수정)||0)-(Date.parse(a.수정)||0));
      const ids=new Set(rows.map(f=>f.id));
      const items=proposals().filter(p=>(all||p.화===n)&&(!scope&&!status&&!query||(p.피드백||[]).some(id=>ids.has(id)))).reverse();
      rev.replaceChildren();
      if(items.length){
        rev.innerHTML='<div class="fb-head">수정안과 변경 이력</div>';items.forEach(p=>rev.append(proposal(p)));
      }
      list.innerHTML=`<div class="fb-head">${all?'전체 의견':'이 화의 의견'} <span class="fb-badge">${rows.length}</span></div>`;
      const grid=document.createElement('div');if(all)grid.className='fb-list-wide';
      list.append(grid);rows.forEach(f=>grid.append(card(f,refresh)));
      if(!rows.length)grid.innerHTML='<div class="fb-hint">'+(all?'조건에 맞는 의견이 없습니다.':'‘새 의견’을 누르거나 회차를 다시 열면 작성한 의견이 여기에 모입니다.')+'</div>';
    }
    refresh();
  };
})();
