/* ==========================================================================
   Bienvenida especial para el cargo "Director General" · "Plano de obra".
   Dura unos 4 s; un clic, un toque o cualquier tecla la adelantan.
   ========================================================================== */
const Bienvenida = (() => {
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const aplica = u => /director\s+general/i.test(u?.cargo || "");
  // Silueta de SIMAP (la misma del inicio de sesión), recortada a la zona de los edificios
  const CIUDAD = `<svg class="bv-ciudad" viewBox="0 110 1000 270" aria-hidden="true">
      <path pathLength="1" d="M0 330 H70 V300 H95 V250 H125 V300 H170 V170 H240 V260 H300 V200 H380 V280 H430 V230 H500 V190 H520 V240 H590 V150 H640 V280 H700 V320 H760 V330 H820 V120 H900 V300 H960 V340 H1000"/>
      <path pathLength="1" class="b" d="M0 370 H40 V350 H120 V310 H150 V350 H260 V320 H330 V355 H460 V300 H490 V345 H620 V325 H680 V360 H860 V335 H930 V365 H1000"/>
      <circle class="bv-punto" cx="860" cy="120" r="7"/>
    </svg>`;

  function mostrar(u){
    if(!aplica(u) || document.querySelector(".bv")) return;
    const palabras = String(u.nombre || "").trim().split(/\s+/).filter(Boolean);
    const nombre = palabras.map((p, i) => `<span class="bv-palabra"><span style="animation-delay:${(1.2 + i * 0.12).toFixed(2)}s">${esc(p)}</span></span>`).join(" ");
    const el = document.createElement("div");
    el.className = "bv"; el.setAttribute("role", "status"); el.setAttribute("aria-live", "polite");
    el.innerHTML = `<div class="bv-mitad arriba"></div><div class="bv-mitad abajo"></div>
      <div class="bv-luz"></div><div class="bv-plano"></div>
      <div class="bv-escena">
        ${CIUDAD}
        <p class="bv-hola">Bienvenido</p>
        <h1 class="bv-nombre" aria-label="${esc(u.nombre)}">${nombre}</h1>
        <div class="bv-cargo"><i></i><b>${esc(u.cargo)}</b><i></i></div>
      </div>
      <p class="bv-saltar">Toca para continuar</p>`;
    document.body.appendChild(el);

    let fin = false;
    const quitar = () => { if(fin) return; fin = true; el.remove(); document.removeEventListener("keydown", saltar, true); };
    const saltar = e => { if(e) e.preventDefault?.(); if(el.classList.contains("saliendo")) return; el.classList.add("saliendo", "abriendo"); setTimeout(quitar, 900); };
    el.addEventListener("click", () => saltar());
    document.addEventListener("keydown", saltar, true);
    setTimeout(() => el.classList.add("abriendo"), 3150);       // cuadrícula y luz se apagan cuando abre el telón
    el.querySelector(".bv-mitad.abajo").addEventListener("animationend", e => { if(e.animationName === "bv-abre-abajo") quitar(); });
    setTimeout(quitar, matchMedia("(prefers-reduced-motion: reduce)").matches ? 2700 : 4800);   // respaldo
  }
  return {mostrar, aplica};
})();
