/* HYBRIX nube: cuentas (Firebase Auth) + base de datos en línea (Firestore) + control de membresía.
   Se activa solo si config.js trae firebase.apiKey. Si no, la app sigue con local.js (datos en el celular). */
(function(){
  const CFG=window.HX_CONFIG||{};const FB=CFG.firebase||{};
  if(window.claude&&window.claude.use)return;
  if(!FB.apiKey||!FB.projectId)return;
  const V='10.12.2',SDK=['app','auth','firestore'].map(n=>`https://www.gstatic.com/firebasejs/${V}/firebase-${n}-compat.js`);
  const loadJS=src=>new Promise((ok,ko)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>ko(new Error('sdk'));document.head.appendChild(s)});
  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const DAY=864e5,fmt=ms=>new Date(ms).toLocaleDateString('es-MX',{day:'numeric',month:'short',year:'numeric'});
  const ADMIN=(CFG.adminEmail||'').trim().toLowerCase();
  let auth,fs,ME=null,MEM=null,unsubMem=null,FREE=false;
  const HX={ready:false};window.HXCLOUD=HX;
  const normCode=v=>String(v||'').toUpperCase().replace(/[^A-Z0-9-]/g,'').slice(0,12);
  let URLCODE='';try{URLCODE=normCode(new URLSearchParams(location.search).get('coach'))}catch(e){}

  /* ---------- estilos ---------- */
  const css=`#hxGate{position:fixed;inset:0;z-index:9999;background:radial-gradient(120% 70% at 85% 0%,#17303a 0%,#0E1720 60%);color:#fff;font-family:Inter,system-ui,sans-serif;overflow-y:auto;display:flex;justify-content:center;padding:calc(28px + env(safe-area-inset-top)) 20px 40px}
#hxGate .in{width:100%;max-width:400px;display:flex;flex-direction:column;gap:14px;margin:auto 0}
#hxGate .lg{display:flex;align-items:center;gap:12px;margin-bottom:6px}#hxGate .lg img{width:54px;height:54px;border-radius:12px}#hxGate .lg b{font-size:24px;letter-spacing:7px;font-weight:800}#hxGate .lg b i{color:#6FC2B7;font-style:normal}
#hxGate h1{font-size:28px;line-height:1.1;margin:6px 0 0;font-weight:800}#hxGate p{color:#b9c7cc;margin:0;line-height:1.5;font-size:15px}
#hxGate .tabs{display:grid;grid-template-columns:1fr 1fr;background:#0a1118;border:1px solid #24343c;border-radius:12px;padding:4px}
#hxGate .tabs button{background:none;border:0;color:#b9c7cc;padding:11px;border-radius:9px;font:600 15px Inter,sans-serif;cursor:pointer}#hxGate .tabs button[aria-pressed=true]{background:#6FC2B7;color:#0E1720}
#hxGate label{display:flex;flex-direction:column;gap:6px;font-size:13px;color:#b9c7cc;font-weight:600}
#hxGate input{background:#0a1118;border:1px solid #2a3d45;border-radius:10px;color:#fff;font:16px Inter,sans-serif;padding:13px 14px;outline:none}#hxGate input:focus{border-color:#6FC2B7}
#hxGate .b{display:block;width:100%;text-align:center;text-decoration:none;border:0;border-radius:12px;padding:15px;font:800 15px Inter,sans-serif;letter-spacing:.08em;text-transform:uppercase;cursor:pointer;background:#6FC2B7;color:#0E1720}
#hxGate .b.g{background:transparent;color:#6FC2B7;border:1px solid #2f4a52}#hxGate .b:disabled{opacity:.6}
#hxGate .lnk{background:none;border:0;color:#6FC2B7;font:600 14px Inter,sans-serif;cursor:pointer;padding:6px 0;text-align:center}
#hxGate .msg{font-size:14px;min-height:20px;color:#b9c7cc}#hxGate .msg.err{color:#ff8a7a}#hxGate .msg.ok{color:#6FC2B7}
#hxGate .card{background:#0f1c24;border:1px solid #24343c;border-radius:14px;padding:16px;display:flex;flex-direction:column;gap:10px}
#hxGate .pill{align-self:flex-start;background:#3a2a10;color:#f3b54a;border-radius:999px;padding:4px 12px;font-size:12px;font-weight:800;letter-spacing:.1em;text-transform:uppercase}
#hxAdm{position:fixed;inset:0;z-index:9998;background:#0E1720;color:#fff;font-family:Inter,system-ui,sans-serif;display:flex;flex-direction:column}
#hxAdm .hd{display:flex;align-items:center;gap:12px;padding:calc(14px + env(safe-area-inset-top)) 16px 12px;border-bottom:1px solid #24343c}#hxAdm .hd b{flex:1;font-size:19px}
#hxAdm .hd button,#hxAdm .row button,#hxAdm .row a{background:#162630;border:1px solid #2a3d45;color:#fff;border-radius:9px;padding:8px 11px;font:600 13px Inter,sans-serif;cursor:pointer;text-decoration:none}
#hxAdm .row button.ok{background:#6FC2B7;color:#0E1720;border-color:#6FC2B7}#hxAdm .row button.no{color:#ff8a7a}
#hxAdm .ft{display:flex;gap:6px;padding:10px 16px;overflow-x:auto}#hxAdm .ft button{flex:none;background:#162630;border:1px solid #2a3d45;color:#b9c7cc;border-radius:999px;padding:7px 13px;font:600 13px Inter,sans-serif;cursor:pointer}#hxAdm .ft button[aria-pressed=true]{background:#6FC2B7;color:#0E1720;border-color:#6FC2B7}
#hxAdm input{margin:0 16px 8px;background:#0a1118;border:1px solid #2a3d45;border-radius:10px;color:#fff;font:15px Inter,sans-serif;padding:11px 13px}
#hxAdm .ls{flex:1;overflow-y:auto;padding:4px 16px calc(24px + env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:8px}
#hxAdm .row{background:#0f1c24;border:1px solid #24343c;border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:8px}
#hxAdm .row .t{display:flex;justify-content:space-between;gap:8px;align-items:flex-start}#hxAdm .row .t b{font-size:15px}#hxAdm .row .t span{font-size:12px;color:#8aa0a7;display:block;word-break:break-all}
#hxAdm .st{flex:none;border-radius:999px;padding:3px 10px;font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase}
#hxAdm .st.activo{background:#163a35;color:#6FC2B7}#hxAdm .st.pendiente{background:#3a2a10;color:#f3b54a}#hxAdm .st.vencido,#hxAdm .st.baja{background:#3a1717;color:#ff8a7a}
#hxAdm .bt{display:flex;flex-wrap:wrap;gap:6px}#hxAdm .sum{padding:10px 16px 0;color:#8aa0a7;font-size:13px}`;
  const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);

  const logo=`<div class="lg"><img src="icon-192.png" alt=""><b>HYBRI<i>X</i></b></div>`;
  let gate=null;
  function showGate(html){if(!gate){gate=document.createElement('div');gate.id='hxGate';gate.setAttribute('role','dialog');gate.setAttribute('aria-modal','true');(document.body||document.documentElement).appendChild(gate)}gate.innerHTML=`<div class="in">${logo}${html}</div>`;return gate}
  function hideGate(){if(gate){gate.remove();gate=null}}
  const whenBody=()=>new Promise(r=>document.body?r():addEventListener('DOMContentLoaded',r,{once:true}));

  /* ---------- errores en español ---------- */
  const ERR={'auth/invalid-email':'Ese correo no es válido.','auth/missing-password':'Escribe tu contraseña.','auth/weak-password':'La contraseña debe tener al menos 6 caracteres.',
    'auth/email-already-in-use':'Ya hay una cuenta con ese correo. Usa "Entrar".','auth/invalid-credential':'Correo o contraseña incorrectos.','auth/wrong-password':'Correo o contraseña incorrectos.',
    'auth/user-not-found':'No hay cuenta con ese correo.','auth/too-many-requests':'Demasiados intentos. Espera unos minutos.','auth/network-request-failed':'Sin internet. Revisa tu conexión.'};
  const errMsg=e=>ERR[e&&e.code]||'No se pudo. Intenta de nuevo.';

  /* ---------- pantalla de entrar / crear cuenta ---------- */
  function loginScreen(mode=URLCODE?'reg':'login',msg=''){
    const reg=mode==='reg';
    const g=showGate(`<h1>${reg?'Crea tu cuenta':'Entra a tu cuenta'}</h1><p>${reg?'Tus entrenos, tus récords y tu plan quedan guardados en tu cuenta, en cualquier celular.':'Con el correo y contraseña con los que te registraste.'}</p>
      <div class="tabs"><button type="button" data-m="login" aria-pressed="${!reg}">Entrar</button><button type="button" data-m="reg" aria-pressed="${reg}">Crear cuenta</button></div>
      <form id="hxF" novalidate style="display:flex;flex-direction:column;gap:12px">
        ${reg?`<label>Nombre y apellido<input id="hxN" autocomplete="name" required></label><label>WhatsApp (10 dígitos)<input id="hxT" type="tel" inputmode="numeric" autocomplete="tel" placeholder="9991234567"></label><label>Código de tu coach (si te lo dieron)<input id="hxC" autocomplete="off" autocapitalize="characters" maxlength="12" placeholder="Ej. ALLIN-4K7Q" value="${esc(URLCODE)}"></label>`:''}
        <label>Correo<input id="hxE" type="email" autocomplete="email" inputmode="email" required></label>
        <label>Contraseña<input id="hxP" type="password" autocomplete="${reg?'new-password':'current-password'}" minlength="6" required></label>
        <div class="msg${msg?' ok':''}" id="hxM" role="status">${esc(msg)}</div>
        <button class="b" type="submit">${reg?'Crear cuenta':'Entrar'}</button>
      </form>
      ${reg?'':'<button class="lnk" type="button" id="hxR">Olvidé mi contraseña</button>'}`);
    g.querySelectorAll('[data-m]').forEach(b=>b.onclick=()=>loginScreen(b.dataset.m));
    const m=g.querySelector('#hxM'),say=(t,c='err')=>{m.className='msg '+c;m.textContent=t};
    const fr=g.querySelector('#hxR');if(fr)fr.onclick=async()=>{const e=g.querySelector('#hxE').value.trim();if(!e){say('Escribe tu correo arriba y vuelve a tocar aquí.');return}
      try{await auth.sendPasswordResetEmail(e);say('Te mandamos un correo para cambiar tu contraseña. Revisa también spam.','ok')}catch(err){say(errMsg(err))}};
    g.querySelector('#hxF').onsubmit=async ev=>{ev.preventDefault();const btn=ev.target.querySelector('button[type=submit]');
      const e=g.querySelector('#hxE').value.trim(),p=g.querySelector('#hxP').value;
      if(reg){const n=g.querySelector('#hxN').value.trim(),t=g.querySelector('#hxT').value.replace(/\D/g,''),cc=normCode(g.querySelector('#hxC').value);
        if(n.length<3){say('Escribe tu nombre.');return}if(t&&t.length!==10){say('El WhatsApp debe tener 10 dígitos.');return}
        btn.disabled=true;
        if(cc){say('Revisando el código…','ok');HX._code=cc}
        say('Creando tu cuenta…','ok');
        try{HX._pending={name:n,phone:t,code:cc};const c=await auth.createUserWithEmailAndPassword(e,p);try{await c.user.updateProfile({displayName:n})}catch(_){}}catch(err){btn.disabled=false;say(errMsg(err))}}
      else{btn.disabled=true;say('Entrando…','ok');try{await auth.signInWithEmailAndPassword(e,p)}catch(err){btn.disabled=false;say(errMsg(err))}}};
  }

  /* ---------- membresía ---------- */
  const isAdminUser=()=>!!ME&&(MEM&&MEM.role==='admin'||ADMIN&&(ME.email||'').toLowerCase()===ADMIN);
  const isCoachUser=()=>isAdminUser()||!!(MEM&&MEM.role==='coach');
  const isActive=()=>isCoachUser()||!!(MEM&&MEM.status!=='baja'&&FREE)||!!(MEM&&MEM.status==='activo'&&(!MEM.until||MEM.until>Date.now()));
  HX.free=()=>FREE;
  HX.isAdmin=isAdminUser;HX.member=()=>MEM;HX.email=()=>ME&&ME.email;
  HX.logout=async()=>{try{await auth.signOut()}catch(e){}location.reload()};

  function waitScreen(){
    const exp=MEM&&MEM.status==='activo'&&MEM.until&&MEM.until<=Date.now(),baja=MEM&&MEM.status==='baja';
    const wa=CFG.whatsapp?`https://wa.me/${CFG.whatsapp}?text=${encodeURIComponent(`Hola, soy ${MEM&&MEM.name||''} (${ME.email}). ${exp?'Quiero renovar':'Ya pagué'} la app HYBRIX.`)}`:'';
    const g=showGate(`<span class="pill">${exp?'Membresía vencida':baja?'Cuenta pausada':'Falta activar tu cuenta'}</span>
      <h1>${exp?'Renueva para seguir entrenando':baja?'Tu cuenta está pausada':`¡Hola, ${esc((MEM&&MEM.name||'').split(' ')[0])}!`}</h1>
      <p>${exp?`Tu membresía venció el ${fmt(MEM.until)}. Tus entrenos y récords siguen guardados.`:baja?'Habla con el gym para reactivarla. Tus datos siguen guardados.':'Tu cuenta ya está creada. En cuanto el gym confirme tu pago la app se abre sola en este celular.'}</p>
      <div class="card">${CFG.priceText?`<b style="font-size:20px">${esc(CFG.priceText)}</b>`:''}
        ${CFG.payUrl?`<a class="b" href="${esc(CFG.payUrl)}" target="_blank" rel="noopener">Pagar ahora</a>`:'<p>Paga en recepción del gym.</p>'}
        ${wa?`<a class="b g" href="${wa}" target="_blank" rel="noopener">Avisar por WhatsApp que ya pagué</a>`:''}</div>
      ${MEM&&MEM.coachName?`<p style="font-size:13px">Tu coach: ${esc(MEM.coachName)}${MEM.team?' · '+esc(MEM.team):''}</p>`:''}<p style="font-size:13px">Cuenta: ${esc(ME.email)}</p>
      <button class="lnk" type="button" id="hxOut">Cerrar sesión</button>`);
    g.querySelector('#hxOut').onclick=HX.logout;
  }

  function watchMember(resolve){
    if(unsubMem)unsubMem();
    const ref=fs.doc('members/'+ME.uid);let first=true;
    unsubMem=ref.onSnapshot(async s=>{
      if(!s.exists){const p=HX._pending||{};const doc={name:p.name||ME.displayName||'',email:ME.email||'',phone:p.phone||'',status:'pendiente',role:'socio',created:Date.now()};
        const code=p.code||URLCODE;
        if(code){try{const c=await fs.doc('codes/'+code).get();if(c.exists&&c.data().coach){doc.code=code;doc.coach=c.data().coach;doc.coachName=c.data().name||'';if(c.data().team)doc.team=c.data().team}}catch(e){}}
        try{await ref.set(doc)}catch(e){showGate(`<h1>No se pudo crear tu cuenta</h1><p>Revisa tu internet e intenta otra vez.</p><button class="b" onclick="location.reload()">Reintentar</button>`)}return}
      const was=HX.ready&&isActive();MEM=s.data();
      if(isAdminUser()&&MEM.role!=='admin'){try{await ref.update({role:'admin',status:'activo'})}catch(e){}}
      if(isActive()){hideGate();if(!HX.ready){HX.ready=true;resolve()}}
      else if(HX.ready&&was){location.reload()}
      else waitScreen();
      first=false;
    },err=>{showGate(`<h1>Sin conexión</h1><p>No pudimos revisar tu cuenta. Revisa tu internet.</p><button class="b" onclick="location.reload()">Reintentar</button>`)});
  }

  /* ---------- adaptador: misma forma que usa la app ---------- */
  const mapPath=p=>{const m=/^data\/users\/([^/]+)\/(.+)$/.exec(p);if(!m)return p;const rest=m[2];
    return rest.startsWith('sessions')?`u/${m[1]}/${rest}`:`u/${m[1]}/d/${rest}`};
  const wrapCol=c=>{const r=fs.collection(mapPath(c));return r};
  const db={doc:p=>fs.doc(mapPath(p)),collection:c=>wrapCol(c)};
  const user={isOwner:async()=>isAdminUser(),canEdit:async()=>isCoachUser(),can:async()=>true,id:async()=>ME.uid,
    me:async()=>({id:ME.uid,name:(MEM&&MEM.name)||ME.displayName||''}),
    profiles:async ids=>Object.fromEntries(ids.map(i=>[i,{name:''}]))};

  /* ---------- coaches: código para que su gente se registre y lista de sus atletas ---------- */
  HX.uid=()=>ME&&ME.uid;HX.isCoach=isCoachUser;
  HX.myCode=async()=>{if(!isCoachUser())return '';if(MEM&&MEM.myCode)return MEM.myCode;
    const base=(MEM&&MEM.team||MEM&&MEM.name||'HX').normalize('NFD').replace(/[^A-Za-z]/g,'').toUpperCase().slice(0,5)||'HX';
    for(let i=0;i<5;i++){const code=base+'-'+Math.random().toString(36).slice(2,6).toUpperCase(),ref=fs.doc('codes/'+code);
      try{const ex=await ref.get();if(ex.exists)continue;await ref.set({coach:ME.uid,name:(MEM&&MEM.name)||ME.displayName||'Coach',team:(MEM&&MEM.team)||'',at:Date.now()});
        await fs.doc('members/'+ME.uid).update({myCode:code});MEM=Object.assign({},MEM,{myCode:code});return code}catch(e){}}
    throw new Error('code')};
  HX.joinUrl=code=>location.origin+location.pathname+'?coach='+encodeURIComponent(code);
  HX.watchAthletes=cb=>{if(!ME||!isCoachUser())return ()=>{};
    return fs.collection('members').where('coach','==',ME.uid).onSnapshot(s=>cb(s.docs.map(d=>({id:d.id,...d.data()}))),()=>cb(null))};
  HX.claimAthlete=uid=>fs.doc('members/'+uid).update({coach:ME.uid,coachName:(MEM&&MEM.name)||''});
  HX.releaseAthlete=uid=>fs.doc('members/'+uid).update({coach:null,coachName:null});

  /* ---------- panel de socios (admin) ---------- */
  let ADM=null,ALL=[],FILT='pendiente',Q='',CF='';
  const coachesAll=()=>ALL.filter(m=>m.role==='coach'||m.role==='admin').sort((a,b)=>(a.name||'').localeCompare(b.name||'','es'));
  const coachName=id=>{const c=ALL.find(x=>x.id===id);return c?(c.name||c.email):''};
  const stOf=m=>m.role==='admin'?'activo':m.status==='activo'&&m.until&&m.until<=Date.now()?'vencido':m.status||'pendiente';
  function admRender(){if(!ADM)return;
    const rows=ALL.filter(m=>(FILT==='todos'||stOf(m)===FILT||FILT==='coach'&&m.role!=='socio')&&(!CF||(CF==='_none'?!m.coach&&m.role==='socio':m.coach===CF))&&(!Q||(m.name+' '+m.email+' '+m.phone).toLowerCase().includes(Q)))
      .sort((a,b)=>(b.created||0)-(a.created||0));
    const cnt=k=>ALL.filter(m=>stOf(m)===k).length;
    ADM.querySelector('.sum').textContent=`${ALL.length} cuentas · ${cnt('activo')} activas · ${cnt('pendiente')} pendientes · ${cnt('vencido')} vencidas`;
    ADM.querySelectorAll('.ft button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.f===FILT));
    const cs=coachesAll(),sel=ADM.querySelector('#hxCF');sel.innerHTML=`<option value="">Todos los coaches</option><option value="_none">Sin coach</option>`+cs.map(c=>`<option value="${c.id}">${esc(c.name||c.email)}${c.team?' · '+esc(c.team):''} (${ALL.filter(m=>m.coach===c.id).length})</option>`).join('');sel.value=CF;
    const pend=CF&&CF!=='_none'?ALL.filter(m=>m.coach===CF&&stOf(m)==='pendiente').length:0;const bk=ADM.querySelector('#hxBulk');bk.hidden=!pend;bk.textContent=`Activar 1 mes a los ${pend} pendientes de este coach`;
    ADM.querySelector('.ls').innerHTML=rows.length?rows.map(m=>{const s=stOf(m),wa=m.phone?`https://wa.me/52${m.phone}`:'';
      return `<div class="row"><div class="t"><div><b>${esc(m.name||'Sin nombre')}</b><span>${esc(m.email)}${m.phone?' · '+esc(m.phone):''}</span>
        <span>${m.role==='admin'?'Administrador':m.role==='coach'?'Coach'+(m.team?' · '+esc(m.team):''):(m.coach?'Coach: '+esc(coachName(m.coach)||m.coachName||'')+' · ':'')+m.until?(s==='vencido'?'Venció ':'Activa hasta ')+fmt(m.until):'Registrada '+(m.created?fmt(m.created):'')}</span></div><span class="st ${s}">${s}</span></div>
        ${m.role==='admin'?'':`<div class="bt"><button class="ok" data-a="m1" data-u="${m.id}">+1 mes</button><button data-a="m3" data-u="${m.id}">+3 meses</button><button data-a="m12" data-u="${m.id}">+1 año</button>
        ${s==='activo'||s==='vencido'?`<button class="no" data-a="baja" data-u="${m.id}">Pausar</button>`:''}
        <button data-a="coach" data-u="${m.id}">${m.role==='coach'?'Quitar coach':'Hacer coach'}</button>${m.role==='coach'?`<button data-a="team" data-u="${m.id}">Equipo</button>`:`<select data-cs="${m.id}" aria-label="Coach de ${esc(m.name||'')}" style="background:#162630;border:1px solid #2a3d45;color:#fff;border-radius:9px;padding:7px;font:600 13px Inter,sans-serif;max-width:170px"><option value="">Sin coach</option>${coachesAll().map(c=>`<option value="${c.id}"${m.coach===c.id?' selected':''}>${esc(c.name||c.email)}</option>`).join('')}</select>`}${wa?`<a href="${wa}" target="_blank" rel="noopener">WhatsApp</a>`:''}</div>`}</div>`}).join(''):'<p style="color:#8aa0a7;text-align:center;margin-top:30px">No hay cuentas aquí.</p>';
  }
  HX.openAdmin=()=>{if(!isAdminUser())return;if(ADM)return;
    ADM=document.createElement('div');ADM.id='hxAdm';ADM.setAttribute('role','dialog');ADM.setAttribute('aria-label','Socios y pagos');
    ADM.innerHTML=`<div class="hd"><b>Socios y pagos</b><button type="button" id="hxFree"></button><button type="button" id="hxAx">Cerrar</button></div><div class="sum"></div>
      <div class="ft">${[['pendiente','Pendientes'],['activo','Activas'],['vencido','Vencidas'],['baja','Pausadas'],['coach','Coaches'],['todos','Todas']].map(([k,t])=>`<button type="button" data-f="${k}">${t}</button>`).join('')}</div>
      <select id="hxCF" aria-label="Filtrar por coach" style="margin:0 16px 8px;background:#0a1118;border:1px solid #2a3d45;border-radius:10px;color:#fff;font:15px Inter,sans-serif;padding:11px 13px"></select>
      <button type="button" id="hxBulk" hidden style="margin:0 16px 8px;background:#6FC2B7;color:#0E1720;border:0;border-radius:10px;padding:11px;font:800 13px Inter,sans-serif;cursor:pointer"></button>
      <input type="search" placeholder="Buscar por nombre, correo o teléfono" aria-label="Buscar"><div class="ls"></div>`;
    document.body.appendChild(ADM);
    ADM.querySelector('#hxAx').onclick=()=>{if(HX._admUn)HX._admUn();ADM.remove();ADM=null};
    ADM.querySelector('input[type=search]').oninput=e=>{Q=e.target.value.trim().toLowerCase();admRender()};
    const fb=ADM.querySelector('#hxFree'),fbDraw=()=>{fb.textContent=FREE?'Acceso libre: SÍ':'Acceso libre: NO';fb.style.background=FREE?'#6FC2B7':'';fb.style.color=FREE?'#0E1720':''};fbDraw();
    fb.onclick=async()=>{fb.disabled=true;try{await fs.doc('config/app').set({free:!FREE});FREE=!FREE;fbDraw();alertMsg(FREE?'Listo: cualquiera con cuenta entra sin pagar.':'Listo: ahora solo entran cuentas activas.')}catch(e){alertMsg('No se pudo cambiar.')}fb.disabled=false};
    ADM.querySelector('#hxCF').onchange=e=>{CF=e.target.value;if(CF)FILT='todos';admRender()};
    ADM.addEventListener('change',async e=>{const c=e.target.closest('[data-cs]');if(!c)return;const v=c.value;c.disabled=true;
      try{await fs.doc('members/'+c.dataset.cs).update({coach:v||null,coachName:v?coachName(v):null})}catch(err){alertMsg('No se pudo cambiar el coach.')}c.disabled=false});
    ADM.querySelector('#hxBulk').onclick=async e=>{const b=e.target,list=ALL.filter(m=>m.coach===CF&&stOf(m)==='pendiente');if(!list.length)return;b.disabled=true;let ok=0;
      for(let i=0;i<list.length;i+=400){const batch=fs.batch(),d=new Date();d.setMonth(d.getMonth()+1);
        list.slice(i,i+400).forEach(m=>batch.update(fs.doc('members/'+m.id),{status:'activo',until:d.getTime(),paidAt:Date.now(),lastPlan:1}));
        try{await batch.commit();ok+=Math.min(400,list.length-i)}catch(err){}}
      b.disabled=false;alertMsg(ok?`Listo: ${ok} cuentas activadas por 1 mes.`:'No se pudo activar. Revisa tu internet.')};
    ADM.addEventListener('click',async e=>{const f=e.target.closest('[data-f]');if(f){FILT=f.dataset.f;admRender();return}
      const b=e.target.closest('[data-a]');if(!b)return;const m=ALL.find(x=>x.id===b.dataset.u);if(!m)return;const a=b.dataset.a,ref=fs.doc('members/'+m.id);b.disabled=true;
      try{if(a.startsWith('m')){const n=+a.slice(1),base=Math.max(Date.now(),m.status==='activo'&&m.until||0),d=new Date(base);d.setMonth(d.getMonth()+n);
          await ref.update({status:'activo',until:d.getTime(),paidAt:Date.now(),lastPlan:n})}
        else if(a==='baja')await ref.update({status:'baja'});
        else if(a==='coach')await ref.update({role:m.role==='coach'?'socio':'coach'});
        else if(a==='team'){const t=prompt('Equipo o club de este coach (ej. All in Your Mind). Déjalo vacío para quitarlo.',m.team||'');if(t!==null)await ref.update({team:t.trim()})}}
      catch(err){alertMsg('No se pudo guardar. Revisa tu internet.')}b.disabled=false});
    HX._admUn=fs.collection('members').onSnapshot(s=>{ALL=s.docs.map(d=>({id:d.id,...d.data()}));admRender()},()=>{});
    admRender();
  };
  function alertMsg(t){const s=ADM&&ADM.querySelector('.sum');if(s){s.textContent=t;s.style.color=/^Listo/.test(t)?'#6FC2B7':'#ff8a7a';setTimeout(()=>{s.style.color='';admRender()},2500)}}

  /* ---------- arranque ---------- */
  const readyP=(async()=>{
    await whenBody();showGate(`<p>Cargando…</p>`);
    try{if(!window.firebase)for(const u of SDK)await loadJS(u)}catch(e){
      showGate(`<h1>Sin conexión</h1><p>Necesitas internet la primera vez para entrar a tu cuenta.</p><button class="b" onclick="location.reload()">Reintentar</button>`);return new Promise(()=>{})}
    const app=firebase.apps&&firebase.apps.length?firebase.app():firebase.initializeApp(FB);
    auth=firebase.auth();try{auth.languageCode='es'}catch(e){}
    fs=firebase.firestore();try{fs.enablePersistence&&fs.enablePersistence({synchronizeTabs:true}).catch(()=>{})}catch(e){}
    return new Promise(resolve=>{auth.onAuthStateChanged(async u=>{ME=u;if(!u){HX.ready=false;MEM=null;if(unsubMem){unsubMem();unsubMem=null}loginScreen();return}
      try{const c=await fs.doc('config/app').get();if(c.exists)FREE=c.data().free===true;
        else if(ADMIN&&(u.email||'').toLowerCase()===ADMIN){await fs.doc('config/app').set({free:true});FREE=true}}catch(e){}
      watchMember(resolve)})});
  })();
  window.claude={use:async n=>{await readyP;return n==='db'?db:n==='user'?user:null}};
})();
