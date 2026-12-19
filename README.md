# Swole · prototipo del muñeco 3D

Página aparte para probar el muñeco 3D nuevo de Swole, sin tocar la app. **En vivo:** https://laburodigital.github.io/swole-3d/

- Maniquí **X Bot** de Mixamo (el mismo que trae three.js en sus ejemplos), achicado de 2,9 MB a 368 KB: sin animaciones, comprimido con meshopt (`tools/achicar-modelo.mjs`).
- **three.js 0.187** empaquetado adentro con el código (`app.js`, ~180 KB comprimido). No usa CDN.
- **Poses:** las mismas de la app (`js/macaco3d-ej.js` del repo `swole`), sacadas como posiciones de articulaciones con `tools/sacar-poses.js` → `src/poses.json`. En `src/main.js` cada hueso apunta a su articulación siguiente y gira según la bisagra del codo o la rodilla; los brazos llegan con IK de dos huesos; en la sentadilla la barra va donde la pone la app respecto del cuello y los dedos la agarran.
- **Manos y pies:** en la barra la barra cruza la palma bajo los nudillos, los dedos la envuelven y el pulgar la cierra por abajo; en las flexiones las manos van planas, dedos adelante, y los dedos de los pies se doblan planos en el piso; en la sentadilla los pies quedan planos (el talón no se levanta). Para revisarlos de cerca: `?dbg` y `__dbg.foto('squat', 0.5, 'LeftHandMiddle1', yaw, pitch, distancia)` en la consola.
- **Músculos sin texturas:** cada vértice sabe de qué hueso depende y hacia dónde mira en la pose de fábrica; con eso se arman las zonas (cuádriceps = muslo de frente, isquios = muslo de atrás, glúteos, espalda baja, abdominales, pecho, hombros, tríceps). Principal en el violeta de la app, secundario más suave, brillo que sube cuando el músculo trabaja.
- **Giro:** solo de costado (±70°), con el dedo o las flechas, y vuelve solo. Sin zoom.

## Armar `app.js`
```
npm i three@0.187.0 esbuild
npx esbuild src/main.js --bundle --minify --format=esm --target=es2020,safari15 --outfile=app.js --legal-comments=none
```

## Licencias
- three.js: MIT (`LICENCIA-threejs.txt`).
- X Bot: personaje de Mixamo (Adobe). Las condiciones de Mixamo permiten usarlo gratis dentro de proyectos (también comerciales); no permiten repartir el archivo suelto como recurso. Para la app final conviene bajarlo con una cuenta de Adobe propia (o usar otro modelo) y no dejarlo en un repo público como archivo aparte.
