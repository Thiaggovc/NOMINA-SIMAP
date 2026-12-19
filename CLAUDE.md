# Sistema de nómina · Grupo SIMAP

## Paleta de colores (obligatoria)
- Todos los colores salen de `css/paleta.css`. No escribir colores sueltos (hex/rgb) en CSS ni JS: usar `var(--...)`.
- Referencia visual: `paleta.html`.
- Identidad: azul SIMAP `--simap-azul` (#0070C2), blanco y negro SIMAP. Marca, acción principal, selección, enlaces y foco van en azul.
- Fondos oscuros (login, menú lateral): degradado `--fondo-noche` y la familia `--noche-*`. Nunca grises planos.
- Menú lateral: los detalles (íconos, marcador de la opción activa, líneas, atajo Ctrl+K, silueta) van en plata `--plata-*`, con destello `--plata-destello` y parpadeo suave en la sección activa. Respetar `prefers-reduced-motion`.
- Complementario: naranja `--comp-*` (opuesto del azul, tono 26°). SOLO en detalles pequeños que no llevan azul, fuera del menú lateral (puntos de estado, insignia Borrador, avisos, inicio de sección). Nunca en botones ni áreas grandes.
- Estados: `--exito-*` para avance/montos a pagar, `--peligro-*` para descuentos, errores y borrar.
- Neutros: `--n-*` (grises fríos).

## Estructura
- `index.html`: login + estructura de la app. `js/boveda.js`: cifrado (AES-256 + PBKDF2). `js/app.js`: menú, cubicaciones, perfil. `js/nomina.js`: detalle de cubicación / nómina de maestros. `js/casa.js`: Personal Casa (con SFS/AFP) y Personal por la Casa 2 (sin SFS/AFP, cada ayudante asignado a un maestro), con la misma pieza `crearCasa`.
- Solo Personal Casa 2 se carga a un maestro (Maestro de Confianza, por defecto JOSE ANTONIO HERRERA DELGADO) como partida automática "Mov. Tierras #N" (`sincronizarCasa` en `js/nomina.js`); esa partida lleva ISR como cualquier otra. Personal Casa (con SFS/AFP) se paga aparte y se suma al total de la cubicación.
- Pestaña "Presupuesto Maestros" (última pestaña; el presupuesto es solo una guía: no bloquea ni cambia pagos, y lo que se pasa se marca en naranja suave, no en rojo) (`tabPresupuesto` en `js/nomina.js`): el presupuesto se guarda por proyecto en `proyecto.presupuestos[idMaestro]`; la línea de tiempo recorre las cubicaciones del proyecto hasta la actual (pagado = total a pagar del maestro; partida de mayor gasto = mayor avance actual).
- Cuenta M.O.: lista fija `CUENTAS_MO` en `js/casa.js` (VARILLA, TRABAJOS ESTRUCTURA FORMALETA, TRANSPORTISTA, HERRERÍA, MOVIMIENTO DE MATERIALES, ALBAÑILERÍA, AYUDANTES), como lista desplegable en las partidas y en la distribución de Personal Casa. Un valor viejo fuera de la lista se conserva marcado "(anterior)".
- Usuarios iniciales en `js/boveda-inicial.js` (misma llave maestra para todos). `Boveda.cargar` agrega a la bóveda guardada los usuarios nuevos de la inicial, salvo los quitados en esa computadora (`boveda.quitados`).
- Bienvenida "Plano de obra" (`js/bienvenida.js`, `css/bienvenida.css`) solo para el cargo "Director General": cuadrícula de plano, silueta SIMAP que se dibuja, nombre que sube tras una máscara y telón que se abre. Animar sobre todo transform/opacity; colores en `--plano-*`. (El usuario descartó el estilo vidrio líquido.)
- Todos los datos se guardan cifrados vía `Boveda.guardarDatos`.
