/* ==========================================================================
   Detalle de una cubicación · Nómina de maestros
   --------------------------------------------------------------------------
   Por partida:
     Cantidad      = N0 + N1 + N2 + N3 + N4
     P. Total      = Cantidad × P. Unit
     Ejecutado     = Σ (Ni × %Ni / 100) × P. Unit      (%Ni vacío = 100)
     Avance actual = Ejecutado − Avanzado (pagado en cubicaciones anteriores)
   Por maestro:
     ISR           = Avance actual × ISR%   (solo si el avance es positivo)
     Retenido      = Avance actual × Ret%   (si la cubicación tiene activo el retenido)
     Total a pagar = Avance actual − ISR − Desc. herramientas − Retenido
   ========================================================================== */
const Nomina = (() => {
  const NIV = 5;
  const UDS = ["PA","UD","M2","ML","M3","GL","KG","PL","P2","QQ","VJ","HR","DÍA","SEM"];
  const PAGOS = ["EFECTIVO","CHEQUE","TRANSFERENCIA"];
  const TABS = [
    ["resumen","Resumen"],["maestros","Nómina Maestros"],["casa","Personal Casa"],["casa2","Personal por la Casa 2"],
    ["historial","Historial Casa"],["id","Resumen I&D"],["docs","Documentación"],["chat","Chat Equipo"],
    ["descargos","T. Descargos"],["retenido","Retenido"],["presupuesto","Presupuesto Maestros"]
  ];

  let X;                       // contexto que entrega App (datos, guardar, ventana, íconos…)
  let cub = null;              // cubicación abierta
  const est = {tab:"maestros", qMaestro:"", qPartida:"", abiertos:new Set(), qLocal:{}, editando:null, doc:null, verSinPres:true, lineas:new Set()};

  const r2 = v => Math.round((v + Number.EPSILON) * 100) / 100;
  const num = v => { const x = parseFloat(String(v ?? "").replace(/,/g, "")); return Number.isFinite(x) ? x : 0; };
  const n2 = v => r2(v).toLocaleString("en-US", {minimumFractionDigits:2, maximumFractionDigits:2});
  const rd = v => "RD$ " + n2(v);
  const corto = v => { const a = Math.abs(v); return "RD$ " + (a >= 1e6 ? r2(v / 1e6).toFixed(1) + "M" : a >= 1e3 ? r2(v / 1e3).toFixed(1) + "K" : n2(v)); };
  const neg = v => v ? "-" + n2(v) : "0.00";
  const vacioA = v => (v === null || v === undefined || v === "") ? "" : v;

  const cfg = () => { const D = X.D(); D.config ||= {}; D.config.isr ??= 3; D.config.retencion ??= 5; D.config.zonas ||= []; return D.config; };
  const editable = () => cub && cub.estado === "borrador";

  /* ---------------- Cálculos ---------------- */
  function calcItem(it){
    let cant = 0, ej = 0;
    for(let i = 0; i < NIV; i++){
      const n = num(it.n[i]), p = vacioA(it.pct[i]) === "" ? 100 : num(it.pct[i]);
      cant += n; ej += n * p / 100;
    }
    const pu = num(it.punit), ejecutado = r2(ej * pu);
    return {cant:r2(cant), ptotal:r2(cant * pu), ejecutado, avanzado:r2(num(it.avanzado)), actual:r2(ejecutado - num(it.avanzado))};
  }
  function calcMaestro(m){
    const t = {ptotal:0, avanzado:0, actual:0, ejecutado:0};
    m.secciones.forEach(s => s.items.forEach(it => { const c = calcItem(it); for(const k in t) t[k] += c[k]; }));
    for(const k in t) t[k] = r2(t[k]);
    const base = Math.max(0, t.actual);   // la partida "Mov. Tierras" (Casa 2) también lleva ISR
    t.isr = r2(base * cfg().isr / 100);
    t.retenido = cub.retenido ? r2(base * cfg().retencion / 100) : 0;
    t.desc = r2(num(m.descHerram));
    t.total = r2(t.actual - t.isr - t.desc - t.retenido);
    return t;
  }
  /* Personal Casa 2 entra a la nómina como una partida automática "Mov. Tierras #N"
     en el maestro de confianza (por defecto JOSE ANTONIO HERRERA DELGADO). Lleva ISR como cualquier partida.
     Personal Casa (con SFS/AFP) se paga aparte. */
  function sincronizarCasa(c){
    if(c.estado !== "borrador" || !c.nomina) return;
    Casa2.asegurarConfianza(c);
    const monto = new Map();
    [Casa2.costoPorMaestro(c)].forEach(mp => mp.forEach((a, id) => { if(id) monto.set(id, r2((monto.get(id) || 0) + a.pagar)); }));
    c.nomina.forEach(m => {
      let actual = null, secA = null;
      m.secciones.forEach(se => se.items.forEach(it => { if(it.auto === "casa" && it.cub === c.id){ actual = it; secA = se; } }));
      const v = monto.get(m.id) || 0;
      if(v){
        if(!actual){
          let se = m.secciones.find(x => x.auto === "casa");
          if(!se){ se = {id:X.uid(), nombre:"PERSONAL CASA 2", auto:"casa", items:[]}; m.secciones.push(se); }
          actual = {id:X.uid(), auto:"casa", cub:c.id, ud:"PA", pct:[null,null,null,null,null], n:[null,1,null,null,null], avanzado:null, cuenta:"", negativo:false};
          se.items.push(actual);
        }
        Object.assign(actual, {desc:`Mov. Tierras #${c.numero}`, punit:v, n:[null,1,null,null,null], pct:[null,null,null,null,null], negativo:v < 0});
      }else if(actual){
        secA.items = secA.items.filter(it => it !== actual);
        if(secA.auto === "casa" && !secA.items.length) m.secciones = m.secciones.filter(x => x !== secA);
      }
    });
  }
  const sinAsignar = c => r2(Casa2.costoPorMaestro(c).get("")?.pagar || 0);

  function calcCub(c = cub){
    const prev = cub; cub = c;
    sincronizarCasa(c);
    const t = {maestros:c.nomina.length, ptotal:0, avanzado:0, actual:0, isr:0, desc:0, retenido:0, total:0};
    c.nomina.forEach(m => { const x = calcMaestro(m); ["ptotal","avanzado","actual","isr","desc","retenido","total"].forEach(k => t[k] += x[k]); });
    for(const k in t) if(k !== "maestros") t[k] = r2(t[k]);
    t.totalMaestros = t.total;
    t.casa = Casa.calcCasa(c);
    t.casa2 = Casa2.calcCasa(c);
    t.descuentos = r2(t.isr + t.desc + t.retenido + t.casa.descuentos + t.casa2.descuentos);
    t.casaSinMaestro = sinAsignar(c);   // lo que aún no tiene maestro se suma aparte para no perderlo
    t.total = r2(t.total + t.casa.pagar + t.casaSinMaestro);
    // resumen que usa la lista de cubicaciones
    c.maestros = t.maestros; c.precioTotal = t.ptotal; c.avance = t.actual; c.ayudantes = t.casa.personas + t.casa2.personas;
    cub = prev;
    return t;
  }

  /* Al crear una cubicación nueva: copia maestros y partidas de la anterior,
     y lo ejecutado hasta entonces pasa a ser "Avanzado". */
  function copiarDe(anterior){
    if(!anterior?.nomina?.length) return [];
    const prev = cub; cub = anterior;
    const copia = structuredClone(anterior.nomina);
    copia.forEach(m => m.secciones.forEach(s => s.items.forEach(it => { it.avanzado = calcItem(it).ejecutado; })));
    cub = prev;
    return copia;
  }

  /* ---------------- Guardado con espera (mientras se escribe) ---------------- */
  let tGuardar;
  function guardarLuego(){
    clearTimeout(tGuardar);
    marcarGuardado("Guardando…");
    tGuardar = setTimeout(async () => { calcCub(); await X.guardar(); marcarGuardado("Guardado"); }, 600);
  }
  async function guardarYa(){ clearTimeout(tGuardar); calcCub(); await X.guardar(); marcarGuardado("Guardado"); }
  function marcarGuardado(t){ const e = document.getElementById("estadoGuardado"); if(e){ e.textContent = t; e.classList.toggle("activo", t !== "Guardado"); } }

  /* ---------------- HTML ---------------- */
  const {esc} = {esc: s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))};
  const dis = () => editable() ? "" : " disabled";

  function html(c){
    cub = c;
    c.nomina ||= [];
    if(est.doc){ const m = buscarM(est.doc.mid); if(m) return documento(m, est.doc.completo); est.doc = null; }
    const t = calcCub(c), ico = X.ico, p = X.proyecto();
    const borr = editable();
    return `<div class="det-cab">
        <button class="btn-ico" data-vista="cubicaciones" title="Volver a Cubicaciones" aria-label="Volver a Cubicaciones">${ico("volver", 16)}</button>
        <span class="miga"><a href="#" data-vista="cubicaciones">Cubicaciones</a> / #${c.numero}</span>
        <h1>CUB. ${esc((p?.nombre || "").toUpperCase())} #${c.numero}</h1>
        ${c.estado === "borrador" ? '<span class="estado borrador">Borrador</span>' : '<span class="estado procesada">Procesada</span>'}
        <span class="guardado" id="estadoGuardado" aria-live="polite"></span>
        <div class="der">${borr ? `<button class="btn-pri" data-accion="procesar" data-id="${c.id}">${ico("check", 16)} Procesar cubicación</button>` : ""}</div>
      </div>

      <div class="det-campos">
        <div class="campo-det"><label for="detDesde">DESDE</label><input type="date" id="detDesde" value="${c.desde}"${dis()}></div>
        <div class="campo-det"><label for="detHasta">HASTA</label><input type="date" id="detHasta" value="${c.hasta}"${dis()}></div>
        <div class="campo-det"><label>PROYECTO</label><div class="solo-lectura">${esc((p?.nombre || "").toUpperCase())}</div></div>
        <div class="campo-det"><label>NÚMERO</label><div class="valor-num">#${c.numero}
          ${borr ? `<button class="btn-sec chico" data-accion="cambiar-numero" data-id="${c.id}">${ico("lapiz", 13)} Cambiar</button>`
                 : `<span class="nota-bloq">${ico("candado", 13)} Bloqueado</span>`}</div></div>
        <p class="error-det" id="errDet" role="alert"></p>
      </div>

      <div class="kpis det-kpis" id="kpisCub">${kpis(t)}</div>

      <div class="pestanas" role="tablist">${TABS.map(([id, txt]) =>
        `<button role="tab" aria-selected="${est.tab === id}" class="${est.tab === id ? "sel" : ""}" data-n="tab" data-tab="${id}">${txt}</button>`).join("")}</div>
      <div id="contTab">${contenidoTab()}</div>`;
  }

  function kpis(t){
    const ico = X.ico;
    return `<div class="tarjeta kpi"><div class="kpi-ico azul kpi-num">${t.maestros}</div><div><p>Maestros</p><b title="Precio total: ${rd(t.ptotal)}">${corto(t.ptotal)}</b></div></div>
      <div class="tarjeta kpi"><div class="kpi-ico verde">${ico("subir", 18)}</div><div><p>Avance Actual</p><b class="c-verde">${n2(t.actual)}</b></div></div>
      <div class="tarjeta kpi"><div class="kpi-ico rojo">${ico("bajar", 18)}</div><div><p>Descuentos</p><b class="c-rojo">${n2(t.descuentos)}</b></div></div>
      <div class="tarjeta kpi"><div class="kpi-ico cian">${ico("dolar", 18)}</div><div><p>Total a Pagar</p><b>${n2(t.total)}</b></div></div>`;
  }

  function contenidoTab(){
    if(est.tab === "maestros") return tabMaestros();
    if(est.tab === "resumen") return tabResumen();
    if(est.tab === "presupuesto") return tabPresupuesto();
    if(est.tab === "casa"){ Casa.abrir(cub); return Casa.tab(cub); }
    if(est.tab === "casa2"){ Casa2.abrir(cub); return Casa2.tab(cub); }
    const txt = TABS.find(x => x[0] === est.tab)[1];
    return `<div class="tarjeta vacia">${X.ico("clip", 30)}<p><b>${esc(txt)}</b></p><p>Esta pestaña se construirá en un siguiente paso.</p></div>`;
  }

  function tabResumen(){
    if(!cub.nomina.length) return `<div class="tarjeta vacia"><p><b>Todavía no hay maestros en esta cubicación.</b></p></div>${totalesCub(calcCub())}`;
    const filas = cub.nomina.map(m => ({m, t:calcMaestro(m)}));
    const tot = calcCub();
    return `<div class="tarjeta tabla-caja"><div class="tabla-scroll"><table class="t-resumen">
      <thead><tr><th>Maestro</th><th>Especialidad</th><th>Pago</th><th class="num">Precio total</th><th class="num">Avanzado</th><th class="num">Avance actual</th>
      <th class="num">ISR ${cfg().isr}%</th><th class="num">Desc. herram.</th>${cub.retenido ? `<th class="num">Retenido ${cfg().retencion}%</th>` : ""}<th class="num">Total a pagar</th></tr></thead>
      <tbody>${filas.map(({m, t}) => `<tr><td><b>${esc(m.nombre)}</b>${m.cedula ? `<br><small>${esc(m.cedula)}</small>` : ""}</td><td>${esc(m.especialidad)}</td><td>${esc(m.pago)}</td>
        <td class="num">${n2(t.ptotal)}</td><td class="num">${n2(t.avanzado)}</td><td class="num verde">${n2(t.actual)}</td>
        <td class="num c-rojo">${t.isr ? "-" + n2(t.isr) : "0.00"}</td><td class="num c-rojo">${t.desc ? "-" + n2(t.desc) : "0.00"}</td>
        ${cub.retenido ? `<td class="num c-rojo">${t.retenido ? "-" + n2(t.retenido) : "0.00"}</td>` : ""}<td class="num fuerte">${n2(t.total)}</td></tr>`).join("")}</tbody>
      <tfoot><tr><td colspan="3">TOTAL (${tot.maestros} maestros)</td><td class="num">${n2(tot.ptotal)}</td><td class="num">${n2(tot.avanzado)}</td><td class="num verde">${n2(tot.actual)}</td>
        <td class="num c-rojo">${neg(tot.isr)}</td><td class="num c-rojo">${neg(tot.desc)}</td>${cub.retenido ? `<td class="num c-rojo">${neg(tot.retenido)}</td>` : ""}<td class="num fuerte">${n2(tot.total)}</td></tr></tfoot>
    </table></div></div>
    ${totalesCub(tot)}`;
  }

  /* ---------------- Presupuesto Maestros ----------------
     Por maestro: avance de esta cubicación, lo cubicado a la fecha (todo lo ejecutado hasta hoy)
     y lo presupuestado. El presupuesto se guarda en el proyecto (vale para todas sus cubicaciones). */
  const presupuestos = () => { const p = X.proyecto(); p.presupuestos ||= {}; return p.presupuestos; };
  const presDe = m => num(presupuestos()[m.id]);

  function datosPres(){
    const filas = cub.nomina.map(m => { const t = calcMaestro(m), pres = presDe(m);
      return {m, actual:t.actual, fecha:t.ejecutado, pres, disp:r2(pres - t.ejecutado), avPres:pres ? t.ejecutado / pres * 100 : null}; });
    const gasto = r2(filas.reduce((a, f) => a + f.fecha, 0));
    filas.forEach(f => f.pctGasto = gasto ? f.fecha / gasto * 100 : 0);
    const vis = filas.filter(f => est.verSinPres || f.pres);
    const sum = k => r2(vis.reduce((a, f) => a + f[k], 0));
    const tot = {actual:sum("actual"), fecha:sum("fecha"), pres:sum("pres"), disp:0, pctGasto:vis.reduce((a, f) => a + f.pctGasto, 0)};
    tot.disp = r2(tot.pres - vis.filter(f => f.pres).reduce((a, f) => a + f.fecha, 0));
    tot.avPres = tot.pres ? vis.filter(f => f.pres).reduce((a, f) => a + f.fecha, 0) / tot.pres * 100 : null;
    return {filas, vis, tot, gasto, sinPres:filas.filter(f => !f.pres).length};
  }
  const pct = v => (v === null ? "—" : (Math.round(v * 10) / 10).toLocaleString("en-US", {minimumFractionDigits:1, maximumFractionDigits:1}) + "%");
  const barra = (v, cls = "") => `<span class="pb-barra ${cls}"><i style="width:${Math.min(100, Math.max(0, v || 0)).toFixed(1)}%"></i></span>`;
  const celdasPres = f => `
      <td class="num verde" data-p="actual">${n2(f.actual)}</td>
      <td class="num" data-p="fecha">${n2(f.fecha)}</td>`;
  const celdasDerivadas = f => `
      <td class="num${f.pres && f.disp < 0 ? " pb-sobre" : ""}" data-p="disp">${!f.pres ? "—" : f.disp < 0 ? `+${n2(-f.disp)} <small>sobre guía</small>` : n2(f.disp)}</td>
      <td data-p="avPres"><div class="pb-celda">${f.avPres === null ? '<span class="pb-sin">Sin presupuesto</span>' : `${barra(f.avPres, f.avPres > 100 ? "sobre" : "ok")}<b>${pct(f.avPres)}</b>`}</div></td>
      <td data-p="pctGasto"><div class="pb-celda">${barra(f.pctGasto, "gasto")}<b>${pct(f.pctGasto)}</b></div></td>`;

  function tabPresupuesto(){
    if(!cub.nomina.length) return `<div class="tarjeta vacia"><p><b>Todavía no hay maestros en esta cubicación.</b></p></div>`;
    const ico = X.ico, d = datosPres();
    const filas = d.vis.map(f => `<tr data-pm="${f.m.id}" class="${est.lineas.has(f.m.id) ? "abierta" : ""}">
        <td><b>${esc(f.m.nombre)}</b><br><small>${esc(f.m.especialidad || "")}</small></td>
        ${celdasPres(f)}
        <td class="num"><input class="in-pres" data-n="pres" data-mid="${f.m.id}" inputmode="decimal" placeholder="0.00" value="${f.pres ? n2(f.pres) : ""}" aria-label="Presupuesto de ${esc(f.m.nombre)}"></td>
        ${celdasDerivadas(f)}
        <td class="acc"><button class="btn-ico${est.lineas.has(f.m.id) ? " sel" : ""}" data-n="linea" data-mid="${f.m.id}" title="Línea de tiempo de ${esc(f.m.nombre)}" aria-expanded="${est.lineas.has(f.m.id)}">${ico("reloj", 15)}</button></td>
      </tr>${est.lineas.has(f.m.id) ? `<tr class="fila-linea"><td colspan="8">${lineaTiempo(f.m)}</td></tr>` : ""}`).join("");
    return `<div class="barra-nom">
        <p class="nota-pres">El presupuesto es solo una <b>guía</b>: no bloquea ni cambia ningún pago. Se guarda por proyecto y se usa en todas sus cubicaciones. “Cubicado a la fecha” es todo lo ejecutado hasta esta cubicación.</p>
        <label class="check-pres"><input type="checkbox" data-n="ver-sin-pres"${est.verSinPres ? " checked" : ""}> Mostrar maestros sin presupuesto${d.sinPres ? ` <span class="cuenta">${d.sinPres}</span>` : ""}</label>
      </div>
      <div class="tarjeta tabla-caja"><div class="tabla-scroll"><table class="t-resumen t-pres">
        <thead><tr><th>Maestro</th><th class="num">Cubicación actual<br><small>#${cub.numero}</small></th><th class="num">Cubicado a la fecha</th><th class="num">Presupuestado</th>
          <th class="num">Disponible según guía</th><th>Avance del presupuesto</th><th>% del gasto</th><th class="acc"><span class="sr">Línea de tiempo</span></th></tr></thead>
        <tbody>${filas || `<tr><td colspan="8" class="sin">Ningún maestro tiene presupuesto todavía. Marca “Mostrar maestros sin presupuesto” para escribirlo.</td></tr>`}</tbody>
        <tfoot><tr data-pm="__total"><td>TOTAL (${d.vis.length} de ${d.filas.length} maestros)</td>${celdasPres(d.tot)}<td class="num" data-p="pres">${n2(d.tot.pres)}</td>${celdasDerivadas(d.tot)}<td></td></tr></tfoot>
      </table></div></div>
      <p class="nota-pres pie">% del gasto: parte de lo cubicado a la fecha en toda la obra (${rd(d.gasto)}) que corresponde a cada maestro.</p>`;
  }

  // Actualiza números y barras sin redibujar la tabla (para no perder el foco del campo)
  function refrescarPres(){
    const d = datosPres(), cambia = (tr, f) => { if(!tr) return;
      const tmp = document.createElement("tbody"); tmp.innerHTML = `<tr>${celdasDerivadas(f)}</tr>`;
      ["disp","avPres","pctGasto"].forEach((k, i) => tr.querySelector(`[data-p="${k}"]`).replaceWith(tmp.firstChild.children[0])); };
    d.vis.forEach(f => cambia(document.querySelector(`tr[data-pm="${f.m.id}"]`), f));
    const tt = document.querySelector('tr[data-pm="__total"]');
    if(tt){ cambia(tt, d.tot); tt.querySelector('[data-p="pres"]').textContent = n2(d.tot.pres); }
  }

  /* Línea de tiempo del maestro: cada nómina del proyecto hasta esta, lo que se le pagó y su partida de mayor gasto */
  function lineaTiempo(m){
    const nombre = String(m.nombre || "").trim().toUpperCase();
    const cubs = X.D().cubicaciones.filter(c => c.proyectoId === cub.proyectoId && !c.borrada && c.numero <= cub.numero).sort((a, b) => a.numero - b.numero);
    const prev = cub, pasos = [];
    let acum = 0;
    cubs.forEach(c => {
      const mm = (c.nomina || []).find(x => x.id === m.id) || (c.nomina || []).find(x => String(x.nombre || "").trim().toUpperCase() === nombre);
      if(!mm) return;
      cub = c;
      const t = calcMaestro(mm);
      let top = null;
      mm.secciones.forEach(se => se.items.forEach(it => { const a = calcItem(it).actual; if(a > 0 && (!top || a > top.monto)) top = {desc:it.desc || "Sin descripción", sec:se.nombre, monto:a}; }));
      acum = r2(acum + t.total);
      pasos.push({c, t, top, acum});
    });
    cub = prev;
    if(!pasos.length) return `<p class="lt-vacia">No hay nóminas anteriores de este maestro.</p>`;
    const fecha = f => f ? f.split("-").reverse().join("/") : "";
    return `<div class="lt">
      <div class="lt-cab"><b>Línea de tiempo · ${esc(m.nombre)}</b><span>${pasos.length} nómina${pasos.length === 1 ? "" : "s"} · Pagado acumulado <b>${rd(pasos.at(-1).acum)}</b></span></div>
      <ol class="lt-lista">${pasos.map(({c, t, top, acum}) => `<li class="${c.id === prev.id ? "actual" : ""}">
        <div class="lt-n"><b>Nómina N-${c.numero}</b><small>${fecha(c.desde)} – ${fecha(c.hasta)}</small>
          <span class="estado ${c.estado}">${c.estado === "borrador" ? "Borrador" : "Procesada"}</span></div>
        <div class="lt-monto"><span>Pagado</span><b>${rd(t.total)}</b><small>Acumulado ${n2(acum)}</small></div>
        <div class="lt-top"><span>Partida de mayor gasto</span>${top ? `<b>${esc(top.desc)}</b><small>${esc(top.sec || "")} · ${n2(top.monto)}</small>` : `<small class="lt-sin">Sin avance en esta nómina</small>`}</div>
      </li>`).join("")}</ol></div>`;
  }

  const totalesCub = t => `<div class="tarjeta tot-cub">
      <div><span>Maestros · a pagar</span><b>${n2(t.totalMaestros)}</b></div>
      <div><span>Personal Casa · a pagar</span><b>${n2(t.casa.pagar)}</b></div>
      <div><span>Personal Casa 2 · incluido en Mov. Tierras</span><b>${n2(t.casa2.pagar)}</b></div>
      ${t.casaSinMaestro ? `<div class="c-rojo"><span>Personal Casa 2 sin maestro asignado</span><b>${n2(t.casaSinMaestro)}</b></div>` : ""}
      <div class="c-azul"><span>Total de la cubicación</span><b class="grande">${n2(t.total)}</b></div>
    </div>`;

  function coincideMaestro(m){
    const q = est.qMaestro.trim().toLowerCase();
    if(q && !(`${m.nombre} ${m.cedula} ${m.especialidad}`.toLowerCase().includes(q))) return false;
    if(est.qPartida.trim()) return m.secciones.some(s => s.items.some(it => coincidePartida(it, est.qPartida)));
    return true;
  }
  const coincidePartida = (it, q) => !q.trim() || `${it.desc} ${it.cuenta}`.toLowerCase().includes(q.trim().toLowerCase());

  function tabMaestros(){
    const ico = X.ico, borr = editable();
    return `<div class="barra-nom">
        <label class="buscar-tabla">${ico("lupa", 15)}<input data-n="qMaestro" type="search" placeholder="Buscar maestro..." value="${esc(est.qMaestro)}" aria-label="Buscar maestro"></label>
        <div class="der">
          <button class="btn-sec${cub.retenido ? " activo" : ""}" data-n="retenido" aria-pressed="${!!cub.retenido}"${dis()} title="Retener el ${cfg().retencion}% del avance actual a cada maestro">${cfg().retencion}% Retenido${cub.retenido ? " ✓" : ""}</button>
          ${borr ? `<button class="btn-pri" data-n="agregar-maestro">${ico("mas", 16)} Agregar Maestro</button>` : ""}
        </div>
      </div>
      <label class="buscar-tabla ancho">${ico("lupa", 15)}<input data-n="qPartida" type="search" placeholder="Buscar partida en todos los maestros..." value="${esc(est.qPartida)}" aria-label="Buscar partida en todos los maestros"></label>
      <div id="listaMaestros">${listaMaestros()}</div>`;
  }

  function listaMaestros(){
    const ico = X.ico, borr = editable();
    const lista = cub.nomina.filter(coincideMaestro);
    if(lista.length) return lista.map(bloqueMaestro).join("");
    if(cub.nomina.length) return `<div class="tarjeta vacia chica"><p>Ningún maestro coincide con la búsqueda.</p></div>`;
    return `<div class="tarjeta vacia">${ico("casco", 30)}<p><b>Todavía no hay maestros en esta cubicación.</b></p>
      ${borr ? `<p>Agrega el primer maestro para empezar a cargar sus partidas.</p><button class="btn-pri" data-n="agregar-maestro">${ico("mas", 16)} Agregar Maestro</button>` : ""}</div>`;
  }

  /* Edición en línea de nombre, cédula y actividad (lápiz) */
  function especialidades(){
    const esp = [...new Set(X.D().cubicaciones.flatMap(c => (c.nomina || []).map(x => x.especialidad)).filter(Boolean))];
    return ["ALBAÑILERÍA","CARPINTERÍA","ELECTRICIDAD","PLOMERÍA","PINTURA","PISOS Y REVESTIMIENTO","HERRERÍA","JARDINERÍA","REPLANTEO","TERMINACIÓN",...esp].filter((v, i, a) => a.indexOf(v) === i);
  }
  function edicionMaestro(m){
    return `<div class="m-edicion">
      <input data-ed="nombre" maxlength="80" value="${esc(m.nombre)}" placeholder="Nombre del maestro" aria-label="Nombre del maestro">
      <input data-ed="cedula" maxlength="20" value="${esc(m.cedula || "")}" placeholder="Cédula" aria-label="Cédula">
      <input data-ed="especialidad" list="dl-esp-${m.id}" maxlength="40" value="${esc(m.especialidad || "")}" placeholder="Actividad" aria-label="Actividad">
      <datalist id="dl-esp-${m.id}">${especialidades().map(e => `<option value="${esc(e)}">`).join("")}</datalist>
      <button class="btn-pri chico" data-n="ed-guardar">Guardar</button>
      <button class="btn-sec chico" data-n="ed-cancelar">Cancelar</button>
      <span class="ed-error" role="alert"></span>
    </div>`;
  }
  async function guardarEdicion(m){
    const b = document.querySelector(`[data-m="${m.id}"] .m-edicion`); if(!b) return;
    const v = k => b.querySelector(`[data-ed="${k}"]`).value.trim();
    const nombre = v("nombre").toUpperCase(), err = b.querySelector(".ed-error");
    if(!nombre){ err.textContent = "Escribe el nombre."; return; }
    if(cub.nomina.some(x => x.nombre === nombre && x !== m)){ err.textContent = "Ya hay un maestro con ese nombre."; return; }
    Object.assign(m, {nombre, cedula:v("cedula"), especialidad:v("especialidad").toUpperCase()});
    est.editando = null; await guardarYa(); repintarBloque(m);
  }

  /* ---------------- Documentos del maestro (para firma / completo) ---------------- */
  function documento(m, completo){
    const ico = X.ico, p = X.proyecto(), t = calcMaestro(m), proy = esc((p?.nombre || "").toUpperCase());
    const tipo = completo ? "Documento Completo" : "Documento para Firma";
    const estado = cub.estado === "borrador" ? "Borrador" : "Procesada";
    const fecha = iso => iso ? iso.split("-").reverse().join("/") : "";
    const ahora = new Date(), hoy = ahora.toLocaleDateString("es-DO", {day:"2-digit", month:"2-digit", year:"numeric"}) + " " + ahora.toLocaleTimeString("es-DO", {hour:"2-digit", minute:"2-digit"});
    const tieneValor = it => it.desc?.trim() || it.n.some(x => vacioA(x) !== "") || vacioA(it.punit) !== "" || vacioA(it.avanzado) !== "";
    const secs = m.secciones.map(se => ({se, items:se.items.filter(it => completo ? tieneValor(it) : calcItem(it).actual !== 0)})).filter(x => x.items.length);
    const niveles = [0,1,2,3,4].filter(i => secs.some(x => x.items.some(it => vacioA(it.n[i]) !== "")));
    const pct = (it, i) => vacioA(it.n[i]) === "" ? "" : (vacioA(it.pct[i]) === "" ? 100 : num(it.pct[i])) + "%";
    const cls = v => v > 0 ? "pos" : v < 0 ? "neg" : "cero";
    const tabla = ({se, items}) => {
      const st = items.reduce((a, it) => { const c = calcItem(it); a.pt += c.ptotal; a.av += c.avanzado; a.ac += c.actual; return a; }, {pt:0, av:0, ac:0});
      return `<section class="doc-bloque">
        <h4 class="doc-sec"><span>${esc(se.nombre)}</span><small>${items.length} partida${items.length === 1 ? "" : "s"}</small></h4>
        <table class="doc-tabla"><thead><tr><th class="c-d">Descripción</th><th>UD</th>${niveles.map(i => `<th class="num">%N${i}</th><th class="num">N${i}</th>`).join("")}
          <th class="num">Cant.</th><th class="num">P. Unit</th><th class="num">P. Total</th><th class="num">Avanzado</th><th class="num">Avance actual</th></tr></thead>
        <tbody>${items.map(it => { const c = calcItem(it); return `<tr class="${it.negativo ? "ajuste" : ""}"><td class="c-d">${esc(it.desc)}</td><td>${esc(it.ud)}</td>
          ${niveles.map(i => `<td class="num tenue">${pct(it, i)}</td><td class="num">${vacioA(it.n[i]) === "" ? "" : num(it.n[i])}</td>`).join("")}
          <td class="num">${n2(c.cant)}</td><td class="num">${n2(num(it.punit))}</td><td class="num">${n2(c.ptotal)}</td><td class="num">${n2(c.avanzado)}</td>
          <td class="num actual ${cls(c.actual)}">${n2(c.actual)}</td></tr>`; }).join("")}</tbody>
        ${secs.length > 1 ? `<tfoot><tr><td colspan="${4 + niveles.length * 2}">Subtotal ${esc(se.nombre)}</td><td class="num">${n2(st.pt)}</td><td class="num">${n2(st.av)}</td><td class="num actual ${cls(st.ac)}">${n2(st.ac)}</td></tr></tfoot>` : ""}
        </table></section>`;
    };
    return `<div class="doc-barra">
        <span class="miga"><a href="#" data-n="doc-volver">Cub #${cub.numero}</a> / <b>${tipo} — ${esc(m.nombre)}</b></span>
        <div class="der">
          <span class="doc-archivo" title="Nombre con el que se guarda el PDF">${ico("doc", 13)} ${esc(nombreArchivo(m))}.pdf</span>
          <button class="btn-pri" data-n="doc-imprimir">${ico("doc", 15)} Imprimir / Guardar PDF</button>
          <button class="btn-sec" data-n="doc-volver">Volver</button>
        </div>
      </div>
      <article class="hoja-doc" id="docMaestro">
        <header class="doc-cab">
          <img src="assets/simap-logo-bn.png" alt="Grupo SIMAP" class="doc-logo">
          <div class="doc-titulo">
            <p class="doc-eyebrow">Cubicación de mano de obra · ${tipo}</p>
            <h2>Nómina N-${cub.numero}</h2>
            <p class="doc-proy">${proy}<span class="doc-chip ${cub.estado}">${estado.toUpperCase()}</span></p>
          </div>
        </header>
        <div class="doc-ficha">
          <div class="f-maestro"><span>Maestro</span><b>${esc(m.nombre)}</b></div>
          <div><span>Cédula</span><b>${esc(m.cedula || "—")}</b></div>
          <div><span>Actividad</span><b>${esc(m.especialidad || "—")}</b></div>
          <div><span>Forma de pago</span><b>${esc(m.pago || "—")}</b></div>
          <div><span>Período</span><b>${fecha(cub.desde)} – ${fecha(cub.hasta)}</b></div>
        </div>
        ${secs.map(tabla).join("") || `<p class="doc-vacio">${completo ? "Este maestro no tiene partidas." : "Este maestro no tiene partidas con avance en esta cubicación."}</p>`}
        <div class="doc-resumen">
          <div class="r-sec"><span>Precio total acumulado</span><b>${n2(t.ptotal)}</b></div>
          <div class="r-sec"><span>Pago avanzado</span><b>${n2(t.avanzado)}</b></div>
          <div class="r-actual"><span>Avance actual</span><b>${n2(t.actual)}</b></div>
          <div class="r-desc"><span>ISR (${cfg().isr}%)</span><b>${neg(t.isr)}</b></div>
          ${t.desc ? `<div class="r-desc"><span>Desc. herramientas / materiales${m.descConcepto ? ` · ${esc(m.descConcepto)}` : ""}</span><b>${neg(t.desc)}</b></div>` : ""}
          ${t.retenido ? `<div class="r-desc"><span>Retenido (${cfg().retencion}%)</span><b>${neg(t.retenido)}</b></div>` : ""}
          <div class="r-total"><span>Total a pagar</span><b>RD$ ${n2(t.total)}</b></div>
          <div class="r-pago"><span>Forma de pago</span><b>${esc(m.pago || "")}</b></div>
        </div>
        <div class="doc-firma">
          <div class="linea"></div>
          <b>${esc(m.nombre)}</b>
          ${m.cedula ? `<span>CED: ${esc(m.cedula)}</span>` : ""}
          <small>Fecha: ____/____/______ | Nómina N-${cub.numero} | ${proy}</small>
        </div>
        <footer class="doc-pie"><span>Grupo SIMAP · Sistema de Nómina</span><span>Nómina N-${cub.numero} · ${proy} · ${estado} · Generado ${hoy}</span></footer>
        <style>@media print{@page{
          @bottom-left{content:"Grupo SIMAP · Sistema de Nómina"}
          @bottom-right{content:"${cssTexto(`Nómina N-${cub.numero} · ${(p?.nombre || "").toUpperCase()} · ${estado} · Generado ${hoy} · Página `)}" counter(page) " de " counter(pages)}
        }}</style>
      </article>`;
  }
  const cssTexto = t => String(t).replace(/[\\"]/g, "\\$&").replace(/[<>\n]/g, " ");
  // Nombre del PDF: NombreMaestro_N-NumeroNomina_EstatusNomina
  function nombreArchivo(m){
    const limpio = String(m?.nombre || "Maestro").replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, " ").trim();
    return `${limpio}_N-${cub.numero}_${cub.estado === "borrador" ? "Borrador" : "Procesada"}`;
  }
  function abrirDoc(m, completo){
    est.doc = {mid:m.id, completo}; est.scroll = window.scrollY;
    document.getElementById("vista").innerHTML = html(cub); window.scrollTo(0, 0);
  }
  function cerrarDoc(){
    const mid = est.doc?.mid; est.doc = null;
    document.getElementById("vista").innerHTML = html(cub);
    document.querySelector(`[data-m="${mid}"]`)?.scrollIntoView({block:"center"});
  }
  function imprimirDoc(){
    const m = buscarM(est.doc?.mid), titulo = document.title;
    document.title = nombreArchivo(m);   // el navegador usa el título como nombre del PDF
    window.print();
    setTimeout(() => document.title = titulo, 500);
  }

  // Ayudantes de Personal Casa 2 cargados a este maestro (informativo: se pagan en esa pestaña)
  function pillAyudantes(m){
    const a = Casa2.costoPorMaestro(cub).get(m.id);
    if(!a) return "";
    return `<button class="pill-ayud" data-n="ver-casa2" title="Ayudantes de Personal Casa 2 asignados a este maestro">${X.ico("users", 13)} ${a.personas} ayudante${a.personas === 1 ? "" : "s"} · ${n2(a.pagar)}</button>`;
  }
  function bloqueMaestro(m){
    const ico = X.ico, t = calcMaestro(m);
    const abierto = est.abiertos.has(m.id) || !!est.qPartida.trim();
    const zonas = cfg().zonas;
    return `<section class="maestro tarjeta${abierto ? " abierto" : ""}" data-m="${m.id}">
      <div class="m-cab">
        <div class="m-info">
          ${est.editando === m.id && editable() ? edicionMaestro(m) : `<div class="m-nombre"><b>${esc(m.nombre)}</b>${m.cedula ? `<span class="m-ced">— CED: ${esc(m.cedula)}</span>` : ""}</div>`}
          <div class="m-tags">
            ${m.especialidad ? `<span class="tag">${esc(m.especialidad)}</span>` : ""}
            <select class="sel-mini" data-campo="zona"${dis()} aria-label="Zona">
              <option value="">+ Zona</option>${zonas.map(z => `<option${z === m.zona ? " selected" : ""}>${esc(z)}</option>`).join("")}
              ${editable() ? '<option value="__nueva">Nueva zona…</option>' : ""}</select>
            <select class="sel-mini" data-campo="pago"${dis()} aria-label="Forma de pago">${PAGOS.map(p => `<option${p === m.pago ? " selected" : ""}>${p}</option>`).join("")}</select>
          </div>
        </div>
        <div class="m-der">
          ${abierto && m.secciones.length > 1 ? `<select class="sel-mini" data-n="ir-seccion" aria-label="Ir a sección"><option value="">Ir a sección…</option>${m.secciones.map(s => `<option value="${s.id}">${esc(s.nombre)}</option>`).join("")}</select>` : ""}
          ${abierto ? `<input class="in-mini" data-n="qLocal" type="search" placeholder="Buscar partida..." value="${esc(est.qLocal[m.id] || "")}" aria-label="Buscar partida de ${esc(m.nombre)}">` : ""}
          <span class="pill-avance" data-tot="pill">Avance Actual: ${n2(t.actual)}</span>
          ${editable() ? `<button class="btn-ico${est.editando === m.id ? " sel" : ""}" data-n="editar-maestro" title="Editar nombre, cédula y actividad" aria-label="Editar datos de ${esc(m.nombre)}">${ico("lapiz", 14)}</button>` : ""}
          <button class="btn-ico doc-gris" data-n="doc-firma" title="Documento para firma: solo las partidas con avance en esta cubicación" aria-label="Documento para firma de ${esc(m.nombre)}">${ico("doc", 15)}</button>
          <button class="btn-ico doc-azul" data-n="doc-completo" title="Documento completo: todas las partidas, también las que no se cubicaron" aria-label="Documento completo de ${esc(m.nombre)}">${ico("doc", 15)}</button>
          ${editable() ? `<button class="btn-ico peligro" data-n="borrar-maestro" title="Quitar maestro" aria-label="Quitar a ${esc(m.nombre)}">${ico("papelera", 14)}</button>` : ""}
          <button class="btn-ico" data-n="abrir" aria-expanded="${abierto}" title="${abierto ? "Cerrar" : "Ver partidas"}" aria-label="${abierto ? "Cerrar" : "Ver"} partidas de ${esc(m.nombre)}">${ico(abierto ? "arriba" : "abajo", 16)}</button>
        </div>
      </div>
      ${abierto ? cuerpoMaestro(m, t) : ""}
    </section>`;
  }

  function cuerpoMaestro(m, t){
    const ico = X.ico, borr = editable();
    const q = est.qPartida.trim() || (est.qLocal[m.id] || "");
    const cab = `<tr><th class="c-desc">Descripción</th><th>UD</th>${[0,1,2,3,4].map(i => `<th class="c-n">%N${i}</th>`).join("")}${[0,1,2,3,4].map(i => `<th class="c-n">N${i}</th>`).join("")}
      <th class="num">Cant.</th><th class="num">P. Unit</th><th class="num">P. Total</th><th class="num">Avanzado</th><th class="num c-verde">Avance actual</th><th>Cuenta M.O.</th>${borr ? "<th></th>" : ""}</tr>`;
    const cuerpo = m.secciones.map((s, si) => {
      const items = s.items.filter(it => coincidePartida(it, q));
      if(q && !items.length) return "";
      return `<tbody data-s="${s.id}" id="sec-${s.id}">
        <tr class="fila-sec"><td colspan="2" class="c-desc-sec"><input class="in-sec" data-campo="sec-nombre" value="${esc(s.nombre)}"${s.auto ? " disabled" : dis()} aria-label="Nombre de la sección"></td>
          <td colspan="${borr ? 17 : 16}">${borr ? `<div class="acc-fila">
            <button class="btn-mini" data-n="sec-subir" title="Subir sección"${si === 0 ? " disabled" : ""}>${ico("arriba", 12)}</button>
            <button class="btn-mini" data-n="sec-bajar" title="Bajar sección"${si === m.secciones.length - 1 ? " disabled" : ""}>${ico("abajo", 12)}</button>
            ${s.auto ? `<span class="nota-auto">Se llena sola con el total de Personal Casa 2</span>` : `<button class="btn-mini" data-n="item" title="Agregar partida a esta sección">${ico("mas", 12)}</button>
            <button class="btn-mini rojo" data-n="sec-borrar" title="Quitar sección">${ico("x", 12)}</button>`}</div>` : ""}</td></tr>
        ${items.map((it, ii) => filaItem(it, ii, s.items.length)).join("")}
        ${!s.items.length ? `<tr><td colspan="19" class="sin">Sección vacía.${borr ? " Usa “+ Item” para agregar una partida." : ""}</td></tr>` : ""}
      </tbody>`;
    }).join("");
    return `<div class="m-cuerpo">
      <div class="tabla-scroll"><table class="t-partidas"><thead>${cab}</thead>${cuerpo || `<tbody><tr><td colspan="19" class="sin">${q ? "Ninguna partida coincide." : "Sin partidas todavía."}</td></tr></tbody>`}</table></div>
      ${borr ? `<div class="m-botones">
        <button class="btn-sec chico" data-n="item">${ico("mas", 13)} Item</button>
        <button class="btn-sec chico rojo" data-n="item-neg">${ico("mas", 13)} Item Negativo (Ajuste)</button>
        <button class="btn-sec chico" data-n="seccion">${ico("mas", 13)} Sección</button></div>` : ""}
      <div class="caja-desc">
        <p class="cd-titulo">DESCUENTO HERRAMIENTAS / MATERIALES — ${esc(m.nombre)}</p>
        <div class="cd-campos">
          <div><label for="dh-${m.id}">MONTO A DESCONTAR</label><input id="dh-${m.id}" data-campo="descHerram" inputmode="decimal" value="${vacioA(m.descHerram)}" placeholder="0.00"${dis()}></div>
          <div class="cd-concepto"><label for="dc-${m.id}">CONCEPTO</label><input id="dc-${m.id}" data-campo="descConcepto" value="${esc(m.descConcepto || "")}" placeholder="Ej.: Pulidora prestada, cemento…"${dis()}></div>
        </div>
      </div>
      <div class="m-pie" data-tot="pie">${pieMaestro(t)}</div>
    </div>`;
  }

  const pieMaestro = t => `
    <div><span>PRECIO TOTAL</span><b>${n2(t.ptotal)}</b></div>
    <div><span>AVANZADO</span><b>${n2(t.avanzado)}</b></div>
    <div class="c-verde"><span>AVANCE ACTUAL</span><b>${n2(t.actual)}</b></div>
    <div class="c-rojo"><span>DESC. HERRAM.</span><b>${t.desc ? "-" + n2(t.desc) : "0"}</b></div>
    <div class="c-rojo"><span>ISR ${cfg().isr}%</span><b>${t.isr ? "-" + n2(t.isr) : "0.00"}</b></div>
    ${cub.retenido ? `<div class="c-rojo"><span>RETENIDO ${cfg().retencion}%</span><b>${t.retenido ? "-" + n2(t.retenido) : "0.00"}</b></div>` : ""}
    <div class="c-azul"><span>TOTAL A PAGAR</span><b class="grande">${n2(t.total)}</b></div>`;

  function filaItem(it, ii, total){
    const c = calcItem(it), ico = X.ico, borr = editable() && !it.auto;
    const d = it.auto ? " disabled" : dis();
    return `<tr data-i="${it.id}" class="${it.negativo ? "neg" : ""}${c.actual !== 0 ? " con-avance" : ""}${it.auto ? " fila-auto" : ""}">
      <td class="c-desc"><input data-campo="desc" value="${esc(it.desc)}" placeholder="${it.negativo ? "Descripción del ajuste" : "Descripción de la partida"}"${d} aria-label="Descripción">${it.auto ? `<span class="tag-auto" title="Partida automática: total a pagar de Personal Casa 2 cargado a este maestro. Se actualiza sola.">AUTO · Casa 2</span>` : ""}</td>
      <td><select data-campo="ud"${d} aria-label="Unidad">${UDS.map(u => `<option${u === it.ud ? " selected" : ""}>${u}</option>`).join("")}</select></td>
      ${[0,1,2,3,4].map(i => `<td class="c-n"><input class="pct" data-campo="pct-${i}" inputmode="decimal" value="${vacioA(it.pct[i])}" placeholder="${num(it.n[i]) ? "100" : ""}"${d} aria-label="% ejecutado nivel ${i}"></td>`).join("")}
      ${[0,1,2,3,4].map(i => `<td class="c-n"><input data-campo="n-${i}" inputmode="decimal" value="${vacioA(it.n[i])}"${d} aria-label="Cantidad nivel ${i}"></td>`).join("")}
      <td class="num fuerte" data-c="cant">${n2(c.cant)}</td>
      <td class="num"><input class="der" data-campo="punit" inputmode="decimal" value="${vacioA(it.punit)}"${d} aria-label="Precio unitario"></td>
      <td class="num" data-c="ptotal">${n2(c.ptotal)}</td>
      <td class="num"><input class="der" data-campo="avanzado" inputmode="decimal" value="${vacioA(it.avanzado)}" placeholder="0.00"${d} aria-label="Avanzado" title="Lo ya pagado en cubicaciones anteriores"></td>
      <td class="num c-verde fuerte" data-c="actual">${n2(c.actual)}</td>
      <td><select class="in-cuenta" data-campo="cuenta"${d} aria-label="Cuenta de mano de obra">${opcionesCuenta(it.cuenta)}</select></td>
      ${editable() && it.auto ? `<td></td>` : ""}
      ${borr ? `<td><div class="acc-fila">
        <button class="btn-mini" data-n="it-subir" title="Subir"${ii === 0 ? " disabled" : ""}>${ico("arriba", 12)}</button>
        <button class="btn-mini" data-n="it-bajar" title="Bajar"${ii === total - 1 ? " disabled" : ""}>${ico("abajo", 12)}</button>
        <button class="btn-mini" data-n="it-insertar" title="Insertar partida debajo">${ico("mas", 12)}</button>
        <button class="btn-mini" data-n="it-duplicar" title="Duplicar partida">${ico("copiar", 12)}</button>
        <button class="btn-mini rojo" data-n="it-borrar" title="Quitar partida">${ico("x", 12)}</button></div></td>` : ""}
    </tr>`;
  }


  /* ---------------- Utilidades de modelo ---------------- */
  const nuevoItem = (negativo = false) => ({id:X.uid(), desc:"", ud:"PA", pct:[null,null,null,null,null], n:[null,null,null,null,null], punit:null, avanzado:null, cuenta:"", negativo});
  const buscarM = id => cub.nomina.find(m => m.id === id);
  function ubicar(el){
    const m = buscarM(el.closest("[data-m]")?.dataset.m);
    const s = m?.secciones.find(x => x.id === el.closest("[data-s]")?.dataset.s);
    const it = s?.items.find(x => x.id === el.closest("[data-i]")?.dataset.i);
    return {m, s, it};
  }
  const mover = (arr, i, d) => { const j = i + d; if(j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; };

  /* ---------------- Repintado ---------------- */
  function repintarBloque(m){
    const viejo = document.querySelector(`[data-m="${m.id}"]`);
    if(viejo){ const tmp = document.createElement("div"); tmp.innerHTML = bloqueMaestro(m); viejo.replaceWith(tmp.firstElementChild); }
    repintarTotales();
  }
  function repintarTab(){ const c = document.getElementById("contTab"); if(c) c.innerHTML = contenidoTab(); repintarTotales(); }
  function repintarTotales(m){
    const k = document.getElementById("kpisCub"); if(k) k.innerHTML = kpis(calcCub());
    if(m){
      const b = document.querySelector(`[data-m="${m.id}"]`); if(!b) return;
      const t = calcMaestro(m);
      b.querySelector('[data-tot="pill"]').textContent = "Avance Actual: " + n2(t.actual);
      const pie = b.querySelector('[data-tot="pie"]'); if(pie) pie.innerHTML = pieMaestro(t);
    }
  }
  function enfocarItem(itId, campo = "desc"){
    requestAnimationFrame(() => document.querySelector(`[data-i="${itId}"] [data-campo="${campo}"]`)?.focus());
  }

  /* ---------------- Ventana de maestro ---------------- */
  function ventanaMaestro(m){
    const nuevo = !m, esp = [...new Set(X.D().cubicaciones.flatMap(c => (c.nomina || []).map(x => x.especialidad)).filter(Boolean))].sort();
    X.ventana({titulo: nuevo ? "Agregar maestro" : "Editar maestro", aceptar: nuevo ? "Agregar" : "Guardar",
      cuerpo:`<label class="et" for="mNom">NOMBRE COMPLETO</label><input id="mNom" maxlength="80" value="${esc(m?.nombre || "")}" placeholder="Ej.: Juan Pérez (Etapa 02)">
        <div class="dos"><div><label class="et" for="mCed">CÉDULA</label><input id="mCed" maxlength="20" value="${esc(m?.cedula || "")}" placeholder="000-0000000-0"></div>
        <div><label class="et" for="mPago">FORMA DE PAGO</label><select id="mPago">${PAGOS.map(p => `<option${p === (m?.pago || "EFECTIVO") ? " selected" : ""}>${p}</option>`).join("")}</select></div></div>
        <label class="et" for="mEsp">ESPECIALIDAD</label><input id="mEsp" list="dl-esp" maxlength="40" value="${esc(m?.especialidad || "")}" placeholder="Ej.: CARPINTERÍA">
        <datalist id="dl-esp">${["ALBAÑILERÍA","CARPINTERÍA","ELECTRICIDAD","PLOMERÍA","PINTURA","PISOS Y REVESTIMIENTO","HERRERÍA","JARDINERÍA","REPLANTEO","TERMINACIÓN",...esp].filter((v, i, a) => a.indexOf(v) === i).map(e => `<option value="${esc(e)}">`).join("")}</datalist>`,
      alAceptar: async f => {
        const v = id => f.querySelector(id).value.trim();
        const nombre = v("#mNom").toUpperCase();
        if(!nombre) return "Escribe el nombre del maestro.";
        if(cub.nomina.some(x => x.nombre === nombre && x !== m)) return "Ya hay un maestro con ese nombre en esta cubicación. Si es otra etapa, agrégale “(Etapa 02)”.";
        const datos = {nombre, cedula:v("#mCed"), pago:v("#mPago"), especialidad:v("#mEsp").toUpperCase()};
        if(nuevo){
          const mm = {id:X.uid(), ...datos, zona:"", descHerram:null, descConcepto:"", secciones:[{id:X.uid(), nombre:datos.especialidad || "GENERAL", items:[nuevoItem()]}]};
          cub.nomina.push(mm); est.abiertos.add(mm.id); est.qMaestro = ""; est.qPartida = "";
          await guardarYa(); repintarTab();
          document.querySelector(`[data-m="${mm.id}"]`)?.scrollIntoView({behavior:"smooth", block:"start"});
          enfocarItem(mm.secciones[0].items[0].id);
        }else{
          Object.assign(m, datos); await guardarYa(); repintarBloque(m);
        }
      }});
  }

  /* ---------------- Eventos ---------------- */
  function alEscribir(e){
    const el = e.target;
    if(el.dataset.n === "qMaestro" || el.dataset.n === "qPartida"){
      est[el.dataset.n] = el.value; const pos = el.selectionStart;
      document.getElementById("listaMaestros").innerHTML = listaMaestros();
      el.focus(); el.setSelectionRange(pos, pos); return;
    }
    if(el.dataset.n === "pres"){
      const v = el.value.trim(), pr = presupuestos();
      if(v === "") delete pr[el.dataset.mid]; else pr[el.dataset.mid] = Math.abs(num(v));
      refrescarPres(); guardarLuego(); return;
    }
    if(el.dataset.n === "qLocal"){
      const m = buscarM(el.closest("[data-m]").dataset.m); est.qLocal[m.id] = el.value;
      const pos = el.selectionStart; repintarBloque(m);
      const nuevo = document.querySelector(`[data-m="${m.id}"] [data-n="qLocal"]`); nuevo.focus(); nuevo.setSelectionRange(pos, pos); return;
    }
    const campo = el.dataset.campo; if(!campo || !editable()) return;
    const {m, s, it} = ubicar(el); if(!m || it?.auto || (s?.auto && campo === "sec-nombre")) return;
    if(it){
      if(campo === "desc" || campo === "cuenta") it[campo] = el.value;
      else if(campo === "ud") it.ud = el.value;
      else if(campo === "punit"){ const v = el.value.trim(); it.punit = v === "" || v === "-" ? null : (it.negativo ? -Math.abs(num(v)) : num(v)); }
      else if(campo === "avanzado"){ const v = el.value.trim(); it.avanzado = v === "" || v === "-" ? null : num(v); }
      else { const [tipo, i] = campo.split("-"); const v = el.value.trim(); it[tipo][+i] = v === "" ? null : num(v); }
      const fila = el.closest("tr"), c = calcItem(it);
      fila.querySelector('[data-c="cant"]').textContent = n2(c.cant);
      fila.querySelector('[data-c="ptotal"]').textContent = n2(c.ptotal);
      fila.querySelector('[data-c="actual"]').textContent = n2(c.actual);
      fila.classList.toggle("con-avance", c.actual !== 0);
      if(campo.startsWith("n-")){ const i = campo.split("-")[1]; const p = fila.querySelector(`[data-campo="pct-${i}"]`); p.placeholder = num(it.n[i]) ? "100" : ""; }
    }else if(campo === "sec-nombre"){ s.nombre = el.value; }
    else if(campo === "descHerram"){ const v = el.value.trim(); m.descHerram = v === "" ? null : Math.abs(num(v)); }
    else if(campo === "descConcepto"){ m.descConcepto = el.value; }
    else return;
    repintarTotales(m); guardarLuego();
  }

  async function alCambiar(e){
    const el = e.target;
    if(el.dataset.n === "ver-sin-pres"){ est.verSinPres = el.checked; repintarTab(); return; }
    if(el.dataset.n === "pres"){ const v = presupuestos()[el.dataset.mid]; el.value = v ? n2(v) : ""; await guardarYa(); return; }
    if(el.dataset.n === "ir-seccion" && el.value){
      document.getElementById("sec-" + el.value)?.scrollIntoView({behavior:"smooth", block:"center"}); el.value = ""; return;
    }
    const campo = el.dataset.campo; if(!campo || !editable()) return;
    const {m} = ubicar(el); if(!m) return;
    if(campo === "zona"){
      if(el.value === "__nueva"){
        const z = (prompt("Nombre de la zona nueva:") || "").trim().toUpperCase();
        if(z){ if(!cfg().zonas.includes(z)) cfg().zonas.push(z); m.zona = z; }
        await guardarYa(); repintarBloque(m); return;
      }
      m.zona = el.value; await guardarYa(); return;
    }
    if(campo === "pago"){ m.pago = el.value; await guardarYa(); return; }
    // al salir de un campo numérico, dejarlo con formato limpio
    if(["punit","avanzado","descHerram"].includes(campo) && el.value.trim() !== "") el.value = vacioA(campo === "descHerram" ? m.descHerram : ubicar(el).it?.[campo]);
  }

  async function alClic(e){
    const b = e.target.closest("[data-n]"); if(!b || b.disabled) return;
    const n = b.dataset.n;
    if(n === "doc-volver"){ e.preventDefault(); cerrarDoc(); return; }
    if(n === "doc-imprimir"){ imprimirDoc(); return; }
    if(n === "ver-casa2"){ document.querySelector('.pestanas [data-tab="casa2"]')?.click(); return; }
    if(n === "tab"){ est.tab = b.dataset.tab; document.querySelectorAll(".pestanas button").forEach(x => { const s = x.dataset.tab === est.tab; x.classList.toggle("sel", s); x.setAttribute("aria-selected", s); }); repintarTab(); return; }
    if(n === "linea"){ const id = b.dataset.mid; est.lineas.has(id) ? est.lineas.delete(id) : est.lineas.add(id); repintarTab(); return; }
    if(n === "agregar-maestro"){ if(editable()) ventanaMaestro(); return; }
    if(n === "retenido"){ if(!editable()) return; cub.retenido = !cub.retenido; await guardarYa(); repintarTab(); return; }
    const {m, s, it} = ubicar(b);
    if(!m) return;
    if(n === "abrir"){ est.abiertos.has(m.id) ? est.abiertos.delete(m.id) : est.abiertos.add(m.id); repintarBloque(m); return; }
    if(n === "doc-firma" || n === "doc-completo"){ abrirDoc(m, n === "doc-completo"); return; }
    if(!editable()) return;
    if(it?.auto && n.startsWith("it-")) return;
    if(s?.auto && (n === "item" || n === "item-neg" || n === "sec-borrar") && b.closest(".fila-sec")) return;
    switch(n){
      case "editar-maestro":
        est.editando = est.editando === m.id ? null : m.id; repintarBloque(m);
        if(est.editando) document.querySelector(`[data-m="${m.id}"] [data-ed="nombre"]`)?.focus();
        return;
      case "ed-guardar": await guardarEdicion(m); return;
      case "ed-cancelar": est.editando = null; repintarBloque(m); return;
      case "borrar-maestro":
        X.ventana({titulo:`Quitar a ${esc(m.nombre)}`, aceptar:"Quitar maestro", peligro:true,
          cuerpo:`<p class="nota">Se quitarán sus ${m.secciones.reduce((a, x) => a + x.items.length, 0)} partidas de esta cubicación. Las cubicaciones anteriores no cambian.</p>`,
          alAceptar: async () => { cub.nomina = cub.nomina.filter(x => x !== m); await guardarYa(); repintarTab(); }});
        return;
      case "item": case "item-neg": {
        let sec = (s && !s.auto) ? s : [...m.secciones].reverse().find(x => !x.auto);
        if(!sec){ sec = {id:X.uid(), nombre:m.especialidad || "GENERAL", items:[]}; m.secciones.push(sec); }
        const ni = nuevoItem(n === "item-neg"); sec.items.push(ni);
        est.qLocal[m.id] = ""; await guardarYa(); repintarBloque(m); enfocarItem(ni.id); return;
      }
      case "seccion": {
        const nombre = (prompt("Nombre de la sección nueva:", "") || "").trim().toUpperCase(); if(!nombre) return;
        const ni = nuevoItem(); m.secciones.push({id:X.uid(), nombre, items:[ni]});
        await guardarYa(); repintarBloque(m); enfocarItem(ni.id); return;
      }
      case "sec-subir": case "sec-bajar": mover(m.secciones, m.secciones.indexOf(s), n === "sec-subir" ? -1 : 1); break;
      case "sec-borrar":
        if(s.items.length && !confirm(`¿Quitar la sección ${s.nombre} y sus ${s.items.length} partidas?`)) return;
        m.secciones = m.secciones.filter(x => x !== s); break;
      case "it-subir": case "it-bajar": mover(s.items, s.items.indexOf(it), n === "it-subir" ? -1 : 1); break;
      case "it-insertar": { const ni = nuevoItem(it.negativo); s.items.splice(s.items.indexOf(it) + 1, 0, ni); await guardarYa(); repintarBloque(m); enfocarItem(ni.id); return; }
      case "it-duplicar": { const ni = {...structuredClone(it), id:X.uid()}; s.items.splice(s.items.indexOf(it) + 1, 0, ni); await guardarYa(); repintarBloque(m); enfocarItem(ni.id); return; }
      case "it-borrar":
        if((it.desc || num(it.punit)) && !confirm(`¿Quitar la partida “${it.desc || "sin descripción"}”?`)) return;
        s.items = s.items.filter(x => x !== it); break;
      default: return;
    }
    await guardarYa(); repintarBloque(m);
  }

  // Enter en una celda baja a la misma columna de la fila siguiente
  function alTeclear(e){
    if(e.target.dataset?.ed){
      const m = buscarM(e.target.closest("[data-m]")?.dataset.m); if(!m) return;
      if(e.key === "Enter"){ e.preventDefault(); guardarEdicion(m); }
      if(e.key === "Escape"){ est.editando = null; repintarBloque(m); }
      return;
    }
    if(e.key !== "Enter" || !e.target.matches(".t-partidas input")) return;
    e.preventDefault();
    const campo = e.target.dataset.campo, filas = [...e.target.closest("table").querySelectorAll("tr[data-i]")];
    const i = filas.indexOf(e.target.closest("tr"));
    const sig = filas[i + (e.shiftKey ? -1 : 1)]?.querySelector(`[data-campo="${campo}"]`);
    if(sig){ sig.focus(); sig.select?.(); }
  }

  function init(contexto){
    X = contexto;
    const ayudas = {guardarLuego, guardarYa, refrescar: () => repintarTotales(), repintar: () => repintarTab()};
    Casa.init(contexto, ayudas);
    Casa2.init(contexto, ayudas);
    const v = document.getElementById("vista");
    v.addEventListener("input", e => { if(cub && (document.getElementById("contTab") || document.getElementById("docMaestro"))) alEscribir(e); });
    v.addEventListener("change", e => { if(cub && (document.getElementById("contTab") || document.getElementById("docMaestro"))) alCambiar(e); });
    v.addEventListener("click", e => { if(cub && (document.getElementById("contTab") || document.getElementById("docMaestro"))) alClic(e); });
    v.addEventListener("keydown", e => { if(cub && (document.getElementById("contTab") || document.getElementById("docMaestro"))) alTeclear(e); });
  }
  function abrir(c){ Casa.abrir(c); Casa2.abrir(c); est.doc = null; est.editando = null; if(cub?.id !== c.id){ est.abiertos.clear(); est.qMaestro = ""; est.qPartida = ""; est.qLocal = {}; est.lineas.clear(); } }

  return {init, html, abrir, calcCub, copiarDe};
})();
