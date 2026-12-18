// 자료실은 원본 배열을 직접 참조한다. 연결된 작품 자료는 원문을 바꾸지 않고 탐색한다.
(() => {
  'use strict'
  const fields = {
    인물:['이름','출생','소속','상태','설정','관계','변화'],
    장소:['지명','구분','위도','경도','메모'],
    세계관:['항목','상태','내용'],
    복선:['단서','첫등장','회수','공개 범위','진전','실제 회수'],
    연표:['연도','월','일','장소','인물','사건','비공개','상태'],
    지식:['인물','시점','아는 사실','한계'],
    플롯:['범위','장','계획'],
    근거:['구분','자료','링크'],
    검토:['주제','판정','처리 제안']
  }
  const large = new Set(['메모','설정','변화','관계','진전','실제 회수','공개 범위','내용','계획','아는 사실','한계','비공개','처리 제안'])
  const hint = {
    인물:'성격과 배경은 설정에, 달라진 점은 해당 회차와 함께 변화에 적으세요.',
    연표:'여러 인물은 띄어쓰기로 구분하세요. 날짜를 모르면 해당 칸을 비워 두세요.',
    복선:'처음 계획한 시점과 실제로 단서를 회수한 장면을 구분해 기록하세요.',
    지식:'그때 그 인물이 직접 알게 된 사실과 아직 모르는 사실을 구분하세요.',
    플롯:'회차 범위가 같은 원고가 아래에 연결됩니다. 범위는 1~6처럼 입력하세요.',
    장소:'이동 지도는 입력한 위도와 경도를 기준으로 그립니다.',
    근거:'https로 시작하는 자료 링크는 새 창에서 열 수 있습니다.'
  }
  const CSS = `
  .lib3 { --arm:#17473f; --edge:#dedfd4; --sub:#636f69; --paper:#fffef8; color:#233f38; width:100%; min-width:0; font-size:15px; line-height:1.6; text-align:left; overflow-wrap:anywhere }
  .lib3 * { box-sizing:border-box; min-width:0 }
  .lib3 .lrow { display:flex; align-items:center; flex-wrap:wrap; gap:8px; margin:0 0 14px }
  .lib3 .ltabs { border-bottom:1px solid var(--edge); padding:0 0 10px; gap:4px }
  .lib3 .ltabs button { border:1px solid transparent; background:none; padding:6px 12px; font-size:14px; color:#44544c; border-radius:6px }
  .lib3 button:hover { color:var(--arm); background:#edf2eb }
  .lib3 .ltabs button[aria-pressed=true],.lib3 button.primary { background:var(--arm); color:white }
  .lib3 .lrow input { flex:1; min-width:120px; max-width:480px }
  .lib3 .lrow b { margin-right:auto; font-size:17px }
  .lib3 .lsplit { display:grid; grid-template-columns:minmax(215px, .8fr) minmax(0, 2fr); gap:18px; align-items:start }
  .lib3 .lpane { border:1px solid var(--edge); border-radius:11px; background:var(--paper); padding:clamp(13px,2.1vw,26px) }
  .lib3 .llist { max-height:64vh; overflow-y:auto; padding:0 }
  .lib3 .llist button,.lib3 .lentry { width:100%; text-align:left; color:var(--arm); padding:13px 16px; border:0; border-radius:0; border-bottom:1px solid var(--edge); background:none; display:block; white-space:normal; line-height:1.6; box-shadow:none; overflow-wrap:anywhere }
  .lib3 .llist button:hover,.lib3 .lentry:hover { background:#f1f5ef }
  .lib3 .llist button[aria-pressed=true] { background:#e4eee7; box-shadow:inset 4px 0 var(--arm) }
  .lib3 .llist span { display:block; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; font-size:13px; color:var(--sub) }
  .lib3 .lfields { display:grid; grid-template-columns:1fr 1fr; gap:13px; margin:16px 0 }
  .lib3 label { display:block; color:#51605a; line-height:1.7; font-size:13px; font-weight:600 }
  .lib3 label.wide { grid-column:1/-1 }
  .lib3 input,.lib3 textarea,.lib3 select { display:block; width:100%; background:#fff; font-family:inherit; font-size:15px; line-height:1.65; font-weight:400; color:#1d3831; border:1px solid #d4dad1; border-radius:6px; padding:8px 10px; resize:vertical }
  .lib3 select { width:auto; max-width:100% }
  .lib3 input:focus,.lib3 textarea:focus { outline:2px solid #99b7ab }
  .lib3 .lnote { font-size:13px; color:var(--sub); line-height:1.7 }
  .lib3 .lwarn { color:#98442c }
  .lib3 .lbot { border-top:1px solid var(--edge); margin-top:17px; padding-top:14px }
  .lib3 .lbot button { margin:0 6px 6px 0; font-size:13px; white-space:normal; overflow-wrap:anywhere;text-align:left }
  .lib3 a { display:inline-block; color:var(--arm); text-decoration:underline; font-size:13px; padding:5px }
  .lib3 .lroute { display:grid; grid-template-columns:1.45fr 1fr; align-items:start; gap:15px }
  .lib3 .lroute svg { width:100%; display:block; margin:10px 0 }
  .lib3 .lstop { padding:8px 0; border-bottom:1px solid var(--edge) }
  .lib3 .lstop button { padding:0; color:var(--arm); font-weight:600; background:transparent; border:none; white-space:normal; text-align:left }
  .lib3 .lstop button:hover { text-decoration:underline }
  @media(max-width:760px) {
    .lib3 .lsplit,.lib3 .lroute { grid-template-columns:1fr; gap:12px }
    .lib3 .llist { max-height:180px }
    .lib3 .lroute .llist { max-height:none }
    .lib3 .lrow input { order:5; flex-basis:100% }
    .lib3 .ltabs button { padding:5px 8px }
  }`
  const names=r=>(r.인물||'').trim().split(/\s+/).filter(Boolean)
  const label=(k,r)=>({
    인물:r.이름,장소:r.지명,세계관:r.항목,복선:r.단서,지식:[r.인물,r.시점].filter(Boolean).join(' · '),
    연표:[r.연도&&r.연도+'년',r.사건].filter(Boolean).join(' '),검토:r.주제,플롯:[r.범위&&r.범위+'화',r.장].filter(Boolean).join(' '),근거:r.자료
  })[k] || '새 기록'
  const details=(k,r)=>({인물:[r.소속,r.상태],장소:[r.구분,r.메모],세계관:[r.상태,r.내용],복선:[r.첫등장,r['실제 회수']?'회수 완료':r.회수],지식:[r['아는 사실']],연표:[r.장소,r.인물],검토:[r.판정],플롯:[r.계획],근거:[r.구분]})[k].filter(Boolean).join(' · ')
  const valid=l=>l&&String(l.위도??"").trim()&&String(l.경도??"").trim()&&Math.abs(+l.위도)<=90&&Math.abs(+l.경도)<=180
  const distance=(a,b)=>{
    const rad=Math.PI/180
    const h=Math.sin((a.위도-b.위도)*rad/2)**2+Math.cos(a.위도*rad)*Math.cos(b.위도*rad)*Math.sin((a.경도-b.경도)*rad/2)**2
    return 12742*Math.asin(Math.sqrt(Math.min(1,h)))
  }
  let tab='인물', pick=0, query='', selectedName='남궁현'
  window.libraryPanel=(host,section)=>{
    const app=window.app,d=app.data
    if(!document.getElementById('lib3-css')){
      const style=document.createElement('style');style.id='lib3-css';style.textContent=CSS;document.head.append(style)
    }
    const tabs=[...Object.keys(fields),'지도','검사']
    if(tabs.includes(section)&&section!==tab){tab=section;pick=0;query=''}
    const el=(parent,tag,cls='',text='')=>{
      const item=document.createElement(tag);if(cls)item.className=cls;item.textContent=text;parent.append(item);return item
    }
    const btn=(parent,text,click,cls='')=>{
      const b=el(parent,'button',cls,text);b.type='button';b.addEventListener('click',click);return b
    }
    const link=(parent,text,url)=>{
      const a=el(parent,'a','',text);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a
    }
    function go(t,i=0){
      tab=t;pick=i;query=''
      window.libraryPanel(host)
    }
    host.replaceChildren()
    const base=el(host,'div','lib3'),tabsBar=el(base,'div','lrow ltabs')
    tabs.forEach(t=>btn(tabsBar,t,()=>go(t)).setAttribute('aria-pressed',String(t===tab)))
    if(tab==='지도')return map()
    if(tab==='검사')return check()
    const k=tab,rows=d[k],tools=el(base,'div','lrow'),count=el(tools,'b'),search=el(tools,'input')
    search.type='search';search.placeholder=k+' 검색';search.value=query;search.setAttribute('aria-label',search.placeholder)
    const split=el(base,'div','lsplit'),list=el(split,'div','lpane llist'),card=el(split,'div','lpane')
    let currentButton
    function matches(){
      const term=query.trim().toLocaleLowerCase()
      return rows.map((r,i)=>i).filter(i=>!term||Object.values(rows[i]).join(' ').toLocaleLowerCase().includes(term))
    }
    function listRows(){
      const hits=matches()
      count.textContent=k+' '+(query?hits.length+' / ':'')+rows.length+'건'
      if(!hits.includes(pick))pick=hits.length?hits[0]:-1
      list.replaceChildren()
      if(!hits.length)el(list,'div','lentry',query?'검색 결과가 없습니다.':'아직 기록이 없습니다.')
      hits.forEach(i=>{
        const b=btn(list,'',()=>{
          pick=i;currentButton?.setAttribute('aria-pressed','false')
          currentButton=b;b.setAttribute('aria-pressed','true');edit(rows[i])
        })
        b.setAttribute('aria-pressed',String(pick===i))
        el(b,'strong','',label(k,rows[i]));el(b,'span','',details(k,rows[i]))
        if(i===pick)currentButton=b
      })
      if(pick!==-1)list.scrollTop=Math.max(0,currentButton.offsetTop-list.firstElementChild.offsetTop-35)
      edit(rows[pick])
    }
    search.oninput=()=>{query=search.value;listRows()}
    btn(tools,'＋ '+k+' 추가',()=>{
      search.value=query='';listRows()
      currentButton?.setAttribute('aria-pressed','false')
      pick=rows.length
      const r=Object.fromEntries(fields[k].map(f=>[f,'']))
      edit(r,true);card.querySelector('input,textarea')?.focus()
    },'primary')
    listRows()
    function edit(r,fresh=false){
      card.replaceChildren()
      if(!r){el(card,'div','lnote','기록을 선택하거나 새로 추가하세요.');return}
      const priorKey=r[fields[k][0]]
      const head=el(card,'div','lrow'),title=el(head,'b','',label(k,r))
      if(k==='인물')btn(head,'이동 보기',()=>{selectedName=r.이름;go('지도')},'small')
      btn(head,fresh?'취소':'삭제',()=>{
        const i=rows.indexOf(r)
        if(i<0)return listRows()
        const refs=k==='인물'?d.연표.filter(x=>names(x).includes(r.이름)).length+d.지식.filter(x=>x.인물===r.이름).length:
          k==='장소'?d.연표.filter(x=>x.장소===r.지명).length:k==='플롯'?d.원고.filter(x=>x.범위===r.범위).length:0
        if(refs&&r[fields[k][0]].trim()&&!rows.some(x=>x!==r&&x[fields[k][0]]===r[fields[k][0]]))return app.toast('연결된 기록 '+refs+'건을 먼저 확인하고 연결을 바꿔 주세요.')
        if(!app.confirm('‘'+label(k,r)+'’ 기록을 삭제할까요? 관련 원고의 문장은 그대로 유지됩니다.'))return
        rows.splice(i,1);pick=Math.max(0,i-1);app.changed();listRows()
      },'small lwarn')
      if(hint[k])el(card,'div','lnote',hint[k])
      const form=el(card,'div','lfields'),warning=el(card,'div','lnote lwarn'),related=el(card,'div','lbot')
      const keys=[...new Set([...fields[k],...Object.keys(r).filter(f=>f!=='id'&&typeof r[f]==='string')])]
      for(const f of keys){
        const multiline=large.has(f)||(r[f]?.length>40&&f!=='링크')
        const lab=el(form,'label',multiline||['링크','사건','자료'].includes(f)?'wide':'',f)
        const input=el(lab,multiline?'textarea':'input');input.value=r[f]??''
        if(multiline)input.rows=['설정','계획','내용'].includes(f)?4:2
        if(k==='연표'&&f==='장소'||k==='지식'&&f==='인물'){
          const dl=el(form,'datalist');dl.id='lib-values-'+f;input.setAttribute('list',dl.id)
          for(const x of d[f])el(dl,'option').value=x[f==='장소'?'지명':'이름']
        }
        input.oninput=()=>{
          if(fresh){
            if(!input.value.trim())return
            fresh=false;rows.push(r);head.lastElementChild.textContent='삭제'
            count.textContent=k+' '+rows.length+'건'
            if(rows.length===1)list.replaceChildren()
            currentButton=btn(list,'',()=>{listRows()})
            currentButton.setAttribute('aria-pressed','true')
            el(currentButton,'strong');el(currentButton,'span');list.scrollTop=list.scrollHeight
          }
          r[f]=input.value
          title.textContent=currentButton.firstChild.textContent=label(k,r)
          currentButton.lastChild.textContent=details(k,r)
          app.changed()
        }
        input.onchange=()=>showRelated()
      }
      function showRelated(){
        related.replaceChildren();warning.textContent=''
        if(k==='근거'&&/^https:\/\//i.test(r.링크))link(related,'원자료 열기 ↗',r.링크)
        if(!['인물','장소','복선','플롯'].includes(k)){related.hidden=!related.childElementCount;return}
        const key=fields[k][0],keyword=(r[key]||"").trim()
        related.hidden=!keyword
        if(!keyword||rows.some(x=>x!==r&&(x[key]||"").trim()===keyword)){
          if(!fresh)warning.textContent=key+' 입력값이 비어 있거나 다른 항목과 겹칩니다.'
          return
        }
        if(['인물','장소','플롯'].includes(k)&&priorKey&&priorKey!==keyword){
          warning.textContent='이전 값 ‘'+priorKey+'’이 들어간 연표와 원고는 그대로입니다. 관련 항목을 확인해 주세요.'
        }
        const refs=[]
        if(k!=='플롯')for(const t of ['연표','지식','복선','검토']){
          if(t===k)continue
          d[t].forEach((x,i)=>{if(Object.values(x).join(' ').includes(keyword))refs.push([t+' · '+label(t,x),()=>go(t,i)])})
        }
        d.원고.forEach(x=>{
          if(k==='플롯'?x.범위===keyword:[x.지시,x.본문,x.요약,x.변화,x.복선기록].some(v=>v?.includes(keyword)))refs.push([x.화+'화',()=>app.openEpisode(x.화)])
        })
        el(related,'p','lnote','관련 기록과 회차 '+refs.length+'건 · 계획 포함')
        refs.forEach(([name,action])=>btn(related,name,action,'small'))
      }
      showRelated()
    }
    function map(){
      const top=el(base,'div','lrow');el(top,'b','','인물별 이동 기록')
      const sel=el(top,'select');sel.setAttribute('aria-label','이동 경로를 볼 인물')
      for(const x of d.인물)if(x.이름)el(sel,'option','',x.이름)
      if(d.인물.some(x=>x.이름===selectedName))sel.value=selectedName
      selectedName=sel.value;sel.onchange=()=>{selectedName=sel.value;go('지도')}
      const person=d.인물.find(x=>x.이름===selectedName)
      const pts=d.연표.map((r,i)=>({r,i,l:d.장소.find(x=>x.지명===r.장소)})).filter(p=>names(p.r).includes(selectedName))
      if(!pts.length)return el(base,'div','lpane','연표에 이 인물의 이동 기록이 없습니다.')
      const layout=el(base,'div','lroute'),chart=el(layout,'div','lpane'),route=el(layout,'div','lpane llist')
      const coords=pts.filter(p=>valid(p.l)),x=coords.map(p=>+p.l.경도),y=coords.map(p=>+p.l.위도)
      const lo=Math.min(...x,105),hi=Math.max(...x,117),bottom=Math.min(...y,30),up=Math.max(...y,37)
      const pos=l=>[34+580*(l.경도-lo)/(hi-lo),36+340*(up-l.위도)/(up-bottom)]
      let edges='',dots='',last=null
      pts.forEach(({r,i,l},j)=>{
        const box=el(route,'div','lentry')
        btn(box,(j+1)+' · '+[r.연도+'년',r.월&&r.월+'월',r.일&&r.일+'일',r.장소].filter(Boolean).join(' '),()=>go('연표',i))
        el(box,'div','',r.사건)
        const info=[r.상태,person?.출생&&Number.isFinite(r.연도-person.출생)&&(r.연도-person.출생)+'세',!valid(l)?'좌표 없음':last&&Math.round(distance(last,l))+' km 직선']
        el(box,'span','lnote',info.filter(Boolean).join(' · '))
        if(!valid(l)){last=null;return}
        link(box,'현대 지도 ↗','https://www.openstreetmap.org/?mlat='+(+l.위도)+'&mlon='+(+l.경도)+'#map=9/'+(+l.위도)+'/'+(+l.경도))
        const [cx,cy]=pos(l)
        if(last)edges+='<path d="M'+pos(last)+' L'+[cx,cy]+'" stroke="#bd805d" stroke-width="2" stroke-dasharray="5 3"/>'
        dots+='<circle cx="'+cx+'" cy="'+cy+'" r="15" fill="'+(l.구분==='가상'?'#98442c':'#17473f')+'"/><text x="'+cx+'" y="'+(cy+6)+'" fill="#fff" text-anchor="middle" font-size="16">'+(j+1)+'</text>'
        last=l
      })
      el(chart,'b','',selectedName+' · '+pts.length+'건')
      if(coords.length)chart.insertAdjacentHTML('beforeend','<svg role="img" aria-label="위경도별 이동 경로" viewBox="0 0 650 410"><defs><pattern id="lib-grid" width="41" height="41" patternUnits="userSpaceOnUse"><path d="M0 41 V0 H41" stroke="#cbd8d1" fill="none"/></pattern></defs><rect width="650" height="410" fill="url(#lib-grid)"/><text x="8" y="24">↑ 북</text>'+edges+dots+'</svg>')
      el(chart,'p','lnote','계획을 포함한 연표 순서입니다. 붉은 점은 가상 장소이며 겹친 지점에는 마지막 번호가 보입니다. 선은 두 지점 간 직선이고 현대 지도는 인터넷으로 열립니다. 나이는 연도 차이로 계산합니다.')
    }
    function check(){
      const problems=[],places=new Map(),people=new Map(),prev=new Map(),days=new Map()
      const err=(s,t,i)=>problems.push([s,()=>go(t,i)])
      for(const [type,id,lookup] of [['인물','이름',people],['장소','지명',places]]){
        d[type].forEach((r,i)=>{
          if(!r[id]?.trim()||lookup.has(r[id]))err(type+' · 누락 또는 중복 '+r[id],type,i)
          lookup.set(r[id],r)
          if(type==='장소'&&(r.위도||r.경도)&&!valid(r))err('좌표 확인 · '+r[id],type,i)
          if(type==='인물'&&r.출생&&!/^\d+$/.test(r.출생))err('출생 연도 확인 · '+r[id],type,i)
        })
      }
      for(const r of d.원고){
        const warn=s=>problems.push([r.화+'화 · '+s,()=>app.openEpisode(r.화)])
        if(!r.본문.trim()){if(r.상태==='확정')warn('확정된 본문 없음');continue}
        const missed=['요약','변화','다음','기대','보상','공개','속사정','화말','첫장면','복선기록'].filter(f=>!r[f]?.trim())
        if(missed.length)warn('미기록 항목 '+missed.join(', '))
        if(r.재검토==='필요')warn('원고 수정 후 기록 확인 필요')
      }
      const stamp=(r,end=false)=>{
        let date=new Date(0);date.setUTCFullYear(+r.연도,+r.월-(end&&!r.일?0:1),r.일?+r.일:end?0:1);return date
      }
      d.지식.forEach((r,i)=>{ for(const name of names(r))if(!people.has(name))err('지식 · 미등록 인물 '+name,'지식',i) })
      d.연표.forEach((r,i)=>{
        const place=places.get(r.장소),report=msg=>err((r.사건||'연표 '+(i+1))+' · '+msg,'연표',i)
        if(!place)report('미등록 장소 '+r.장소)
        const ok=/^\d+$/.test(r.연도)&&+r.연도>0&&(!r.월||(/^\d+$/.test(r.월)&&+r.월>=1&&+r.월<=12))&&(!r.일||(r.월&&/^\d+$/.test(r.일)&&stamp(r).getUTCDate()===+r.일))
        if(!ok)report('날짜 확인')
        for(const name of names(r)){
          const p=people.get(name)
          if(!p)report('미등록 인물 '+name)
          if(!ok)continue
          if(p?.출생&&+p.출생>+r.연도)report(name+' 출생 전 등장')
          if(r.일&&r.장소!=='미정'){
            const id=name+'|'+(+stamp(r))
            if(days.has(id)&&days.get(id)!==r.장소)report(name+' 같은 날 두 장소에 등장')
            days.set(id,r.장소)
          }
          const before=prev.get(name)
          if(before){
            const a=before.r,b=before.place
            if(+a.연도>+r.연도||(a.월&&r.월&&stamp(a)>stamp(r,true)))report(name+' 연표 순서 확인')
            if(a.월&&r.월&&valid(b)&&valid(place)){
              const km=distance(b,place),available=1+(stamp(r,true)-stamp(a))/86400000
              if(available>0&&km>available*40)report(name+' 이동 시간 확인 · '+Math.round(km)+' km')
            }
          }
          prev.set(name,{r,place})
        }
      })
      const pane=el(base,'div','lpane'),head=el(pane,'div','lrow')
      el(head,'b','','자동 검사 · '+problems.length+'건');btn(head,'편집자 검토 '+d.검토.length+'건',()=>go('검토'))
      el(pane,'p','lnote','연표 '+d.연표.length+'건 중 '+d.연표.filter(r=>!r.일).length+'건은 날짜 미정입니다. 날짜가 겹치는지 비교할 때는 일자가 있는 기록만 사용합니다. 이동 시간은 직선거리와 하루 40 km를 기준으로 계산합니다. 본문 속 설정과 감정의 흐름은 별도 확인이 필요합니다.')
      if(!problems.length)el(pane,'b','','입력된 조건에서 발견된 충돌이 없습니다.')
      for(const [s,action] of problems)btn(pane,s+' ↗',action,'lentry lwarn')
    }
  }
})()
