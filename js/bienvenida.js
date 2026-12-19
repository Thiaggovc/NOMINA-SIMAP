/* ==========================================================================
   Bienvenida especial para el cargo "Director General" (vidrio líquido).
   Dura unos 3.6 s; un clic o cualquier tecla la adelanta.
   ========================================================================== */
const Bienvenida = (() => {
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const aplica = u => /director\s+general/i.test(u?.cargo || "");

  function mostrar(u){
    if(!aplica(u) || document.querySelector(".bv")) return;
    const pila = Array.from(String(u.nombre || "").trim());
    let d = 0.82;
    const letras = pila.map(ch => ch === " " ? " " : `<span style="animation-delay:${(d += 0.028).toFixed(3)}s">${esc(ch)}</span>`).join("");
    const el = document.createElement("div");
    el.className = "bv"; el.setAttribute("role", "status"); el.setAttribute("aria-live", "polite");
    el.innerHTML = `<div class="bv-fondo"></div>
      <div class="bv-orbe o1"></div><div class="bv-orbe o2"></div><div class="bv-orbe o3"></div>
      <div class="bv-escena"><div class="bv-vidrio">
        <img class="bv-logo" src="assets/simap-logo-white.png" alt="Grupo SIMAP">
        <p class="bv-hola">Bienvenido</p>
        <h1 class="bv-nombre" aria-label="${esc(u.nombre)}">${letras}</h1>
        <div class="bv-cargo"><i></i>${esc(u.cargo)}</div>
        <div class="bv-linea"></div>
      </div></div>
      <p class="bv-saltar">Toca para continuar</p>`;
    document.body.appendChild(el);
    document.body.classList.add("bv-activa");

    let fin = false;
    const terminar = () => { if(fin) return; fin = true; document.body.classList.add("bv-sale");
      setTimeout(() => { el.remove(); document.body.classList.remove("bv-activa", "bv-sale"); document.removeEventListener("keydown", saltar, true); }, 650); };
    const saltar = e => { if(e) e.preventDefault?.(); el.classList.add("saliendo"); terminar(); };
    el.addEventListener("click", () => saltar());
    document.addEventListener("keydown", saltar, true);
    // termina sola cuando acaba la salida de la escena
    el.querySelector(".bv-escena").addEventListener("animationend", e => { if(e.animationName === "bv-sale") terminar(); });
    setTimeout(terminar, matchMedia("(prefers-reduced-motion: reduce)").matches ? 2800 : 4200);   // respaldo
  }
  return {mostrar, aplica};
})();
