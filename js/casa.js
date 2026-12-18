/* Cuentas de mano de obra (lista fija). Se usan en las partidas de los maestros y en la distribución de Personal Casa. */
const CUENTAS_MO = ["VARILLA","TRABAJOS ESTRUCTURA FORMALETA","TRANSPORTISTA","HERRERÍA","MOVIMIENTO DE MATERIALES","ALBAÑILERÍA","AYUDANTES"];
/* Opciones de un <select> de cuenta; si un dato viejo no está en la lista, se conserva marcado como "anterior". */
function opcionesCuenta(actual){
  const e = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const v = String(actual || "");
  return `<option value="">Seleccionar cuenta…</option>`
    + (v && !CUENTAS_MO.includes(v) ? `<option value="${e(v)}" selected>${e(v)} (anterior)</option>` : "")
    + CUENTAS_MO.map(c => `<option value="${e(c)}"${c === v ? " selected" : ""}>${e(c)}</option>`).join("");
}

/* ==========================================================================
   Pestaña "Personal Casa" · Personal por la Casa con SFS/AFP
   --------------------------------------------------------------------------
   El llenado se controla desde HORAS EXTRAS (por día):
     número (1, 2, 3…) = día completo + esas horas extras
     "-"               = día completo sin extras
     "*"               = medio día
     vacío             = no trabajó
     número negativo   = día completo y RESTA horas (−1 = una hora menos)
   Por persona:
     Ganado   = Días × Tarifa + Horas extra × (Tarifa ÷ horas de jornada)
     SFS      = Ganado × SFS%       AFP = Ganado × AFP%
     A pagar  = Ganado − SFS − AFP − Desc. herramientas − Préstamos + Ingresos
   La misma pieza sirve para "Personal por la Casa 2" (ayudantes extranjeros):
     sin SFS ni AFP, con pasaporte, y cada ayudante asignado a un maestro.
   ========================================================================== */
