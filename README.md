# Barrios de València

[Jugar en GitHub Pages](https://codebane32.github.io/barrios-valencia/)

Juego en español para localizar los 87 barrios administrativos de València en un mapa mudo. Las rondas usan los mismos datos que dibuja el mapa. Al terminar puedes consultar tus fallos y volver a jugar solo con esos barrios.

Antes de empezar, elige una o varias zonas. Noroeste tiene 22 barrios, Noreste 21, Suroeste 21 y Sureste 23. El mapa encuadra los barrios elegidos y los demás quedan atenuados. «Nueva partida» conserva la selección y «Cambiar zonas» vuelve al selector.

Los barrios elegidos por error quedan en ámbar durante la ronda. Al acertar un barrio, queda en verde aunque antes se haya elegido por error. Las marcas se limpian al empezar otra ronda.

El encuadre general abarca desde los Poblados del Norte hasta Castellar-l’Oliveral. Desplaza el mapa hacia el sur para llegar a Pinedo, el Saler, el Palmar y el Perellonet.

El botón de pantalla completa, junto al número de barrios, muestra el mapa con un zoom más cercano y conserva la pregunta y los controles de la partida. Usa el desplazamiento o el botón de alejar para ver los extremos del municipio. El contorno del antiguo cauce del Túria sirve de referencia visual.

El zoom mínimo muestra el municipio a un 80 % de la escala del encuadre completo.

## Ejecutar en local

Con Node.js 24 y pnpm 11, ejecuta desde la carpeta del proyecto:

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Abre la dirección que imprime Vite. Para compilar y previsualizar el resultado:

```sh
pnpm build
pnpm preview
```

Puedes alojar el contenido de `dist/` en cualquier servidor estático, también en una subcarpeta. Durante el juego, el navegador solo carga archivos de la aplicación. No necesita cuentas, claves API ni un servidor de aplicación.

## Control de versiones

La rama `codigo` registra los cambios del código fuente, los datos y la documentación. La rama `main` contiene las compilaciones publicadas por GitHub Pages. [Historial del código](https://github.com/CodeBane32/barrios-valencia/commits/codigo/) · [Historial de las publicaciones](https://github.com/CodeBane32/barrios-valencia/commits/main/)

## Datos

`public/data/barrios.geojson` contiene 87 barrios con identificadores únicos y los nombres de la tabla 1.3 del Padrón municipal de 2026. Las dos piezas del barrio 175, Mauella, comparten una pregunta. Los límites proceden del Geoportal municipal y se distribuyen bajo CC BY 4.0. El procedimiento de actualización está en [DATA.md](DATA.md). [Datos abiertos del Ayuntamiento](https://opendata.vlci.valencia.es/dataset/barris-barrios)

## Comprobaciones

- Compilación de TypeScript y Vite y prueba del resultado estático servido desde una subcarpeta.
- Chrome en escritorio. Encuadre general, desplazamiento y selección en el Perellonet, acierto, fallo, doble clic con un solo intento, clic exterior, arrastre, zoom y restablecimiento. Abandono sin responder y durante la corrección, recuentos, repaso, última corrección y cronómetro, incluido un salto de tiempo simulado.
- Ronda completa con los 87 barrios sin repeticiones. Selección de las dos piezas de Mauella con la misma identidad.
- Chrome con emulación táctil a 390 × 844. Nombre visible, toque exterior, pinza sin consumir intento y selección de la Seu tras ampliar el mapa.

La prueba móvil se realizó con emulación. Quedan sin verificar los dispositivos físicos y otros navegadores.
