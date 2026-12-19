# Swole · prototipo del muñeco 3D

Página aparte para probar el muñeco 3D nuevo de Swole, sin tocar la app. **En vivo:** https://laburodigital.github.io/swole-3d/

- Maniquí **X Bot** de Mixamo (el mismo que trae three.js en sus ejemplos), achicado de 2,9 MB a 368 KB: sin animaciones, comprimido con meshopt (`tools/achicar-modelo.mjs`).
- **three.js 0.187** empaquetado adentro con el código (`app.js`, ~180 KB comprimido). No usa CDN.
- **Piloto (3 ejercicios, 2 variantes cada uno):** sentadilla trasera y frontal, press de banca plano e inclinado, dominadas pronas y supinas. Qué músculos se pintan, el agarre, la técnica y las fuentes están en `src/ejercicios.js` (revisado con estudios de EMG y biomecánica: Schoenfeld 2010, Gullett 2009, Trebs 2010, Rodríguez-Ridao 2020, Youdas 2010).
- **Poses:** las mismas de la app (`js/macaco3d-ej.js` del repo `swole`), sacadas como posiciones de articulaciones con `node tools/sacar-poses.js <carpeta del repo swole> src/poses.json` (también saca bancos y barra fija). En `src/main.js` cada hueso apunta a su articulación siguiente; los brazos llegan con IK de dos huesos.
- **Manos y pies:** la barra cruza la palma bajo los nudillos y los dedos la envuelven; la palma mira según el agarre (adelante en la trasera y las pronas, hacia la cara en las supinas, hacia los pies en la banca). En la frontal, agarre de arranque: barra sobre los deltoides, dedos debajo, palmas arriba y codos adelante. Parado, los pies quedan planos; colgado, el cuerpo cuelga de las manos y la barra fija no se mueve.
- **Músculos sin texturas:** cada vértice sabe de qué hueso depende y hacia dónde mira en la pose de fábrica; con eso se arman 19 zonas (cuádriceps, aductores, gemelos, erectores, trapecio superior, trapecio medio/inferior y romboides, dorsal, las dos porciones del pecho, los tres deltoides, etc.). Tres niveles: trabaja más (violeta), también ayuda (violeta suave) y sostiene (más suave). La cintura y el cuello (articulaciones grafito) también se pintan.
- **Cámara libre:** un dedo gira para cualquier lado, dos dedos acercan; no vuelve sola. «Recentrar» vuelve a la vista del ejercicio. En compu: arrastrar, rueda, flechas, + y −.
- **Para revisar:** `?dbg` y en la consola `__dbg.foto(id, u, hueso, yaw, pitch, dist)`, `__dbg.zona('dorsales')` + `__dbg.reposo(180)`, `__dbg.mano(id, u)`.

## Armar `app.js`
```
npm i three@0.187.0 esbuild
npx esbuild src/main.js --bundle --minify --format=esm --target=es2020,safari15 --outfile=app.js --legal-comments=none
```

## Licencias
- three.js: MIT (`LICENCIA-threejs.txt`).
- X Bot: personaje de Mixamo (Adobe). Las condiciones de Mixamo permiten usarlo gratis dentro de proyectos (también comerciales); no permiten repartir el archivo suelto como recurso. Para la app final conviene bajarlo con una cuenta de Adobe propia (o usar otro modelo) y no dejarlo en un repo público como archivo aparte.
