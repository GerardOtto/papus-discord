// La página de /tarjeta/: elegir los cosméticos tocando sus imágenes (las miniaturas de la tienda, /tarjeta/mini/<id>.png,
// que sube npm run worker:deploy) y aplicarlos con «Guardar». La tarjeta se dibuja aquí mismo, animada, con el mismo
// código de la VM (/tarjeta/dibujo.js, npm run tarjeta:editor; plan del 10 dic. 2026): el único editor de la tarjeta,
// también dentro del celular (?embed=1) y para «Probar» de la tienda (la sesión trae `probar`).
const COMPLETA = `<!doctype html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>Mi tarjeta · Papus</title>
<style>
@font-face{font-family:"Noto Sans Math";src:url(/tarjeta/a/fuentes/NotoSansMath-Regular.ttf)}
:root{--bg:#16131f;--panel:#211c30;--panel2:#2b2540;--txt:#ece9f5;--sub:#b9b2cf;--borde:#39304f;--acento:#39C5BB}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--txt);font:16px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif}
header{max-width:1200px;margin:auto;padding:22px 16px 6px}h1{margin:0;font-size:26px}header p{margin:4px 0 0;color:var(--sub)}
.vista{max-width:1200px;margin:10px auto;padding:0 16px}.marco{background:var(--panel);border-radius:14px;padding:10px;display:flex;flex-direction:column;gap:10px}
.marco canvas{width:100%;max-width:100%;height:auto;min-width:0;border-radius:10px;display:block;aspect-ratio:1000/340}.marco,.vista{min-width:0}
.probando{background:#3a2a10;border:1px solid #FFC83D;color:#FFE7A8;border-radius:10px;padding:8px 12px;font-size:14px}
.embed header p{display:none}.embed header{padding-top:10px}.embed h1{font-size:20px}
.acciones{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
button{font:inherit;border-radius:10px;border:1px solid var(--borde);background:var(--panel2);color:var(--txt);padding:9px 16px;cursor:pointer}
button.prim{background:var(--acento);border-color:var(--acento);color:#10121a;font-weight:700}button:disabled{opacity:.5;cursor:default}
.estado{color:var(--sub);font-size:14px}.lado{display:flex;gap:6px;align-items:center;color:var(--sub);font-size:14px}.lado button{padding:6px 12px}.lado button.on{background:#3a3354;border-color:var(--acento)}
nav{position:sticky;top:0;z-index:2;background:rgba(22,19,31,.95);backdrop-filter:blur(6px);border-bottom:1px solid var(--borde)}
nav div{max-width:1200px;margin:auto;padding:8px 16px;display:flex;gap:6px;overflow-x:auto}nav button{white-space:nowrap;padding:6px 12px;font-size:14px;border-radius:99px}
nav button.on{background:var(--acento);color:#10121a;border-color:var(--acento)}
main{max-width:1200px;margin:auto;padding:14px 16px 60px}.ayuda{color:var(--sub);font-size:14px;margin:0 0 10px}
.filtros{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 12px}.filtros input,.filtros select{font:inherit;font-size:14px;border-radius:10px;border:1px solid var(--borde);background:var(--panel2);color:var(--txt);padding:7px 10px}
.filtros input{flex:1 1 220px}.filtros select{flex:0 1 190px}.filtros .limpiar{padding:7px 12px;font-size:14px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(118px,1fr));gap:10px}
.obj{background:var(--panel);border:2px solid transparent;border-radius:12px;padding:6px;cursor:pointer;text-align:center;font-size:13px;color:var(--sub);position:relative}
.obj img{width:100%;aspect-ratio:1;border-radius:9px;display:block}.obj.on{border-color:var(--acento);background:#20363a;color:var(--txt)}
.obj .n{margin-top:5px;line-height:1.2;min-height:2.4em;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.obj .tic{position:absolute;top:8px;left:8px;background:var(--acento);color:#10121a;border-radius:99px;width:24px;height:24px;font-weight:800;display:none;align-items:center;justify-content:center}
.obj.on .tic{display:flex}.nada{display:flex;align-items:center;justify-content:center;aspect-ratio:1;border-radius:9px;background:var(--panel2);font-size:30px}
.obj.falta{cursor:help}.obj.falta img{filter:grayscale(1) brightness(.45)}.obj .q{position:absolute;left:6px;right:6px;top:6px;aspect-ratio:1;display:flex;align-items:center;justify-content:center;font-size:54px;font-weight:800;color:#fff;text-shadow:0 2px 8px #000;pointer-events:none}
.presets{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.pre{background:var(--panel2);border:1px solid var(--borde);border-radius:12px;padding:8px;display:flex;gap:8px;align-items:center;min-width:0}
.pre .mini{width:46px;height:46px;border-radius:8px;flex:none;background:#0d0b14 center/cover;display:flex;align-items:center;justify-content:center;font-weight:800;color:var(--sub)}
.pre .info{flex:1;min-width:0;font-size:13px;color:var(--sub)}.pre .info b{display:block;color:var(--txt);font-size:14px}.pre .bts{display:flex;gap:4px;flex-wrap:wrap;margin-top:4px}.pre .bts button{padding:4px 8px;font-size:13px;border-radius:8px}.pre .bts button.conf{background:#b3263e;border-color:#e0566e;color:#fff}
@media(max-width:700px){.presets{grid-template-columns:1fr}}
.error{max-width:600px;margin:80px auto;padding:20px;text-align:center;background:var(--panel);border-radius:14px}
</style></head><body>
<div id="app"><div class="error">Cargando…</div></div>
<script type="module" src="/tarjeta/dibujo.js"></script>
<script type="module">
const TIPOS=[["fondo","Fondo"],["borde","Borde"],["barra","Barra de XP"],["aro","Aro"],["nombre","Nombre"],["insignia","Insignias"],["titulo","Título"]];
const Q=new URLSearchParams(location.search),tok=Q.get("t")||"";if(Q.get("embed"))document.body.classList.add("embed");
const api=(p,o)=>fetch("/tarjeta/api/s/"+tok+p,o).then(async r=>{const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||"Algo falló");return j});
let D=null,E=null,tipo="fondo",ocupado=false,confPre=null,confTimer=0;
/* Filtros (28 nov. 2026): nombre, rareza, personaje y temporada; «No obtenidos» (2 dic. 2026) muestra lo que falta con un «?». */
const F={texto:"",rareza:"",personaje:"",temporada:"",estado:""};
/* «Probar» de la tienda: el objeto se puede poner aunque no lo tenga, pero no se guarda. */
const probando=()=>D.probar&&!D.probar.tiene?D.probar:null;
const lista=()=>F.estado==="faltan"?(D.faltan||[]):(probando()?[probando(),...D.objetos]:D.objetos);
const conProbar=()=>{const p=probando();return!!p&&(p.tipo==="insignia"?E.insignias.includes(p.id):E[p.tipo]===p.id)};
let dibujado="";
function redibujar(){const k=JSON.stringify(E);if(k===dibujado||!window.TarjetaDibujo)return;dibujado=k;window.TarjetaDibujo.mostrar(copia(E),D.maxInsignias||3).catch(()=>{})}
const norm=s=>String(s).normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").toLowerCase();
const pasa=o=>{const q=norm(F.texto.trim());return(!q||norm(o.nombre).includes(q))&&(!F.rareza||o.rareza===F.rareza)&&(!F.personaje||(o.personajes||[]).includes(F.personaje))&&(!F.temporada||o.temporada===F.temporada)};
function filtrosHtml(){
  const n=D.nombres;if(!n)return"";
  const sel=(k,todos,ops)=>{const l=Object.entries(ops).sort((a,b)=>a[1].localeCompare(b[1],"es"));return l.length<2?"":'<select data-f="'+k+'"><option value="">'+todos+"</option>"+l.map(([id,nom])=>'<option value="'+esc(id)+'">'+esc(nom)+"</option>").join("")+"</select>"};
  const est=D.faltan?'<select data-f="estado"><option value="">✅ Obtenidos</option><option value="faltan">❓ No obtenidos</option></select>':"";
  return'<input type="search" placeholder="🔎 Buscar por nombre…" data-f="texto">'+est+sel("rareza","Toda rareza",n.rarezas)+sel("personaje","Todo personaje",n.personajes)+sel("temporada","Toda temporada",n.temporadas)+'<button class="limpiar">Limpiar filtros</button>';
}
const $=s=>document.querySelector(s);
const nombreTipo=t=>(TIPOS.find(x=>x[0]===t)||[t,t])[1];
const distinta=t=>D&&E&&JSON.stringify(t==="insignia"?E.insignias:E[t])!==JSON.stringify(t==="insignia"?D.equipado.insignias:D.equipado[t]);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
function error(msg){document.getElementById("app").innerHTML='<div class="error"><h2>😿</h2><p>'+esc(msg)+'</p></div>'}
function copia(e){return JSON.parse(JSON.stringify(e))}
function pinta(){
  const falta=F.estado==="faltan";
  const objs=lista().filter(o=>o.tipo===tipo&&pasa(o));
  const sel=id=>tipo==="insignia"?E.insignias.includes(id):E[tipo]===id;
  const cuenta=t=>lista().filter(o=>o.tipo===t&&pasa(o)).length;
  $("nav div").innerHTML=TIPOS.map(([t,n])=>'<button data-t="'+t+'" class="'+(t===tipo?"on":"")+'">'+n+" ("+cuenta(t)+")</button>").join("");
  $(".ayuda").textContent=falta?"Estos aún no los tienes. Consíguelos en /tienda (sobres, vitrina o fabricando).":tipo==="insignia"?"Toca hasta "+(D.maxInsignias||3)+" insignias (van junto a tu nombre). Toca otra vez para quitarla.":"Toca uno para ponértelo. «La de siempre» lo quita.";
  const nada=tipo==="insignia"||falta?"":'<div class="obj '+(E[tipo]===null?"on":"")+'" data-id=""><span class="tic">✓</span><div class="nada">🚫</div><div class="n">La de siempre</div></div>';
  const vacio=falta?"¡Ya los tienes todos!":"Aún no tienes de estos. Consíguelos en /tienda.";
  $(".grid").innerHTML=nada+objs.map(o=>falta?'<div class="obj falta" data-falta="'+esc(o.nombre)+'" title="'+esc(o.nombre)+' (no lo tienes)"><img loading="lazy" src="/tarjeta/mini/'+esc(o.id)+'.png" alt=""><span class="q">?</span><div class="n">'+esc(o.nombre)+"</div></div>":'<div class="obj '+(sel(o.id)?"on":"")+'" data-id="'+esc(o.id)+'" title="'+esc(o.nombre)+'"><span class="tic">✓</span><img loading="lazy" src="/tarjeta/mini/'+esc(o.id)+'.png" alt=""><div class="n">'+esc(o.nombre)+"</div></div>").join("")||'<p class="ayuda">'+vacio+'</p>';
  document.querySelectorAll(".lado button").forEach(b=>b.classList.toggle("on",b.dataset.l===E.lado));
  $(".presets").innerHTML=presetsHtml();document.querySelectorAll(".pre button").forEach(b=>b.disabled=ocupado);
  const cambios=JSON.stringify(E)!==JSON.stringify(D.equipado);
  $("#guardar").disabled=ocupado||!cambios||conProbar();$("#deshacer").disabled=ocupado||!cambios;
  const rc=distinta(tipo);$("#deshacer-ranura").hidden=!rc;$("#deshacer-ranura").disabled=ocupado;if(rc)$("#deshacer-ranura").textContent="↩️ "+(tipo==="insignia"?"Insignias":nombreTipo(tipo))+" como estaba";
  const p=probando();$(".probando").hidden=!(p&&conProbar());if(p)$(".probando").textContent="✨ Probando «"+p.nombre+"». Aún no lo tienes: consíguelo en /tienda. Quítalo para poder guardar lo demás.";
  redibujar();
}
/* Pre-sets (9 dic. 2026): 3 combinaciones guardadas. Cargar uno solo cambia la selección (sin lo que ya no tiene);
   «Guardar» la deja puesta como siempre. */
function cuentaPre(e){return["fondo","borde","barra","nombre","aro","titulo"].filter(k=>e[k]).length+e.insignias.length}
function presetsHtml(){
  const P=D.presets||[null,null,null];
  return P.map((p,i)=>{const n=i+1;
    if(!p)return'<div class="pre"><div class="mini">'+n+'</div><div class="info"><b>Pre-set '+n+'</b>Vacío<div class="bts"><button data-pre="guardar" data-n="'+n+'">💾 Guardar lo elegido</button></div></div></div>';
    const e=p.eleccion,mini=e.fondo?' style="background-image:url(/tarjeta/mini/'+esc(e.fondo)+'.png)"':"";
    const c=a=>confPre&&confPre.accion===a&&confPre.n===n;
    const bG=c("guardar")?'<button class="conf" data-pre="guardar" data-n="'+n+'">💾 ¿Reemplazar?</button>':'<button data-pre="guardar" data-n="'+n+'" title="Reemplazar con lo elegido">💾</button>';
    const bB=c("borrar")?'<button class="conf" data-pre="borrar" data-n="'+n+'">🗑️ ¿Borrar?</button>':'<button data-pre="borrar" data-n="'+n+'" title="Borrar">🗑️</button>';
    return'<div class="pre"><div class="mini"'+mini+'>'+(e.fondo?"":n)+'</div><div class="info"><b>Pre-set '+n+'</b>'+cuentaPre(e)+' objeto(s)<div class="bts"><button data-pre="cargar" data-n="'+n+'">✨ Usar</button>'+bG+bB+'</div></div></div>'}).join("");
}
function cargarPreset(p){
  const tiene=new Map(D.objetos.map(o=>[o.id,o.tipo]));let quitados=0;const e=copia(p.eleccion);
  for(const k of["fondo","borde","barra","nombre","aro","titulo"])if(e[k]&&tiene.get(e[k])!==k){e[k]=null;quitados++}
  const ins=e.insignias.filter(id=>tiene.get(id)==="insignia");quitados+=e.insignias.length-ins.length;
  const max=D.maxInsignias||3;quitados+=Math.max(0,ins.length-max);e.insignias=ins.slice(0,max);
  E=e;return quitados;
}
async function accionPreset(accion,n){
  if(ocupado)return;const P=D.presets||[];
  const yaConf=confPre&&confPre.accion===accion&&confPre.n===n;clearTimeout(confTimer);confPre=null;
  if(accion==="cargar"){const p=P[n-1];if(!p)return;const q=cargarPreset(p);pinta();$(".estado").textContent=q?q+" objeto(s) del pre-set que ya no tienes se quitaron.":"Pre-set "+n+" cargado: toca «Guardar» para dejarlo puesto.";return}
  /* Confirmar con un segundo toque, no con confirm(): en la Actividad de Discord (celular) el iframe no deja abrir
     diálogos y confirm() devuelve false sin mostrar nada (11 dic. 2026). */
  if(((accion==="guardar"&&P[n-1])||accion==="borrar")&&!yaConf){
    confPre={accion,n};confTimer=setTimeout(()=>{confPre=null;pinta()},5000);pinta();
    $(".estado").textContent=accion==="borrar"?"Toca «¿Borrar?» otra vez para borrar el pre-set "+n+".":"Toca «¿Reemplazar?» otra vez para reemplazar el pre-set "+n+" con lo que tienes elegido.";return}
  try{const r=await api("/presets",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({accion,ranura:n,eleccion:E})});D.presets=r.presets;$(".estado").textContent=accion==="borrar"?"Pre-set "+n+" borrado.":"Pre-set "+n+" guardado (todavía no se pone: toca «Guardar» para eso)."}
  catch(e){$(".estado").textContent=e.message}
  pinta();
}
async function guardar(){
  ocupado=true;pinta();$(".estado").textContent="Guardando…";
  try{
    const {id}=await api("/pedido",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({tipo:"guardar",eleccion:E})});
    for(let i=0;i<40;i++){
      await new Promise(r=>setTimeout(r,1500));
      const r=await api("/pedido/"+id);
      if(r.estado==="listo"||r.estado==="error"){
        $(".estado").textContent=r.mensaje||(r.estado==="listo"?"¡Listo!":"No se pudo");
        if(r.estado==="listo"){const s=await api("");D=s;E=copia(s.equipado)}
        return;
      }
    }
    $(".estado").textContent="El bot está tardando. Prueba de nuevo en un rato.";
  }catch(e){$(".estado").textContent=e.message}
  finally{ocupado=false;pinta()}
}
async function inicio(){
  if(!tok)return error("Este enlace no sirve. Pide uno en Discord: /tienda → Mi tarjeta → Personalizar en la web.");
  try{D=await api("")}catch(e){return error(e.message)}
  E=copia(D.equipado);
  const p=probando();if(p){if(p.tipo==="insignia")E.insignias=[p.id,...E.insignias.filter(x=>x!==p.id)].slice(0,D.maxInsignias||3);else E[p.tipo]=p.id;tipo=p.tipo}
  document.getElementById("app").innerHTML='<header><h1>🎨 La tarjeta de '+esc(D.nombre)+'</h1><p>Elige tocando las imágenes: la tarjeta cambia al instante (y se mueve como en Discord). «Guardar» la deja así en /nivel. Los 3 pre-sets guardan combinaciones para volver a ellas con un toque. El enlace vence en 30 minutos.</p></header>'
  +'<section class="vista"><div class="marco"><canvas aria-label="Tu tarjeta"></canvas><div class="probando" hidden></div><div class="acciones"><button id="guardar" class="prim">💾 Guardar</button><button id="deshacer-ranura" hidden></button><button id="deshacer" title="Vuelve a la tarjeta que tienes guardada">↩️ Deshacer todo</button><span class="lado">Datos: <button data-l="izquierda">⬅️ Izquierda</button><button data-l="derecha">➡️ Derecha</button></span><span class="estado"></span></div><div class="presets"></div></div></section>'
  +'<nav><div></div></nav><main><div class="filtros">'+filtrosHtml()+'</div><p class="ayuda"></p><div class="grid"></div></main>';
  $(".filtros").addEventListener("input",e=>{const k=e.target.dataset&&e.target.dataset.f;if(k){F[k]=e.target.value;pinta()}});
  $(".filtros").addEventListener("click",e=>{if(!e.target.closest(".limpiar"))return;for(const k in F)F[k]="";document.querySelectorAll(".filtros [data-f]").forEach(x=>x.value="");pinta()});
  $("nav").addEventListener("click",e=>{const b=e.target.closest("button");if(b){tipo=b.dataset.t;pinta();scrollTo({top:$(".vista").offsetTop+$(".vista").offsetHeight-10,behavior:"smooth"})}});
  $(".grid").addEventListener("click",e=>{const c=e.target.closest(".obj");if(!c||ocupado)return;if(c.dataset.falta){$(".estado").textContent="Aún no tienes «"+c.dataset.falta+"». Consíguelo en /tienda.";return}const id=c.dataset.id;
    if(tipo==="insignia"){const i=E.insignias.indexOf(id);if(i>=0)E.insignias.splice(i,1);else if(E.insignias.length<(D.maxInsignias||3))E.insignias.push(id);else $(".estado").textContent="Máximo "+(D.maxInsignias||3)+" insignias: quita una primero."}
    else E[tipo]=id||null;pinta()});
  $(".lado").addEventListener("click",e=>{const b=e.target.closest("button");if(b&&!ocupado){E.lado=b.dataset.l;pinta()}});
  $(".presets").addEventListener("click",e=>{const b=e.target.closest("button[data-pre]");if(b)void accionPreset(b.dataset.pre,Number(b.dataset.n))});
  $("#guardar").onclick=()=>guardar();
  // Deshacer (GyroP, 10 dic. 2026): volver a lo guardado, solo la ranura que se está mirando o todo.
  $("#deshacer").onclick=()=>{if(ocupado)return;E=copia(D.equipado);$(".estado").textContent="Volviste a tu tarjeta guardada.";pinta()};
  $("#deshacer-ranura").onclick=()=>{if(ocupado)return;const g=copia(D.equipado);if(tipo==="insignia")E.insignias=g.insignias;else E[tipo]=g[tipo];pinta()};
  // El dibujo necesita la fuente de las letras de adorno antes del primer cuadro.
  if(D.dibujo&&window.TarjetaDibujo){await document.fonts.load('16px "Noto Sans Math"').catch(()=>{});await window.TarjetaDibujo.preparar($(".marco canvas"),D.dibujo).catch(()=>{$(".estado").textContent="No pude dibujar la vista previa: recarga la página."})}
  else $(".estado").textContent="Recarga la página para ver tu tarjeta.";
  pinta();
}
inicio();
</script></body></html>`;

// La Actividad de Discord no deja correr estilos ni scripts escritos dentro del HTML (CSP): se sirven aparte.
const ESTILO = /<style>([\s\S]*?)<\/style>/;
const CODIGO = /<script type="module">([\s\S]*?)<\/script>/;
export const EDITOR_CSS = ESTILO.exec(COMPLETA)![1];
export const EDITOR_JS = CODIGO.exec(COMPLETA)![1];
export const PAGINA = COMPLETA.replace(ESTILO, '<link rel="stylesheet" href="/tarjeta/editor.css">').replace(
  CODIGO,
  '<script type="module" src="/tarjeta/editor.js"></script>',
);
