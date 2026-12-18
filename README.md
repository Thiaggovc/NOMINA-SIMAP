# Sistema de Nómina · Grupo SIMAP

Página para calcular la nómina mensual (cubicaciones de mano de obra) de Grupo SIMAP.

- Funciona sin servidor: es HTML, CSS y JavaScript.
- Todos los datos se guardan **cifrados** (AES-256 + PBKDF2) en el navegador de cada computadora. No se suben a este repositorio.
- Para pasar los datos de una computadora a otra se usa el respaldo cifrado (`.simap`) del menú del usuario.

## Cómo probarla en tu computadora

Abre una terminal en esta carpeta y ejecuta:

```bash
python3 -m http.server 8000
```

Luego entra en http://localhost:8000 desde el navegador.

## Estructura

- `index.html`: inicio de sesión y estructura de la app.
- `js/boveda.js`: cifrado. `js/boveda-inicial.js`: primer usuario.
- `js/app.js`: menú, cubicaciones y perfil.
- `js/nomina.js`: detalle de la cubicación (Nómina Maestros, Resumen, Presupuesto Maestros, documentos PDF).
- `js/casa.js`: Personal Casa y Personal por la Casa 2.
- `css/paleta.css`: paleta de colores (guía visual en `paleta.html`).
