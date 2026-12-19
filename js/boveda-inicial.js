/* Bóveda inicial: no contiene las contraseñas ni los datos, solo la llave maestra cifrada para cada usuario. */
const BOVEDA_INICIAL = {
  "version": 1,
  "usuarios": [
    {
      "email": "gbastidas@gruposimap.com.do",
      "nombre": "Gerson Bastidas Fabra",
      "cargo": "Encargado Administrativo",
      "sal": "pNPoAZDr5yjqFKg3u0juCQ==",
      "iter": 600000,
      "iv": "9chq5Rl1uv1PCNdh",
      "llave": "ZGQYL+Ud1wnAQcNf/kqnTDBQWhhNMB7H/DjxYZibykI+/Cnh2oOPMXQ6ol6siJI6"
    },
    {
      "email": "fcabrera@gruposimap.com.do",
      "nombre": "Fremio Cabrera",
      "cargo": "Director General",
      "sal": "CH022lSij+BR2xomTt42KA==",
      "iter": 600000,
      "iv": "ggeKgeSV4rjp3ta0",
      "llave": "Xs3k0Qbr3+fbS8i2fsOO88PcRpGA5XG2v1pzzMOAoerkOtzUYhBsKIOZ3mozHVQu"
    }
  ],
  "recuperacion": null,
  "datos": null
};