function crearCasa(M){
  return (() => {
  const PAGOS = ["EFECTIVO","CHEQUE","TRANSFERENCIA"];
  const INGRESOS = [["dieta","Dieta"],["viaticos","Viáticos"],["prestaciones","Prestaciones"],["navidad","Sueldo Navidad"],["vacaciones","Vacaciones"],["incentivos","Incentivos"]];
  const DIAS = ["L","M","M","J","V","S","D"];
  const MAX_SEMANAS = 12;

  let X, H;            // X: contexto de App · H: ayudas de Nomina (guardar, refrescar totales)
  let cub = null;
  let q = "";

  const r2 = v => Math.round((v + Number.EPSILON) * 100) / 100;
  const num = v => { const x = parseFloat(String(v ?? "").replace(/,/g, "")); return Number.isFinite(x) ? x : 0; };
  const n2 = v => r2(v).toLocaleString("en-US", {minimumFractionDigits:2, maximumFractionDigits:2});
  const nd = v => Number.isInteger(v) ? String(v) : String(r2(v));
  const neg = v => v ? "-" + n2(v) : "0";
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const editable = () => cub?.estado === "borrador";
  const dis = () => editable() ? "" : " disabled";
  const cfg = () => { const c = X.D().config ||= {}; c.sfs ??= 3.04; c.afp ??= 2.87; c.jornada ??= 8; return c; };
  const K = M.clave, LISTA = "lista-" + K, RESUMEN = "resumen-" + K;
  const casa = (c = cub) => { c[K] ||= {personas:[], distribucion:[]}; c[K].distribucion ||= []; return c[K]; };
  const maestros = (c = cub) => c.nomina || [];
  const maestroDe = (id, c = cub) => maestros(c).find(m => m.id === id);

  /* ---------------- Semanas del período ---------------- */
  const aFecha = iso => { const [y, m, d] = iso.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)); };
  const aISO = f => f.toISOString().slice(0, 10);
  function semanas(c = cub){
    if(!c.desde || !c.hasta) return [];
    const ini = aFecha(c.desde), fin = aFecha(c.hasta);
    const lunes = new Date(ini); lunes.setUTCDate(ini.getUTCDate() - ((ini.getUTCDay() + 6) % 7));
    const out = [];
    for(let s = new Date(lunes); s <= fin && out.length < MAX_SEMANAS; s.setUTCDate(s.getUTCDate() + 7)){
      out.push(Array.from({length:7}, (_, i) => { const d = new Date(s); d.setUTCDate(s.getUTCDate() + i); return aISO(d); }));
    }
    return out;
  }
  const corta = iso => iso.slice(8, 10) + "/" + iso.slice(5, 7);

  /* ---------------- Cálculos ---------------- */
  function leerDia(raw){
    const v = String(raw ?? "").trim();
    if(v === "") return {d:0, he:0};
    if(v === "-") return {d:1, he:0};
    if(v === "*") return {d:0.5, he:0};
    if(/^-?\d+(\.\d+)?$/.test(v)) return {d:1, he:Number(v)};
    return {d:0, he:0, mal:true};
  }
  function calcPersona(p, c = cub){
    let dias = 0, he = 0;
    semanas(c).flat().forEach(iso => { const x = leerDia(p.dias?.[iso]); dias += x.d; he += x.he; });
    const tarifa = num(p.tarifa), c_ = cfg();
    const ganado = r2(dias * tarifa + he * tarifa / c_.jornada);
    const sfs = M.conSS ? r2(ganado * c_.sfs / 100) : 0, afp = M.conSS ? r2(ganado * c_.afp / 100) : 0;
    const desc = r2(num(p.descHerram));
    const ingresos = r2(INGRESOS.reduce((a, [k]) => a + num(p.ingresos?.[k]), 0));
    const prestamos = r2((p.prestamos || []).reduce((a, x) => a + num(x.monto), 0));
    return {dias:r2(dias), he:r2(he), ganado, sfs, afp, desc, ingresos, prestamos, pagar:r2(ganado - sfs - afp - desc - prestamos + ingresos)};
  }
  function calcCasa(c = cub){
    const prev = cub; cub = c;
    const t = {personas:casa(c).personas.length, dias:0, he:0, ganado:0, sfs:0, afp:0, desc:0, ingresos:0, prestamos:0, pagar:0};
    casa(c).personas.forEach(p => { const x = calcPersona(p, c); for(const k in x) t[k] += x[k]; });
    for(const k in t) if(k !== "personas") t[k] = r2(t[k]);
    t.descuentos = r2(t.sfs + t.afp + t.desc + t.prestamos);
    cub = prev;
    return t;
  }

  /* Distribución del costo en cuentas de M.O.: obligatoria para procesar */
  function estadoDistribucion(c = cub){
    const cs = casa(c), t = calcCasa(c);
    if(!M.conSS){
      const prev = cub; cub = c;
      const sin = cs.personas.filter(p => calcPersona(p, c).pagar !== 0 && !maestroDe(p.maestro, c));
      cub = prev;
      if(sin.length) return {ok:false, msg:`${sin.length === 1 ? "Un ayudante" : sin.length + " ayudantes"} de Personal Casa 2 no ${sin.length === 1 ? "tiene" : "tienen"} maestro asignado (${sin.map(p => p.nombre).slice(0, 3).join(", ")}${sin.length > 3 ? "…" : ""}).`, donde:"Personal por la Casa 2"};
      return {ok:true};
    }
    if(!cs.personas.length || t.pagar === 0) return {ok:true, suma:0};
    const filas = cs.distribucion;
    const suma = r2(filas.reduce((a, f) => a + num(f.pct), 0));
    if(!filas.length) return {ok:false, suma, donde:"Personal Casa", msg:"Falta la distribución de Personal Casa en cuentas de M.O."};
    if(filas.some(f => !String(f.cuenta || "").trim())) return {ok:false, suma, donde:"Personal Casa", msg:"Hay una fila de la distribución sin cuenta de M.O."};
    if(Math.abs(suma - 100) > 0.001) return {ok:false, suma, donde:"Personal Casa", msg:`La distribución de Personal Casa suma ${nd(suma)}%; debe sumar 100%.`};
    return {ok:true, suma};
  }

  /* Para la cubicación siguiente: se copian las personas y la distribución, sin días ni montos */
  function copiarDe(anterior){
    if(!anterior?.[K]) return {personas:[], distribucion:[]};
    const c = structuredClone(anterior[K]);
    c.personas.forEach(p => { p.dias = {}; p.ingresos = {}; p.prestamos = []; p.descHerram = null; p.descConcepto = ""; });
    return c;
  }

  /* ---------------- HTML ---------------- */
  function tab(c){
    cub = c; casa(c); asegurarConfianza(c);
    const ico = X.ico, borr = editable();
    return `${M.conSS ? "" : barraConfianza()}<div class="barra-nom">
        <h2 class="tit-casa">${M.titulo} <span>— ${M.conSS ? "Con SFS/AFP" : "Sin SFS/AFP"}</span></h2>
        <div class="der">
          <label class="buscar-tabla">${ico("lupa", 15)}<input data-k="q" type="search" placeholder="Buscar personal..." value="${esc(q)}" aria-label="Buscar personal"></label>
          ${borr ? `<button class="btn-pri" data-k="agregar">${ico("mas", 16)} ${M.agregar}</button>` : ""}
        </div>
      </div>
      ${M.conSS ? "" : `<div class="aviso-casa aviso-sin-ss">Los ayudantes <b>NO tienen descuento SFS ni AFP</b>. Cada ayudante está asignado a un maestro y su costo se refleja en la nómina de ese maestro.</div>`}
      <div class="aviso-casa">El llenado se controla desde <b>HORAS EXTRAS</b>: un número (1, 2, 3…) = día completo + esas horas extras. <b>-</b> = día completo sin extras. <b>*</b> = medio día. Vacío = no trabajó. <b>Número negativo = RESTA horas</b> (−1 = una hora menos). Los días se reflejan solos.</div>
      <div id="${LISTA}">${lista()}</div>
      <div id="${RESUMEN}">${resumen()}</div>`;
  }

  /* Maestro de confianza: carga la nómina de Personal Casa 2 y es el maestro por defecto de cada ayudante */
  function barraConfianza(){
    const cs = casa(), ms = maestros(), m = maestroDe(cs.confianza);
    return `<div class="barra-confianza tarjeta">
      <label for="selConfianza">Maestro de Confianza <span>(carga nómina Personal Casa 2 como partida “Mov. Tierras #${cub.numero}”):</span></label>
      <select id="selConfianza" data-k2="confianza"${dis()}>
        <option value="">${ms.length ? "Seleccionar maestro…" : "Primero agrega maestros en Nómina Maestros"}</option>
        ${ms.map(x => `<option value="${x.id}"${x.id === cs.confianza ? " selected" : ""}>${esc(etiquetaMaestro(x))}</option>`).join("")}
      </select>
      ${m ? `<span class="conf-ok">${X.ico("check", 14)} Asignado: ${esc(etiquetaMaestro(m))}</span>` : `<span class="conf-falta">Sin asignar</span>`}
    </div>`;
  }
  const etiquetaMaestro = m => m.nombre + (m.especialidad ? " — " + m.especialidad : "");

  function lista(){
    const ps = casa().personas, f = q.trim().toLowerCase();
    const vis = ps.filter(p => !f || `${p.nombre} ${p.cedula} ${p.cargo}`.toLowerCase().includes(f));
    if(vis.length) return vis.map(p => bloque(p, ps.indexOf(p) + 1)).join("");
    if(ps.length) return `<div class="tarjeta vacia chica"><p>Nadie coincide con la búsqueda.</p></div>`;
    return `<div class="tarjeta vacia">${X.ico("users", 30)}<p><b>Todavía no hay ${M.conSS ? "personal de la casa" : "ayudantes de Personal Casa 2"} en esta cubicación.</b></p>
      ${editable() ? `<p>Agrega a la primera persona para llenar sus días y horas extras.</p><button class="btn-pri" data-k="agregar">${X.ico("mas", 16)} ${M.agregar}</button>` : ""}</div>`;
  }

  function bloque(p, n){
    const ico = X.ico, t = calcPersona(p), sem = semanas();
    const enRango = iso => iso >= cub.desde && iso <= cub.hasta;
    return `<section class="persona tarjeta" data-p="${p.id}">
      <div class="p-cab">
        <span class="p-num">${n}</span>
        ${editable() ? `<button class="p-nombre" data-k="editar" title="Editar datos">${esc(p.nombre)}</button>` : `<span class="p-nombre">${esc(p.nombre)}</span>`}
        ${p.cedula ? `<span class="p-ced">${M.doc}: ${esc(p.cedula)}</span>` : ""}
        ${p.cargo ? `<span class="p-cargo">${esc(p.cargo)}</span>` : ""}
        <span class="p-tarifa">RD$ <input data-pc="tarifa" inputmode="decimal" value="${p.tarifa ?? ""}"${dis()} aria-label="Tarifa por día de ${esc(p.nombre)}"> /día</span>
        <select class="sel-mini" data-pc="pago"${dis()} aria-label="Forma de pago">${PAGOS.map(x => `<option${x === p.pago ? " selected" : ""}>${x}</option>`).join("")}</select>
        ${M.conSS ? "" : insigniaMaestro(p)}
        ${editable() ? `<button class="btn-ico peligro der" data-k="borrar" title="Quitar persona" aria-label="Quitar a ${esc(p.nombre)}">${ico("papelera", 14)}</button>` : ""}
      </div>
      <div class="p-cuerpo">
        <div class="leyenda"><span class="dia d1">1</span> Día completo <span class="dia d05">0.5</span> Medio día <span class="dia d0"></span> No trabajó</div>
        <div class="tabla-scroll"><table class="t-dias">
          <thead><tr><th rowspan="2" class="c-sem">Semana</th>${DIAS.map(d => `<th>${d}</th>`).join("")}<th class="sep" rowspan="2"></th>${DIAS.map(d => `<th>${d}</th>`).join("")}</tr>
            <tr><th colspan="7" class="sub">DÍAS (auto)</th><th colspan="7" class="sub azul">HORAS EXTRAS (editable)</th></tr></thead>
          <tbody>${sem.map(s => `<tr><td class="c-sem">${corta(s[0])}</td>
            ${s.map(iso => celdaDia(p, iso, enRango(iso))).join("")}<td class="sep"></td>
            ${s.map(iso => `<td><input class="he${enRango(iso) ? "" : " fuera"}${heClase(p.dias?.[iso])}" data-dia="${iso}" value="${esc(p.dias?.[iso] ?? "")}" maxlength="5"${dis()} aria-label="Horas extras ${iso.split("-").reverse().join("/")}" title="${iso.split("-").reverse().join("/")}"></td>`).join("")}</tr>`).join("")}</tbody>
        </table></div>
        <div class="caja-desc">
          <p class="cd-titulo">DESCUENTO HERRAMIENTAS / MATERIALES — ${esc(p.nombre)}</p>
          <div class="cd-campos">
            <div><label for="ch-${p.id}">MONTO A DESCONTAR</label><input id="ch-${p.id}" data-pc="descHerram" inputmode="decimal" value="${p.descHerram ?? ""}" placeholder="0.00"${dis()}></div>
            <div class="cd-concepto"><label for="cc-${p.id}">CONCEPTO</label><input id="cc-${p.id}" data-pc="descConcepto" value="${esc(p.descConcepto || "")}" placeholder="Ej.: Pulidora prestada, cemento…"${dis()}></div>
          </div>
        </div>
        <div class="caja-ing">
          <div class="ci-cab"><span>INGRESOS Y DEDUCCIONES</span><b class="c-verde" data-t="ing">${t.ingresos ? "+" + n2(t.ingresos) : ""}</b></div>
          <div class="ci-campos">${INGRESOS.map(([k, txt]) => `<label class="ci-campo"><span>${txt}:</span><input data-ing="${k}" inputmode="decimal" value="${p.ingresos?.[k] ?? ""}" placeholder="0"${dis()}></label>`).join("")}</div>
          <div class="ci-prest">
            <p class="ci-tit">PRÉSTAMOS</p>
            ${(p.prestamos || []).map(x => `<div class="fila-prest" data-pr="${x.id}">
              <input data-prc="concepto" value="${esc(x.concepto)}" placeholder="Concepto del préstamo"${dis()} aria-label="Concepto del préstamo">
              <input data-prc="monto" inputmode="decimal" value="${x.monto ?? ""}" placeholder="Monto a descontar"${dis()} aria-label="Monto a descontar">
              ${editable() ? `<button class="btn-mini rojo" data-k="quitar-prest" title="Quitar préstamo" aria-label="Quitar préstamo">${ico("x", 12)}</button>` : ""}</div>`).join("")}
            ${editable() ? `<button class="btn-sec chico punteado" data-k="nuevo-prest">${ico("mas", 12)} Nuevo préstamo</button>` : (!(p.prestamos || []).length ? `<p class="nota">Sin préstamos.</p>` : "")}
          </div>
        </div>
      </div>
      <div class="m-pie" data-t="pie">${pie(t)}</div>
    </section>`;
  }

  function insigniaMaestro(p){
    const m = maestroDe(p.maestro);
    if(m) return `<span class="p-maestro" title="Su costo se refleja en la nómina de este maestro">Maestro: ${esc(m.nombre)}</span>`;
    return `<span class="p-maestro falta">Sin maestro asignado</span>`;
  }

  const heClase = raw => { const x = leerDia(raw); return x.mal ? " mal" : String(raw ?? "").trim() === "" ? "" : x.he < 0 ? " resta" : " lleno"; };
  function celdaDia(p, iso, enRango){
    const x = leerDia(p.dias?.[iso]);
    const cl = x.d === 1 ? "d1" : x.d === 0.5 ? "d05" : "d0";
    return `<td><span class="dia ${cl}${enRango ? "" : " fuera"}" data-dd="${iso}">${x.d ? nd(x.d) : ""}</span></td>`;
  }

  const pie = t => `
    <div><span>DÍAS</span><b>${nd(t.dias)}</b></div>
    <div><span>HORAS EXTRA</span><b>${nd(t.he)}</b></div>
    <div><span>GANADO</span><b>${n2(t.ganado)}</b></div>
    ${M.conSS ? `<div class="c-rojo"><span>SFS ${cfg().sfs}%</span><b>${neg(t.sfs)}</b></div>
    <div class="c-rojo"><span>AFP ${cfg().afp}%</span><b>${neg(t.afp)}</b></div>` : `<div class="na"><span>SFS</span><b>N/A</b></div><div class="na"><span>AFP</span><b>N/A</b></div>`}
    <div class="c-rojo"><span>DESC. HERRAM.</span><b>${neg(t.desc)}</b></div>
    ${t.prestamos ? `<div class="c-rojo"><span>PRÉSTAMOS</span><b>${neg(t.prestamos)}</b></div>` : ""}
    <div class="c-verde"><span>INGRESOS</span><b>${t.ingresos ? "+" + n2(t.ingresos) : "0"}</b></div>
    <div class="c-azul"><span>A PAGAR</span><b class="grande">${n2(t.pagar)}</b></div>`;

  function resumen(){
    const cs = casa();
    if(!cs.personas.length) return "";
    const t = calcCasa(), est = estadoDistribucion(), borr = editable();
    return `<section class="resumen-casa tarjeta">
      <div class="rc-cab"><h3>Resumen Total — ${M.titulo}</h3><b>RD$ ${n2(t.pagar)}</b></div>
      <div class="m-pie rc-pie">
        <div><span>PERSONAS</span><b>${t.personas}</b></div>
        <div><span>TOTAL DÍAS</span><b>${nd(t.dias)}</b></div>
        <div><span>TOTAL HE</span><b>${nd(t.he)}</b></div>
        <div><span>TOTAL GANADO</span><b>${n2(t.ganado)}</b></div>
        ${M.conSS ? `<div class="c-rojo"><span>SFS</span><b>${neg(t.sfs)}</b></div>
        <div class="c-rojo"><span>AFP</span><b>${neg(t.afp)}</b></div>` : `<div class="na"><span>SFS</span><b>N/A</b></div><div class="na"><span>AFP</span><b>N/A</b></div>`}
        <div class="c-rojo"><span>HERRAM.</span><b>${neg(t.desc)}</b></div>
        ${t.prestamos ? `<div class="c-rojo"><span>PRÉSTAMOS</span><b>${neg(t.prestamos)}</b></div>` : ""}
        <div class="c-verde"><span>INGRESOS</span><b>${t.ingresos ? "+" + n2(t.ingresos) : "0"}</b></div>
        <div class="c-azul"><span>A PAGAR</span><b class="grande">${n2(t.pagar)}</b></div>
      </div>
      ${M.conSS ? distribucion(cs, t, est, borr) : porMaestro()}
    </section>`;
  }

  /* Casa 2: maestro de confianza por defecto JOSE ANTONIO HERRERA DELGADO, si existe en la cubicación */
  const MAESTRO_CASA = "JOSE ANTONIO HERRERA DELGADO";
  function asegurarConfianza(c = cub){
    if(M.conSS) return null;   // Personal Casa se paga aparte; solo Casa 2 se carga a un maestro
    const cs = casa(c);
    if(cs.confianza && maestroDe(cs.confianza, c)) return cs.confianza;
    const m = maestros(c).find(x => x.nombre.includes(MAESTRO_CASA));
    cs.confianza = m ? m.id : null;
    if(m && !M.conSS) cs.personas.forEach(p => { if(!maestroDe(p.maestro, c)) p.maestro = m.id; });
    return cs.confianza;
  }

  /* Costo por maestro: Personal Casa va completo al maestro que lo carga; en Casa 2, cada ayudante a su maestro */
  function costoPorMaestro(c = cub){
    const prev = cub; cub = c;
    const mapa = new Map(), conf = casa(c).confianza;
    casa(c).personas.forEach(p => { const id = M.conSS ? conf : p.maestro; const k = maestroDe(id, c) ? id : ""; const x = calcPersona(p, c);
      const a = mapa.get(k) || {personas:0, pagar:0}; a.personas++; a.pagar = r2(a.pagar + x.pagar); mapa.set(k, a); });
    cub = prev;
    return mapa;
  }
  function porMaestro(){
    const mapa = costoPorMaestro(), est = estadoDistribucion();
    const filas = [...mapa.entries()].sort((a, b) => (a[0] === "") - (b[0] === ""));
    return `<div class="dist">
        <div class="dist-cab"><h4>Costo por maestro</h4><span>Cada ayudante se carga a la nómina de su maestro</span></div>
        ${est.ok ? `<div class="dist-ok">${X.ico("check", 14)} Todos los ayudantes tienen maestro asignado.</div>`
                 : `<div class="dist-alerta">⚠ <b>Maestro obligatorio:</b> ${esc(est.msg)} Sin él no se puede procesar la cubicación.</div>`}
        <table class="t-dist">
          <thead><tr><th>Maestro</th><th class="num">Ayudantes</th><th class="num">Monto</th></tr></thead>
          <tbody>${filas.map(([id, a]) => `<tr><td>${id ? esc(etiquetaMaestro(maestroDe(id))) : `<span class="c-rojo">Sin maestro asignado</span>`}</td><td class="num">${a.personas}</td><td class="num">${n2(a.pagar)}</td></tr>`).join("")}</tbody>
        </table>
      </div>`;
  }

  function distribucion(cs, t, est, borr){
    return `<div class="dist">
        <div class="dist-cab"><h4>Distribución por actividad / maestro</h4><span>El total debe sumar 100%</span></div>
        ${est.ok ? `<div class="dist-ok">${X.ico("check", 14)} Distribución completa: el costo de Personal Casa queda repartido en las cuentas de M.O.</div>`
                 : `<div class="dist-alerta">⚠ <b>Centro de costos obligatorio:</b> ${esc(est.msg)} Sin ella no se puede procesar la cubicación.</div>`}
        <table class="t-dist">
          <thead><tr><th>Cuenta costo directo M.O. (501)</th><th class="num">%</th><th class="num">Monto</th>${borr ? "<th></th>" : ""}</tr></thead>
          <tbody>${cs.distribucion.map(f => `<tr data-df="${f.id}">
              <td><select data-dc="cuenta"${dis()} aria-label="Cuenta de M.O.">${opcionesCuenta(f.cuenta)}</select></td>
              <td class="num"><input class="pct-dist" data-dc="pct" inputmode="decimal" value="${f.pct ?? ""}"${dis()} aria-label="Porcentaje"></td>
              <td class="num" data-dm="monto">${n2(t.pagar * num(f.pct) / 100)}</td>
              ${borr ? `<td><button class="btn-mini rojo" data-k="quitar-dist" title="Quitar cuenta" aria-label="Quitar cuenta">${X.ico("x", 12)}</button></td>` : ""}</tr>`).join("")
            || `<tr><td colspan="4" class="sin">Sin cuentas todavía.</td></tr>`}</tbody>
          <tfoot><tr><td class="num">TOTAL</td><td class="num ${Math.abs(est.suma - 100) < 0.001 ? "c-verde" : "c-rojo"}" data-dm="suma">${nd(est.suma)}%</td><td class="num c-azul" data-dm="total">${n2(t.pagar * est.suma / 100)}</td>${borr ? "<td></td>" : ""}</tr></tfoot>
        </table>
        ${borr ? `<button class="btn-sec chico" data-k="agregar-dist">${X.ico("mas", 12)} Agregar cuenta</button>` : ""}
        <p class="nota-dist">El total de Personal por la Casa (RD$ ${n2(t.pagar)}) se reparte por % entre las cuentas de M.O.</p>
      </div>`;
  }


  /* ---------------- Repintado parcial ---------------- */
  const buscarP = id => casa().personas.find(p => p.id === id);
  function refrescarPersona(p){
    const b = document.querySelector(`[data-p="${p.id}"]`); if(!b) return;
    const t = calcPersona(p);
    b.querySelector('[data-t="pie"]').innerHTML = pie(t);
    b.querySelector('[data-t="ing"]').textContent = t.ingresos ? "+" + n2(t.ingresos) : "";
  }
  function refrescarResumen(){
    const r = document.getElementById(RESUMEN); if(!r) return;
    // conservar el foco si se está escribiendo en la distribución
    const a = document.activeElement, fila = a?.closest?.("[data-df]")?.dataset.df, campo = a?.dataset?.dc, pos = a?.selectionStart;
    r.innerHTML = resumen();
    if(fila){ const n = r.querySelector(`[data-df="${fila}"] [data-dc="${campo}"]`); if(n){ n.focus(); try{ n.setSelectionRange(pos, pos); }catch{} } }
    H.refrescar();
  }
  function repintarLista(){ const l = document.getElementById(LISTA); if(l) l.innerHTML = lista(); refrescarResumen(); }
  function repintarPersona(p){
    const b = document.querySelector(`[data-p="${p.id}"]`); if(!b) return;
    const tmp = document.createElement("div"); tmp.innerHTML = bloque(p, casa().personas.indexOf(p) + 1);
    b.replaceWith(tmp.firstElementChild); refrescarResumen();
  }

  /* ---------------- Ventana de persona ---------------- */
  function ventanaPersona(p){
    const nuevo = !p, ms = maestros(), mSel = p ? p.maestro : casa().confianza;
    X.ventana({titulo: nuevo ? (M.conSS ? "Agregar persona" : "Agregar ayudante · Personal Casa 2") : "Editar persona", aceptar: nuevo ? "Agregar" : "Guardar",
      cuerpo:`<label class="et" for="cNom">NOMBRE COMPLETO</label><input id="cNom" maxlength="80" value="${esc(p?.nombre || "")}">
        <div class="dos"><div><label class="et" for="cCed">${M.conSS ? "CÉDULA" : "PASAPORTE"}</label><input id="cCed" maxlength="20" value="${esc(p?.cedula || "")}" placeholder="${M.conSS ? "000-0000000-0" : "Ej.: H359285150"}"></div>
        <div><label class="et" for="cCargo">CARGO / FUNCIÓN</label><input id="cCargo" maxlength="50" value="${esc(p?.cargo || "")}" placeholder="Ej.: Encargado de almacén"></div>
        <div><label class="et" for="cTar">TARIFA POR DÍA (RD$)</label><input id="cTar" inputmode="decimal" value="${p?.tarifa ?? ""}" placeholder="1300"></div>
        <div><label class="et" for="cPago">FORMA DE PAGO</label><select id="cPago">${PAGOS.map(x => `<option${x === (p?.pago || "EFECTIVO") ? " selected" : ""}>${x}</option>`).join("")}</select></div></div>
        ${M.conSS ? "" : `<label class="et" for="cMaestro" style="margin-top:12px">MAESTRO ASIGNADO</label>
        <select id="cMaestro"><option value="">${ms.length ? "Seleccionar maestro…" : "Primero agrega maestros en Nómina Maestros"}</option>${ms.map(x => `<option value="${x.id}"${x.id === mSel ? " selected" : ""}>${esc(etiquetaMaestro(x))}</option>`).join("")}</select>
        <p class="nota" style="margin-top:6px">Su costo se refleja en la nómina de este maestro. Sin descuento de SFS ni AFP.</p>`}
        <p class="nota" style="margin-top:12px">Hora extra = tarifa ÷ ${cfg().jornada} horas de jornada.</p>`,
      alAceptar: async f => {
        const v = id => f.querySelector(id).value.trim();
        const nombre = v("#cNom").toUpperCase(), tarifa = num(v("#cTar"));
        if(!nombre) return "Escribe el nombre.";
        if(!(tarifa > 0)) return "Escribe la tarifa por día.";
        const datos = {nombre, cedula:v("#cCed").toUpperCase(), cargo:v("#cCargo").toUpperCase(), tarifa, pago:v("#cPago")};
        if(!M.conSS) datos.maestro = v("#cMaestro") || null;
        if(nuevo){
          const np = {id:X.uid(), ...datos, dias:{}, ingresos:{}, prestamos:[], descHerram:null, descConcepto:""};
          casa().personas.push(np); q = "";
          await H.guardarYa(); repintarLista();
          const b = document.querySelector(`[data-p="${np.id}"]`); b?.scrollIntoView({behavior:"smooth", block:"start"});
          setTimeout(() => { const f = document.activeElement; if(!f || f === document.body) b?.querySelector("input.he")?.focus(); }, 300);
        }else{ Object.assign(p, datos); await H.guardarYa(); repintarPersona(p); }
      }});
  }

  /* ---------------- Eventos ---------------- */
  function alEscribir(e){
    const el = e.target;
    if(el.dataset.k === "q"){ q = el.value; document.getElementById(LISTA).innerHTML = lista(); return; }
    if(!editable()) return;
    if(el.dataset.k2 === "confianza"){
      if(e.type !== "change") return;
      const cs = casa(), antes = cs.confianza;
      cs.confianza = el.value || null;
      // los ayudantes que seguían al maestro de confianza anterior (o no tenían) pasan al nuevo
      if(cs.confianza && !M.conSS) cs.personas.forEach(p => { if(!maestroDe(p.maestro) || p.maestro === antes) p.maestro = cs.confianza; });
      H.guardarYa(); H.repintar(); return;
    }
    const df = el.closest("[data-df]");
    if(df){
      const f = casa().distribucion.find(x => x.id === df.dataset.df);
      if(el.dataset.dc === "cuenta") f.cuenta = el.value;
      else { const v = el.value.trim(); f.pct = v === "" ? null : num(v); }
      refrescarResumen(); H.guardarLuego(); return;
    }
    const p = buscarP(el.closest("[data-p]")?.dataset.p); if(!p) return;
    if(el.dataset.dia){
      const iso = el.dataset.dia, v = el.value.trim();
      if(v === "") delete p.dias[iso]; else p.dias[iso] = v;
      el.className = "he" + (iso >= cub.desde && iso <= cub.hasta ? "" : " fuera") + heClase(v);
      const celda = document.querySelector(`[data-p="${p.id}"] [data-dd="${iso}"]`), x = leerDia(v);
      celda.className = "dia " + (x.d === 1 ? "d1" : x.d === 0.5 ? "d05" : "d0") + (iso >= cub.desde && iso <= cub.hasta ? "" : " fuera");
      celda.textContent = x.d ? nd(x.d) : "";
    }else if(el.dataset.pc){
      const k = el.dataset.pc, v = el.value.trim();
      if(k === "tarifa") p.tarifa = v === "" ? null : num(v);
      else if(k === "descHerram") p.descHerram = v === "" ? null : Math.abs(num(v));
      else if(k === "descConcepto") p.descConcepto = el.value;
      else if(k === "pago") p.pago = el.value;
    }else if(el.dataset.ing){
      const v = el.value.trim(); p.ingresos ||= {}; p.ingresos[el.dataset.ing] = v === "" ? null : num(v);
    }else if(el.dataset.prc){
      const pr = p.prestamos.find(x => x.id === el.closest("[data-pr]").dataset.pr);
      if(el.dataset.prc === "concepto") pr.concepto = el.value; else { const v = el.value.trim(); pr.monto = v === "" ? null : Math.abs(num(v)); }
    }else return;
    refrescarPersona(p); refrescarResumen(); H.guardarLuego();
  }

  async function alClic(e){
    const b = e.target.closest("[data-k]"); if(!b || b.disabled || b.dataset.k === "q") return;
    const k = b.dataset.k;
    if(k === "agregar"){ if(editable()) ventanaPersona(); return; }
    if(!editable()) return;
    if(k === "agregar-dist"){
      const d = casa().distribucion, resto = r2(100 - d.reduce((a, f) => a + num(f.pct), 0));
      d.push({id:X.uid(), cuenta:"", pct: resto > 0 ? resto : null});
      await H.guardarYa(); refrescarResumen();
      document.querySelector(`[data-df="${d[d.length - 1].id}"] [data-dc="cuenta"]`)?.focus(); return;
    }
    if(k === "quitar-dist"){ const id = b.closest("[data-df]").dataset.df; casa().distribucion = casa().distribucion.filter(f => f.id !== id); await H.guardarYa(); refrescarResumen(); return; }
    const p = buscarP(b.closest("[data-p]")?.dataset.p); if(!p) return;
    switch(k){
      case "editar": ventanaPersona(p); return;
      case "borrar":
        X.ventana({titulo:`Quitar a ${esc(p.nombre)}`, aceptar:"Quitar persona", peligro:true,
          cuerpo:`<p class="nota">Se quitarán sus días, horas extras e ingresos de esta cubicación. Las cubicaciones anteriores no cambian.</p>`,
          alAceptar: async () => { casa().personas = casa().personas.filter(x => x !== p); await H.guardarYa(); repintarLista(); }});
        return;
      case "nuevo-prest": { const np = {id:X.uid(), concepto:"", monto:null}; (p.prestamos ||= []).push(np); await H.guardarYa(); repintarPersona(p);
        document.querySelector(`[data-pr="${np.id}"] [data-prc="concepto"]`)?.focus(); return; }
      case "quitar-prest": { const id = b.closest("[data-pr]").dataset.pr; p.prestamos = p.prestamos.filter(x => x.id !== id); await H.guardarYa(); repintarPersona(p); return; }
    }
  }

  // Flechas para moverse por la cuadrícula de horas extras, como en Excel
  function alTeclear(e){
    const el = e.target; if(!el.matches?.("input.he")) return;
    const mov = {ArrowUp:[-1, 0], ArrowDown:[1, 0], Enter:[1, 0], ArrowLeft:[0, -1], ArrowRight:[0, 1]}[e.key]; if(!mov) return;
    if((e.key === "ArrowLeft" && el.selectionStart > 0) || (e.key === "ArrowRight" && el.selectionEnd < el.value.length)) return;
    e.preventDefault();
    const filas = [...el.closest("tbody").rows], fi = filas.indexOf(el.closest("tr"));
    const cols = [...el.closest("tr").querySelectorAll("input.he")], ci = cols.indexOf(el);
    let f = fi + mov[0], c = ci + mov[1];
    if(c > 6){ c = 0; f++; } if(c < 0){ c = 6; f--; }
    const sig = filas[f]?.querySelectorAll("input.he")[c];
    if(sig){ sig.focus(); sig.select(); }
  }

  function init(contexto, ayudas){
    X = contexto; H = ayudas;
    const v = document.getElementById("vista");
    const activo = () => cub && document.getElementById(LISTA);
    v.addEventListener("input", e => { if(activo()) alEscribir(e); });
    v.addEventListener("change", e => { if(activo() && (e.target.dataset.pc === "pago" || e.target.dataset.k2)) alEscribir(e); });
    v.addEventListener("click", e => { if(activo()) alClic(e); });
    v.addEventListener("keydown", e => { if(activo()) alTeclear(e); });
  }
  const abrir = c => { if(cub?.id !== c.id) q = ""; cub = c; };

  return {init, tab, abrir, calcCasa, copiarDe, estadoDistribucion, costoPorMaestro, asegurarConfianza};
  })();
}

const Casa  = crearCasa({clave:"casa",  conSS:true,  titulo:"Personal por la Casa",   agregar:"Agregar Persona",          doc:"CED"});
const Casa2 = crearCasa({clave:"casa2", conSS:false, titulo:"Personal por la Casa 2", agregar:"Agregar Personal Casa 2", doc:"Pasaporte"});
