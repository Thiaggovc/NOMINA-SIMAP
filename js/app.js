/* ==========================================================================
   Grupo SIMAP · Sistema de control de obra
   Módulo: Nómina → Cubicaciones
   Todos los datos se leen y guardan cifrados a través de Boveda.
   ========================================================================== */
const App = (() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const dinero = n => "$" + Number(n || 0).toLocaleString("en-US", {minimumFractionDigits:2, maximumFractionDigits:2});
  const fecha = iso => iso ? iso.split("-").reverse().join("/") : "—";
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random().toString(16).slice(2));
  const hoyISO = () => new Date().toISOString().slice(0, 10);

  /* ---------- Íconos (trazos simples) ---------- */
  const I = {
    doc:'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h8M8 9h2"/>',
    users:'<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    obra:'<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 22v-4h6v4M8 6h.01M16 6h.01M12 6h.01M12 10h.01M12 14h.01M16 10h.01M16 14h.01M8 10h.01M8 14h.01"/>',
    clip:'<path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/><path d="M9 12h6M9 16h6"/>',
    dolar:'<path d="M12 1v22M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
    hoja:'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M9 15l2 2 4-4"/>',
    barras:'<path d="M12 20V10M18 20V4M6 20v-4"/>',
    adjunto:'<path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/>',
    engrane:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    pin:'<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>',
    abajo:'<path d="M6 9l6 6 6-6"/>',
    derecha:'<path d="M9 18l6-6-6-6"/>',
    izq:'<path d="M15 18l-6-6 6-6"/>',
    papelera:'<path d="M3 6h18M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>',
    mas:'<path d="M12 5v14M5 12h14"/>',
    lupa:'<circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/>',
    ojo:'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    lapiz:'<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    casco:'<path d="M2 18h20M4 18v-3a8 8 0 0 1 16 0v3M10 7V5h4v2M9 11l1-4M15 11l-1-4"/>',
    candado:'<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    volver:'<path d="M19 12H5M12 19l-7-7 7-7"/>',
    deshacer:'<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/>',
    check:'<path d="M20 6L9 17l-5-5"/>',
    menu:'<path d="M3 12h18M3 6h18M3 18h18"/>',
    subir:'<path d="M12 19V5M5 12l7-7 7 7"/>',
    bajar:'<path d="M12 5v14M19 12l-7 7-7-7"/>',
    arriba:'<path d="M18 15l-6-6-6 6"/>',
    x:'<path d="M18 6L6 18M6 6l12 12"/>',
    reloj:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    copiar:'<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>'
  };
  const ico = (n, t = 18) => `<svg class="ico" width="${t}" height="${t}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n]}</svg>`;

  /* ---------- Estado ---------- */
  const VACIO = {version:1, proyectos:[], proyectoActual:null, cubicaciones:[]};
  let D = null;                         // datos descifrados (solo en memoria)
  let vista = {nombre:"cubicaciones"};  // pantalla actual
  let filtro = "";

  async function guardar(){ await Boveda.guardarDatos(D); }

  const proyecto = () => D.proyectos.find(p => p.id === D.proyectoActual) || null;
  const cubDelProyecto = (borradas = false) =>
    D.cubicaciones.filter(c => c.proyectoId === D.proyectoActual && !!c.borrada === borradas);

  /* ---------- Menú lateral ---------- */
  const MENU = [
    {id:"manoobra", txt:"Nómina", ico:"obra", abierto:true, hijos:[
      {id:"cubicaciones", txt:"Cubicaciones", ico:"clip"}
    ]},
    {id:"configuracion", txt:"Configuración", ico:"engrane", hijos:[]}
  ];
  const abiertos = new Set(["manoobra"]);

  function pintarMenu(){
    const q = ($("buscarMenu").value || "").toLowerCase();
    const activo = vista.nombre === "detalle" ? "cubicaciones" : vista.nombre;
    $("menuLateral").innerHTML = MENU.map(g => {
      const hijos = g.hijos.filter(h => !q || h.txt.toLowerCase().includes(q) || g.txt.toLowerCase().includes(q));
      if(q && !hijos.length && !g.txt.toLowerCase().includes(q)) return "";
      const abierto = abiertos.has(g.id) || (q && hijos.length);
      const contieneActivo = g.hijos.some(h => h.id === activo) || g.id === activo;
      return `<div class="grupo${contieneActivo ? " activo" : ""}">
        <button class="g-cab" data-grupo="${g.id}" aria-expanded="${!!abierto}">
          ${ico(g.ico, 19)}<span>${esc(g.txt)}</span>${ico(abierto && g.hijos.length ? "abajo" : "derecha", 16)}
        </button>
        ${abierto && hijos.length ? `<div class="g-hijos">${hijos.map(h =>
          `<button class="g-item${h.id === activo ? " activo" : ""}" data-vista="${h.id}">${ico(h.ico, 16)}<span>${esc(h.txt)}</span></button>`).join("")}</div>` : ""}
      </div>`;
    }).join("");
  }

  /* ---------- Render principal ---------- */
  function render(){
    pintarMenu();
    const v = $("vista");
    if(vista.nombre === "cubicaciones") v.innerHTML = vistaCubicaciones();
    else if(vista.nombre === "detalle") v.innerHTML = vistaDetalle();
    else v.innerHTML = vistaPronto();
  }

  function vistaPronto(){
    const item = MENU.flatMap(g => [g, ...g.hijos]).find(x => x.id === vista.nombre);
    return `<div class="cabecera"><h1>${esc(item ? item.txt : "")}</h1></div>
      <div class="tarjeta vacia">${ico("obra", 34)}<p><b>Esta sección se construirá más adelante.</b></p>
      <p>Por ahora está lista la sección de <a href="#" data-vista="cubicaciones">Cubicaciones</a>.</p></div>`;
  }

  function selectorProyecto(){
    const p = proyecto();
    return `${p ? `<span class="chip-proy">${ico("pin", 14)}${esc(p.nombre.toUpperCase())}</span>` : ""}
      <div class="desplegable">
        <button class="btn-sec" data-accion="menu-proyecto" aria-haspopup="true">${p ? "Cambiar proyecto" : "Elegir proyecto"} ${ico("abajo", 14)}</button>
        <div class="menu-flot oculto" id="menuProyecto" role="menu">
          ${D.proyectos.map(x => `<button role="menuitem" data-proyecto="${x.id}" class="${x.id === D.proyectoActual ? "sel" : ""}">${esc(x.nombre)}${x.id === D.proyectoActual ? ico("check", 14) : ""}</button>`).join("")}
          ${D.proyectos.length ? '<hr>' : ""}
          <button role="menuitem" data-accion="nuevo-proyecto">${ico("mas", 14)} Nuevo proyecto</button>
        </div>
      </div>`;
  }

  function vistaCubicaciones(){
    const p = proyecto();
    if(!p){
      return `<div class="cabecera"><h1>Cubicaciones</h1>${selectorProyecto()}</div>
        <div class="tarjeta vacia">${ico("pin", 34)}
          <p><b>${D.proyectos.length ? "Elige un proyecto para ver sus cubicaciones." : "Crea tu primer proyecto para empezar."}</b></p>
          <p>Cada proyecto tiene su propio historial de cubicaciones.</p>
          <button class="btn-pri" data-accion="nuevo-proyecto">${ico("mas", 16)} Nuevo proyecto</button>
        </div>`;
    }
    const activas = cubDelProyecto().sort((a, b) => b.numero - a.numero);
    const ultima = activas[0];
    const papelera = cubDelProyecto(true).length;
    const q = filtro.toLowerCase();
    const filas = activas.filter(c => !q ||
      ["#" + c.numero, fecha(c.desde), fecha(c.hasta), c.estado].join(" ").toLowerCase().includes(q));

    return `<div class="cabecera">
        <h1>Cubicaciones</h1>${selectorProyecto()}
        <div class="der">
          <button class="btn-sec" data-accion="papelera">${ico("papelera", 16)} Papelera${papelera ? ` <span class="cuenta">${papelera}</span>` : ""}</button>
          <button class="btn-pri" data-accion="nueva">${ico("mas", 16)} Nueva Cubicación</button>
        </div>
      </div>

      <div class="kpis">
        ${kpi("doc", "azul", "Cubicaciones", activas.length)}
        ${kpi("dolar", "verde", "Total Acumulado", dinero(ultima?.precioTotal))}
        ${kpi("casco", "cian", "Maestros", ultima?.maestros ?? 0)}
        ${kpi("users", "naranja", "Casa + Ayudantes", ultima?.ayudantes ?? 0)}
      </div>

      <div class="tarjeta tabla-caja">
        <div class="tabla-cab">
          <h2>Historial de Cubicaciones</h2>
          <label class="buscar-tabla">${ico("lupa", 15)}<input id="buscarCub" type="search" placeholder="Buscar cubicación..." value="${esc(filtro)}" aria-label="Buscar cubicación"></label>
        </div>
        ${activas.length ? `<div class="tabla-scroll"><table>
          <thead><tr><th>#</th><th>Desde</th><th>Hasta</th><th class="num">Maestros</th><th class="num">Precio total</th><th class="num">Avance actual</th><th>Estado</th><th></th></tr></thead>
          <tbody>${filas.map(filaCub).join("") || `<tr><td colspan="8" class="sin">No hay cubicaciones que coincidan con “${esc(filtro)}”.</td></tr>`}</tbody>
        </table></div>`
        : `<div class="vacia chica">${ico("clip", 30)}<p><b>Todavía no hay cubicaciones en ${esc(p.nombre)}.</b></p>
            <p>Crea la cubicación #1 para empezar el historial.</p>
            <button class="btn-pri" data-accion="nueva">${ico("mas", 16)} Crear cubicación #1</button></div>`}
      </div>`;
  }

  const kpi = (icono, color, titulo, valor) =>
    `<div class="tarjeta kpi"><div class="kpi-ico ${color}">${ico(icono, 20)}</div><div><p>${titulo}</p><b>${esc(valor)}</b></div></div>`;

  const insignia = e => e === "borrador" ? '<span class="estado borrador">BORRADOR</span>' : '<span class="estado procesada">PROCESADA</span>';

  function filaCub(c){
    const borr = c.estado === "borrador";
    return `<tr>
      <td><span class="numcub">#${c.numero}</span>${borr
        ? `<button class="mini" data-accion="cambiar-numero" data-id="${c.id}" title="Cambiar número" aria-label="Cambiar número de la cubicación #${c.numero}">${ico("lapiz", 13)}</button>`
        : `<span class="mini bloq" title="El número solo se puede cambiar en Borrador">${ico("candado", 12)}</span>`}</td>
      <td>${fecha(c.desde)}</td><td>${fecha(c.hasta)}</td>
      <td class="num">${c.maestros}</td>
      <td class="num fuerte">${dinero(c.precioTotal)}</td>
      <td class="num verde">${dinero(c.avance)}</td>
      <td>${insignia(c.estado)}</td>
      <td class="acc">
        <button class="btn-ver" data-accion="ver" data-id="${c.id}">${ico("ojo", 14)} Ver</button>
        ${borr ? `<button class="btn-borrar" data-accion="borrar" data-id="${c.id}" title="Enviar a la papelera" aria-label="Enviar la cubicación #${c.numero} a la papelera">${ico("papelera", 14)}</button>` : `<span class="hueco"></span>`}
      </td></tr>`;
  }

  function vistaDetalle(){
    const c = D.cubicaciones.find(x => x.id === vista.id);
    if(!c){ vista = {nombre:"cubicaciones"}; return vistaCubicaciones(); }
    Nomina.abrir(c);
    return Nomina.html(c);
  }

  /* ---------- Ventanas ---------- */
  function ventana({titulo, cuerpo, aceptar = "Guardar", peligro = false, ancho = false, alAbrir, alAceptar}){
    const velo = document.createElement("div");
    velo.className = "velo"; velo.setAttribute("role", "dialog"); velo.setAttribute("aria-modal", "true");
    velo.innerHTML = `<form class="ventana${ancho ? " ancha" : ""}" novalidate>
      <h2>${titulo}</h2>${cuerpo}
      <p class="error" data-err role="alert"></p>
      <div class="fila-btn"><button type="button" class="btn-sec" data-cerrar>Cancelar</button>
      <button type="submit" class="btn-pri${peligro ? " peligro" : ""}">${aceptar}</button></div></form>`;
    document.body.appendChild(velo);
    const f = velo.querySelector("form"), err = velo.querySelector("[data-err]");
    const cerrar = () => { velo.remove(); document.removeEventListener("keydown", esc_); };
    const esc_ = e => { if(e.key === "Escape") cerrar(); };
    document.addEventListener("keydown", esc_);
    velo.querySelector("[data-cerrar]").onclick = cerrar;
    velo.addEventListener("mousedown", e => { if(e.target === velo) cerrar(); });
    f.onsubmit = async e => {
      e.preventDefault(); err.textContent = "";
      const btn = f.querySelector('[type="submit"]'); btn.disabled = true;
      try{ const msg = await alAceptar(f); if(msg) err.textContent = msg; else cerrar(); }
      catch(x){ err.textContent = "No se pudo guardar. Intenta de nuevo."; console.error(x); }
      finally{ btn.disabled = false; }
    };
    if(alAbrir) alAbrir(f);
    (f.querySelector("input,select") || f.querySelector('[type="submit"]')).focus();
  }

  const numeroUsado = (n, excepto) => cubDelProyecto().some(c => c.numero === n && c.id !== excepto);
  function leerNumero(txt){
    const n = Number(String(txt).trim().replace(/^#/, ""));
    return Number.isInteger(n) && n > 0 && n < 100000 ? n : null;
  }

  function nuevoProyecto(){
    ventana({titulo:"Nuevo proyecto", aceptar:"Crear proyecto",
      cuerpo:`<label class="et" for="vNombre">NOMBRE DEL PROYECTO</label><input id="vNombre" maxlength="60" placeholder="Ej.: Torre Naco" autocomplete="off">`,
      alAceptar: async f => {
        const nombre = f.querySelector("#vNombre").value.trim();
        if(!nombre) return "Escribe el nombre del proyecto.";
        if(D.proyectos.some(p => p.nombre.toLowerCase() === nombre.toLowerCase())) return "Ya existe un proyecto con ese nombre.";
        const p = {id:uid(), nombre, creado:new Date().toISOString()};
        D.proyectos.push(p); D.proyectoActual = p.id;
        await guardar(); vista = {nombre:"cubicaciones"}; filtro = ""; render();
      }});
  }

  function nuevaCubicacion(){
    const act = cubDelProyecto();
    const sig = act.length ? Math.max(...act.map(c => c.numero)) + 1 : 1;
    const ult = act.sort((a, b) => b.numero - a.numero)[0];
    ventana({titulo:"Nueva cubicación", aceptar:"Crear cubicación",
      cuerpo:`<p class="nota">Se crea en <b>Borrador</b>. Mientras esté en Borrador puedes cambiar su número y sus fechas.${ult?.nomina?.length
          ? ` Se copiarán los <b>${ult.nomina.length} maestros</b> de la cubicación #${ult.numero} con sus partidas, y lo ejecutado hasta ahora pasa a <b>Avanzado</b>.` : ""}</p>
        <label class="et" for="vNum">NÚMERO</label><input id="vNum" inputmode="numeric" value="${sig}">
        <div class="dos"><div><label class="et" for="vDesde">DESDE</label><input id="vDesde" type="date" value="${ult?.hasta || hoyISO()}"></div>
        <div><label class="et" for="vHasta">HASTA</label><input id="vHasta" type="date"></div></div>`,
      alAceptar: async f => {
        const n = leerNumero(f.querySelector("#vNum").value);
        const desde = f.querySelector("#vDesde").value, hasta = f.querySelector("#vHasta").value;
        if(!n) return "El número debe ser un entero mayor que 0.";
        if(numeroUsado(n)) return `Ya existe la cubicación #${n} en este proyecto.`;
        if(!desde || !hasta) return "Elige las fechas Desde y Hasta.";
        if(hasta < desde) return "La fecha Hasta no puede ser anterior a Desde.";
        const nueva = {id:uid(), proyectoId:D.proyectoActual, numero:n, desde, hasta,
          maestros:0, ayudantes:0, precioTotal:0, avance:0, estado:"borrador", borrada:false, creada:new Date().toISOString(),
          nomina:Nomina.copiarDe(ult), casa:Casa.copiarDe(ult), casa2:Casa2.copiarDe(ult), retenido:!!ult?.retenido};
        Nomina.calcCub(nueva);
        D.cubicaciones.push(nueva);
        await guardar(); vista = {nombre:"detalle", id:nueva.id}; render();
      }});
  }

  function cambiarNumero(id){
    const c = D.cubicaciones.find(x => x.id === id);
    if(!c || c.estado !== "borrador"){ alert("Solo se puede cambiar el número de una cubicación en Borrador."); return; }
    ventana({titulo:`Cambiar número de la cubicación #${c.numero}`, aceptar:"Cambiar número",
      cuerpo:`<p class="nota">Solo se puede cambiar mientras está en <b>Borrador</b>. Al procesarla, el número queda fijo.</p>
        <label class="et" for="vNum">NÚMERO NUEVO</label><input id="vNum" inputmode="numeric" value="${c.numero}">`,
      alAbrir: f => f.querySelector("#vNum").select(),
      alAceptar: async f => {
        const n = leerNumero(f.querySelector("#vNum").value);
        if(!n) return "El número debe ser un entero mayor que 0.";
        if(c.estado !== "borrador") return "Esta cubicación ya no está en Borrador.";
        if(numeroUsado(n, c.id)) return `Ya existe la cubicación #${n} en este proyecto.`;
        c.numero = n; await guardar(); render();
      }});
  }

  function borrar(id){
    const c = D.cubicaciones.find(x => x.id === id);
    if(!c || c.estado !== "borrador") return;
    ventana({titulo:`Enviar la cubicación #${c.numero} a la papelera`, aceptar:"Enviar a la papelera", peligro:true,
      cuerpo:`<p class="nota">Podrás restaurarla desde la Papelera.</p>`,
      alAceptar: async () => { c.borrada = true; c.borradaEn = new Date().toISOString(); await guardar(); render(); }});
  }

  function procesar(id){
    const c = D.cubicaciones.find(x => x.id === id);
    if(!c || c.estado !== "borrador") return;
    const dist = [Casa.estadoDistribucion(c), Casa2.estadoDistribucion(c)].find(x => !x.ok) || {ok:true};
    if(!dist.ok){
      ventana({titulo:"Todavía no se puede procesar", aceptar:"Entendido",
        cuerpo:`<p class="nota">${dist.msg}</p><p class="nota">Complétalo en la pestaña <b>${dist.donde}</b> y vuelve a intentarlo.</p>`,
        alAbrir: f => f.querySelector("[data-cerrar]").style.display = "none",
        alAceptar: async () => {}});
      return;
    }
    ventana({titulo:`Procesar la cubicación #${c.numero}`, aceptar:"Procesar",
      cuerpo:`<p class="nota">Al procesarla, el <b>número</b> y las <b>fechas</b> quedan bloqueados y ya no se podrá enviar a la papelera. Esta acción no se puede deshacer.</p>`,
      alAceptar: async () => { Nomina.calcCub(c); c.estado = "procesada"; c.procesadaEn = new Date().toISOString(); await guardar(); render(); }});
  }

  function abrirPapelera(){
    const lista = () => cubDelProyecto(true).sort((a, b) => b.numero - a.numero);
    const pintar = cont => {
      const l = lista();
      cont.innerHTML = l.length ? l.map(c => `<div class="fila-pap">
          <div><b>#${c.numero}</b> · ${fecha(c.desde)} – ${fecha(c.hasta)}</div>
          <div class="acc"><button type="button" class="btn-sec chico" data-rest="${c.id}">${ico("deshacer", 14)} Restaurar</button>
          <button type="button" class="btn-borrar" data-elim="${c.id}" title="Eliminar para siempre" aria-label="Eliminar para siempre la cubicación #${c.numero}">${ico("papelera", 14)}</button></div></div>`).join("")
        : `<p class="nota" style="text-align:center;margin:18px 0">La papelera está vacía.</p>`;
    };
    ventana({titulo:"Papelera", aceptar:"Cerrar", cuerpo:`<div id="listaPap" class="lista-pap"></div>`,
      alAbrir: f => {
        const cont = f.querySelector("#listaPap"), err = f.querySelector("[data-err]");
        f.querySelector("[data-cerrar]").style.display = "none";
        pintar(cont);
        cont.addEventListener("click", async e => {
          const r = e.target.closest("[data-rest]"), x = e.target.closest("[data-elim]");
          err.textContent = "";
          if(r){
            const c = D.cubicaciones.find(k => k.id === r.dataset.rest);
            if(numeroUsado(c.numero)){ err.textContent = `Ya hay una cubicación #${c.numero}. Cambia ese número antes de restaurar esta.`; return; }
            c.borrada = false; delete c.borradaEn;
          }else if(x){
            const c = D.cubicaciones.find(k => k.id === x.dataset.elim);
            if(!confirm(`¿Eliminar para siempre la cubicación #${c.numero}? No se puede deshacer.`)) return;
            D.cubicaciones = D.cubicaciones.filter(k => k.id !== c.id);
          }else return;
          await guardar(); pintar(cont); render();
        });
      },
      alAceptar: async () => {}});
  }

  async function guardarFechas(){
    const c = D.cubicaciones.find(x => x.id === vista.id);
    if(!c || c.estado !== "borrador") return;
    const d = $("detDesde").value, h = $("detHasta").value, err = $("errDet");
    err.textContent = "";
    if(!d || !h){ err.textContent = "Las dos fechas son obligatorias."; return; }
    if(h < d){ err.textContent = "La fecha Hasta no puede ser anterior a Desde."; return; }
    c.desde = d; c.hasta = h; await guardar();
    err.style.color = "var(--exito-700)"; err.textContent = "Fechas guardadas.";
    setTimeout(() => { if($("errDet")){ $("errDet").textContent = ""; $("errDet").style.color = ""; } }, 1500);
  }


  /* ======================= PERFIL DEL USUARIO ======================= */
  /* Profesión, teléfono y firma se guardan dentro de los datos cifrados */
  const PERFIL_INICIAL = {"gbastidas@gruposimap.com.do": {profesion:"Arquitecto", telefono:"809-519-9405", firma:null},
    "fcabrera@gruposimap.com.do": {profesion:"", telefono:"", firma:null}};
  const MAX_FIRMA_MB = 5;

  function perfilActual(){
    const u = Boveda.usuarioActual();
    D.perfiles ||= {};
    D.perfiles[u.email] ||= structuredClone(PERFIL_INICIAL[u.email] || {profesion:"", telefono:"", firma:null});
    return {...u, ...D.perfiles[u.email]};
  }
  const iniciales = n => n.split(" ").filter(Boolean).slice(0, 2).map(p => p[0]).join("").toUpperCase();

  function pintarPerfil(){
    const p = perfilActual();
    $("uNombre").textContent = p.nombre; $("uCargo").textContent = p.cargo;
    $("uIniciales").textContent = iniciales(p.nombre);
    $("pNombre").textContent = p.nombre;
    $("pProfesion").textContent = p.profesion; $("pProfesion").hidden = !p.profesion;
    $("pCargo").textContent = p.cargo; $("pCargo").hidden = !p.cargo;
    $("pTel").textContent = p.telefono; $("pTelFila").hidden = !p.telefono;
    $("pEmail").textContent = p.email;
    $("pFirma").innerHTML = p.firma
      ? `<img src="${p.firma}" alt="Firma de ${esc(p.nombre)}">`
      : `<span>Sin firma cargada. Agrégala en <b>Editar mis datos</b>.</span>`;
  }

  /* Carga la imagen, quita el fondo claro si no es transparente y recorta los bordes vacíos */
  function prepararFirma(archivo){
    return new Promise((ok, mal) => {
      if(!/^image\/(png|jpeg|webp)$/.test(archivo.type)) return mal(new Error("La firma debe ser una imagen PNG (también se acepta JPG)."));
      if(archivo.size > MAX_FIRMA_MB * 1024 * 1024) return mal(new Error(`La imagen pesa más de ${MAX_FIRMA_MB} MB.`));
      const url = URL.createObjectURL(archivo), img = new Image();
      img.onerror = () => { URL.revokeObjectURL(url); mal(new Error("No se pudo leer la imagen.")); };
      img.onload = () => {
        URL.revokeObjectURL(url);
        const esc_ = Math.min(1, 900 / img.width, 360 / img.height);
        const w = Math.max(1, Math.round(img.width * esc_)), h = Math.max(1, Math.round(img.height * esc_));
        const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
        const cx = cv.getContext("2d"); cx.drawImage(img, 0, 0, w, h);
        const datos = cx.getImageData(0, 0, w, h), px = datos.data;
        let transparentes = 0;
        for(let i = 3; i < px.length; i += 4) if(px[i] < 250) transparentes++;
        const teniaFondo = transparentes < (w * h) * 0.01;
        if(teniaFondo){
          for(let i = 0; i < px.length; i += 4){
            const lum = 0.299 * px[i] + 0.587 * px[i+1] + 0.114 * px[i+2];
            if(lum >= 225) px[i+3] = 0;
            else if(lum > 170) px[i+3] = Math.round(px[i+3] * (225 - lum) / 55);
          }
          cx.putImageData(datos, 0, 0);
        }
        // recortar al área con trazo
        let x0 = w, y0 = h, x1 = -1, y1 = -1;
        for(let y = 0; y < h; y++) for(let x = 0; x < w; x++)
          if(px[(y * w + x) * 4 + 3] > 20){ if(x < x0) x0 = x; if(x > x1) x1 = x; if(y < y0) y0 = y; if(y > y1) y1 = y; }
        if(x1 < 0) return mal(new Error("La imagen quedó vacía. ¿Es una firma oscura sobre fondo claro?"));
        const m = 8; x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(w - 1, x1 + m); y1 = Math.min(h - 1, y1 + m);
        const out = document.createElement("canvas"); out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
        out.getContext("2d").drawImage(cv, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
        ok({url: out.toDataURL("image/png"), teniaFondo});
      };
      img.src = url;
    });
  }

  function editarPerfil(){
    const p = perfilActual();
    let firma = p.firma;
    const valEmail = v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
    ventana({titulo:"Mis datos", aceptar:"Guardar cambios", ancho:true,
      cuerpo:`<div class="dos">
          <div><label class="et" for="pfNombre">NOMBRE COMPLETO</label><input id="pfNombre" maxlength="80" value="${esc(p.nombre)}"></div>
          <div><label class="et" for="pfProfesion">PROFESIÓN</label><input id="pfProfesion" maxlength="60" value="${esc(p.profesion)}" placeholder="Ej.: Arquitecto"></div>
          <div><label class="et" for="pfCargo">CARGO / ROL</label><input id="pfCargo" maxlength="60" value="${esc(p.cargo)}"></div>
          <div><label class="et" for="pfTel">TELÉFONO</label><input id="pfTel" type="tel" maxlength="30" value="${esc(p.telefono)}" placeholder="809-000-0000"></div>
        </div>
        <label class="et" for="pfEmail">EMAIL (con este entras al sistema)</label><input id="pfEmail" type="email" value="${esc(p.email)}" autocomplete="username">
        <div id="pfClaveCaja" class="oculto"><label class="et" for="pfClave">CONTRASEÑA ACTUAL (necesaria para cambiar el email)</label><input id="pfClave" type="password" autocomplete="current-password"></div>
        <label class="et">FIRMA DIGITAL</label>
        <div class="zona-firma" id="pfZona" tabindex="0" role="button" aria-label="Subir firma digital">
          <div id="pfVista"></div>
          <input type="file" id="pfArchivo" accept="image/png,image/jpeg,image/webp" hidden>
        </div>
        <p class="nota-firma" id="pfNota">PNG sin fondo (transparente). Si la imagen trae fondo blanco, se lo quitamos automáticamente.</p>`,
      alAbrir: f => {
        const vista = f.querySelector("#pfVista"), arch = f.querySelector("#pfArchivo"), nota = f.querySelector("#pfNota"), zona = f.querySelector("#pfZona");
        const pintar = () => vista.innerHTML = firma
          ? `<img src="${firma}" alt="Vista previa de la firma"><div class="zf-acc"><button type="button" class="btn-sec chico" data-f="cambiar">Cambiar imagen</button><button type="button" class="btn-sec chico" data-f="quitar">Quitar firma</button></div>`
          : `<div class="zf-vacia">${ico("lapiz", 22)}<b>Arrastra aquí tu firma o haz clic para elegirla</b><span>Imagen PNG sin fondo</span></div>`;
        pintar();
        const cargar = async archivo => {
          nota.classList.remove("mal");
          try{
            const r = await prepararFirma(archivo); firma = r.url; pintar();
            nota.textContent = r.teniaFondo ? "La imagen tenía fondo: se lo quitamos. Revisa que la firma se vea bien sobre el cuadriculado."
                                            : "Firma cargada con fondo transparente.";
          }catch(e){ nota.textContent = e.message; nota.classList.add("mal"); }
        };
        zona.addEventListener("click", e => {
          const b = e.target.closest("[data-f]");
          if(b?.dataset.f === "quitar"){ firma = null; pintar(); nota.textContent = "Firma quitada. Guarda los cambios para confirmarlo."; return; }
          arch.click();
        });
        zona.addEventListener("keydown", e => { if(e.key === "Enter" || e.key === " "){ e.preventDefault(); arch.click(); } });
        arch.addEventListener("change", () => { if(arch.files[0]) cargar(arch.files[0]); arch.value = ""; });
        zona.addEventListener("dragover", e => { e.preventDefault(); zona.classList.add("sobre"); });
        zona.addEventListener("dragleave", () => zona.classList.remove("sobre"));
        zona.addEventListener("drop", e => { e.preventDefault(); zona.classList.remove("sobre"); if(e.dataTransfer.files[0]) cargar(e.dataTransfer.files[0]); });
        const em = f.querySelector("#pfEmail");
        em.addEventListener("input", () => f.querySelector("#pfClaveCaja").classList.toggle("oculto", em.value.trim().toLowerCase() === p.email));
      },
      alAceptar: async f => {
        const v = id => f.querySelector(id).value.trim();
        const nombre = v("#pfNombre"), email = v("#pfEmail").toLowerCase();
        if(!nombre) return "El nombre no puede quedar vacío.";
        if(!valEmail(email)) return "Escribe un email válido.";
        if(email !== p.email){
          const clave = f.querySelector("#pfClave").value;
          if(!clave) return "Para cambiar el email escribe tu contraseña actual.";
          try{ await Boveda.cambiarEmail(email, clave); }
          catch(e){ return e.message === "existe" ? "Ese email ya lo usa otro usuario." : "La contraseña actual no es correcta."; }
          D.perfiles[email] = D.perfiles[p.email]; delete D.perfiles[p.email];
          if($("email")) $("email").value = email;
        }
        Boveda.actualizarUsuario({nombre, cargo:v("#pfCargo")});
        Object.assign(D.perfiles[email], {profesion:v("#pfProfesion"), telefono:v("#pfTel"), firma});
        await guardar(); pintarPerfil();
      }});
  }

  /* ---------- Eventos ---------- */
  function conectar(){
    document.addEventListener("click", e => {
      if(!D) return;
      const menuP = $("menuProyecto");
      const t = e.target.closest("[data-accion],[data-vista],[data-proyecto],[data-grupo]");
      if(menuP && !e.target.closest(".desplegable")) menuP.classList.add("oculto");
      if(!t) return;
      if(t.dataset.grupo){
        const g = MENU.find(x => x.id === t.dataset.grupo);
        if(g.hijos.length){ abiertos.has(g.id) ? abiertos.delete(g.id) : abiertos.add(g.id); pintarMenu(); }
        else { vista = {nombre:g.id}; render(); cerrarMenuMovil(); }
        return;
      }
      if(t.dataset.vista){ e.preventDefault(); vista = {nombre:t.dataset.vista}; render(); cerrarMenuMovil(); return; }
      if(t.dataset.proyecto){
        D.proyectoActual = t.dataset.proyecto; filtro = ""; vista = {nombre:"cubicaciones"};
        guardar(); render(); return;
      }
      const id = t.dataset.id;
      switch(t.dataset.accion){
        case "menu-proyecto": menuP.classList.toggle("oculto"); break;
        case "nuevo-proyecto": menuP?.classList.add("oculto"); nuevoProyecto(); break;
        case "nueva": nuevaCubicacion(); break;
        case "papelera": abrirPapelera(); break;
        case "ver": vista = {nombre:"detalle", id}; render(); break;
        case "cambiar-numero": cambiarNumero(id); break;
        case "borrar": borrar(id); break;
        case "procesar": procesar(id); break;
      }
    });
    document.addEventListener("input", e => {
      if(e.target.id === "buscarCub"){
        filtro = e.target.value; const pos = e.target.selectionStart;
        render(); const b = $("buscarCub"); b.focus(); b.setSelectionRange(pos, pos);
      }
      if(e.target.id === "buscarMenu") pintarMenu();
    });
    document.addEventListener("change", e => { if(e.target.id === "detDesde" || e.target.id === "detHasta") guardarFechas(); });
    document.addEventListener("keydown", e => {
      if(D && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k"){ e.preventDefault(); $("buscarMenu").focus(); }
    });
    $("colapsar").addEventListener("click", () => document.body.classList.toggle("lat-mini"));
    $("abrirMenu").addEventListener("click", () => document.body.classList.toggle("lat-movil"));
  }
  const cerrarMenuMovil = () => document.body.classList.remove("lat-movil");

  let conectado = false;
  async function iniciar(){
    D = (await Boveda.leerDatos()) || structuredClone(VACIO);
    vista = {nombre:"cubicaciones"}; filtro = "";
    if(!conectado){
      conectar();
      Nomina.init({D:() => D, guardar, ventana, ico, uid, proyecto, perfil:perfilActual});
      conectado = true;
    }
    pintarPerfil(); render();
  }
  function cerrar(){ D = null; $("vista").innerHTML = ""; $("menuLateral").innerHTML = ""; }

  return {iniciar, cerrar, editarPerfil};
})();
