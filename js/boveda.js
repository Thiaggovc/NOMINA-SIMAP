/* ==========================================================================
   Bóveda cifrada de Grupo SIMAP — sin servidor
   --------------------------------------------------------------------------
   - Una LLAVE MAESTRA aleatoria (AES-256) cifra todos los datos de la nómina.
   - Cada usuario guarda esa llave maestra cifrada con una llave sacada de su
     contraseña (PBKDF2-SHA256, 600.000 iteraciones + sal aleatoria).
   - La clave de recuperación hace lo mismo, para cuando se olvide la contraseña.
   - Sin una contraseña válida o la clave de recuperación, los datos son
     ilegibles: saltarse la pantalla de inicio no da acceso a nada.
   ========================================================================== */
const Boveda = (() => {
  const ITER = 600000;
  const CLAVE_LOCAL = "simap_boveda_v1";
  const sutil = crypto.subtle;
  const te = new TextEncoder(), td = new TextDecoder();

  const aB64 = b => btoa(String.fromCharCode(...new Uint8Array(b)));
  const deB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const azar = n => crypto.getRandomValues(new Uint8Array(n));

  /* Llave a partir de un secreto (contraseña o clave de recuperación) */
  async function derivar(secreto, sal, iter){
    const base = await sutil.importKey("raw", te.encode(secreto), "PBKDF2", false, ["deriveKey"]);
    return sutil.deriveKey({name:"PBKDF2", hash:"SHA-256", salt:sal, iterations:iter},
      base, {name:"AES-GCM", length:256}, false, ["encrypt","decrypt"]);
  }

  /* Guarda la llave maestra (bytes) protegida por un secreto */
  async function envolver(maestraBytes, secreto, contexto){
    const sal = azar(16), iv = azar(12);
    const k = await derivar(secreto, sal, ITER);
    const ct = await sutil.encrypt({name:"AES-GCM", iv, additionalData:te.encode(contexto)}, k, maestraBytes);
    return {sal:aB64(sal), iter:ITER, iv:aB64(iv), llave:aB64(ct)};
  }

  /* Recupera la llave maestra; lanza error si el secreto es incorrecto */
  async function desenvolver(reg, secreto, contexto){
    const k = await derivar(secreto, deB64(reg.sal), reg.iter);
    return new Uint8Array(await sutil.decrypt(
      {name:"AES-GCM", iv:deB64(reg.iv), additionalData:te.encode(contexto)}, k, deB64(reg.llave)));
  }

  const llaveDatos = bytes => sutil.importKey("raw", bytes, "AES-GCM", false, ["encrypt","decrypt"]);

  /* ---------- Clave de recuperación: 32 caracteres en grupos de 4 ---------- */
  const ALFA = "ABCDEFGHJKMNPQRSTVWXYZ0123456789"; // sin I, L, O, U para evitar confusiones
  function nuevaClaveRecuperacion(){
    const b = azar(32);
    const txt = [...b].map(x => ALFA[x % 32]).join("");
    return txt.match(/.{4}/g).join("-");
  }
  const normalizarClave = s => (s||"").toUpperCase().replace(/[^A-Z0-9]/g,"").match(/.{1,4}/g)?.join("-") || "";

  /* ---------- Estado en memoria (la llave maestra NUNCA se guarda en disco) ---------- */
  let boveda = null;       // estructura cifrada (lo que se guarda)
  let maestra = null;      // bytes de la llave maestra, solo en memoria
  let usuario = null;      // usuario que abrió la sesión

  function cargar(inicial){
    const guardada = localStorage.getItem(CLAVE_LOCAL);
    boveda = guardada ? JSON.parse(guardada) : JSON.parse(JSON.stringify(inicial));
    // Usuarios nuevos de la bóveda inicial (misma llave maestra) se agregan a la bóveda guardada,
    // salvo los que se quitaron a propósito en esta computadora.
    if(guardada){
      const quitados = boveda.quitados || [];
      const nuevos = (inicial.usuarios || []).filter(u => !quitados.includes(u.email) && !boveda.usuarios.some(x => x.email === u.email));
      if(nuevos.length){ boveda.usuarios.push(...JSON.parse(JSON.stringify(nuevos))); persistir(); }
    }
  }
  const persistir = () => localStorage.setItem(CLAVE_LOCAL, JSON.stringify(boveda));

  async function abrir(email, contrasena){
    email = email.trim().toLowerCase();
    const u = boveda.usuarios.find(x => x.email === email);
    if(!u) { await derivar("x", azar(16), ITER); throw new Error("credenciales"); } // mismo tiempo de espera
    try { maestra = await desenvolver(u, contrasena, "usuario:"+email); }
    catch { throw new Error("credenciales"); }
    usuario = u;
    return {email:u.email, nombre:u.nombre, cargo:u.cargo};
  }

  async function abrirConRecuperacion(email, clave, nuevaContrasena){
    email = email.trim().toLowerCase();
    const u = boveda.usuarios.find(x => x.email === email);
    if(!u || !boveda.recuperacion) throw new Error("credenciales");
    let m;
    try { m = await desenvolver(boveda.recuperacion, normalizarClave(clave), "recuperacion"); }
    catch { throw new Error("credenciales"); }
    Object.assign(u, await envolver(m, nuevaContrasena, "usuario:"+email));
    persistir();
    maestra = m; usuario = u;
    return {email:u.email, nombre:u.nombre, cargo:u.cargo};
  }

  function cerrar(){ if(maestra) maestra.fill(0); maestra = null; usuario = null; }
  const abierta = () => !!maestra;
  const tieneRecuperacion = () => !!boveda.recuperacion;

  async function crearRecuperacion(){
    if(!maestra) throw new Error("cerrada");
    const clave = nuevaClaveRecuperacion();
    return { clave, confirmar: async () => {
      boveda.recuperacion = await envolver(maestra, clave, "recuperacion"); persistir();
    }};
  }

  async function cambiarContrasena(actual, nueva){
    if(!maestra) throw new Error("cerrada");
    try { await desenvolver(usuario, actual, "usuario:"+usuario.email); }
    catch { throw new Error("actual"); }
    Object.assign(usuario, await envolver(maestra, nueva, "usuario:"+usuario.email));
    persistir();
  }

  async function agregarUsuario(email, nombre, cargo, contrasena){
    if(!maestra) throw new Error("cerrada");
    email = email.trim().toLowerCase();
    if(boveda.usuarios.some(u => u.email === email)) throw new Error("existe");
    boveda.usuarios.push({email, nombre, cargo, ...(await envolver(maestra, contrasena, "usuario:"+email))});
    persistir();
  }

  function quitarUsuario(email){
    if(!maestra) throw new Error("cerrada");
    if(email === usuario.email) throw new Error("propio");
    boveda.usuarios = boveda.usuarios.filter(u => u.email !== email);
    boveda.quitados = [...new Set([...(boveda.quitados || []), email])];
    persistir();
  }
  /* ---------- Datos del usuario con sesión abierta ---------- */
  const usuarioActual = () => usuario ? {email:usuario.email, nombre:usuario.nombre, cargo:usuario.cargo} : null;

  function actualizarUsuario({nombre, cargo}){
    if(!maestra) throw new Error("cerrada");
    if(nombre) usuario.nombre = nombre;
    if(cargo !== undefined) usuario.cargo = cargo;
    persistir();
  }

  /* Cambiar el email exige la contraseña: la llave maestra se vuelve a cifrar con el email nuevo */
  async function cambiarEmail(nuevo, contrasena){
    if(!maestra) throw new Error("cerrada");
    nuevo = nuevo.trim().toLowerCase();
    if(nuevo === usuario.email) return;
    if(boveda.usuarios.some(u => u.email === nuevo)) throw new Error("existe");
    try { await desenvolver(usuario, contrasena, "usuario:"+usuario.email); }
    catch { throw new Error("contrasena"); }
    Object.assign(usuario, await envolver(maestra, contrasena, "usuario:"+nuevo), {email:nuevo});
    persistir();
  }

  const usuarios = () => boveda.usuarios.map(({email,nombre,cargo}) => ({email,nombre,cargo}));

  /* ---------- Datos de la nómina (cifrados con la llave maestra) ---------- */
  async function leerDatos(){
    if(!maestra) throw new Error("cerrada");
    if(!boveda.datos) return null;
    const k = await llaveDatos(maestra);
    const pt = await sutil.decrypt({name:"AES-GCM", iv:deB64(boveda.datos.iv), additionalData:te.encode("datos")},
      k, deB64(boveda.datos.ct));
    return JSON.parse(td.decode(pt));
  }

  async function guardarDatos(obj){
    if(!maestra) throw new Error("cerrada");
    const k = await llaveDatos(maestra), iv = azar(12);
    const ct = await sutil.encrypt({name:"AES-GCM", iv, additionalData:te.encode("datos")},
      k, te.encode(JSON.stringify(obj)));
    boveda.datos = {iv:aB64(iv), ct:aB64(ct), fecha:new Date().toISOString()};
    persistir();
  }

  /* ---------- Respaldo: el archivo va cifrado tal cual ---------- */
  const exportar = () => JSON.stringify({tipo:"respaldo-simap", version:1, boveda}, null, 1);
  function importar(texto){
    const r = JSON.parse(texto);
    if(r.tipo !== "respaldo-simap" || !r.boveda?.usuarios?.length) throw new Error("formato");
    boveda = r.boveda; persistir(); cerrar();
  }

  /* Herramienta para crear la bóveda inicial (se usó una sola vez) */
  async function crearBovedaInicial(email, nombre, cargo, contrasena){
    const m = azar(32);
    email = email.toLowerCase();
    return {version:1, usuarios:[{email, nombre, cargo, ...(await envolver(m, contrasena, "usuario:"+email))}],
            recuperacion:null, datos:null};
  }

  return {cargar, abrir, abrirConRecuperacion, cerrar, abierta, tieneRecuperacion, crearRecuperacion,
          cambiarContrasena, usuarioActual, actualizarUsuario, cambiarEmail, agregarUsuario, quitarUsuario, usuarios, leerDatos, guardarDatos,
          exportar, importar, normalizarClave, crearBovedaInicial};
})();
if (typeof module !== "undefined") module.exports = Boveda;
