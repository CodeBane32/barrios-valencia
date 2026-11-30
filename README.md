# Barrios de la ciudad

[Jugar en GitHub Pages](https://codebane32.github.io/barrios-valencia/)

Juego en español para localizar barrios en un mapa mudo. Antes de empezar, elige una ciudad y una o varias zonas. València tiene 87 barrios y Madrid, 131. El mapa encuadra los barrios elegidos y los demás quedan atenuados. «Nueva partida» conserva la selección y «Cambiar ciudad o zonas» vuelve al selector.

Al terminar puedes consultar tus fallos y volver a jugar solo con esos barrios. Los ríos, lagos y demás superficies de la capa cartográfica de cada ciudad usan el mismo verde del Túria.

Los barrios elegidos por error se muestran en rojo durante la corrección y pasan a ámbar al avanzar. Al acertar un barrio, queda en verde aunque antes se haya elegido por error. Las marcas se limpian al empezar otra ronda.

En València, el encuadre general con todas las zonas abarca desde los Poblados del Norte hasta Castellar-l’Oliveral. Desplaza el mapa hacia el sur para llegar a Pinedo, el Saler, el Palmar y el Perellonet. En Madrid, el encuadre general abarca todo el municipio.

El botón de pantalla completa, junto al número de barrios, amplía el espacio del mapa y conserva la pregunta y los controles de la partida.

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

## Datos y nuevas ciudades

Para añadir una ciudad, registra su identificador, nombre y fuentes en `src/cities.ts`. Crea `public/data/<identificador>/barrios.geojson` y `agua.geojson` con coordenadas WGS 84. Los barrios necesitan un `id` único, un `nombre` y una geometría poligonal. Las superficies de agua también son polígonos. El juego calcula automáticamente cuatro zonas con tamaños que difieren como máximo en un barrio. Puedes configurar un encuadre específico o conservar cortes geográficos anteriores como en València. [Fuentes y actualización](DATA.md)

## Comprobaciones

- Compilación de TypeScript y Vite y prueba del resultado estático servido desde una subcarpeta.
- Chrome en escritorio. Encuadre general, desplazamiento y selección en el Perellonet, acierto, fallo, doble clic con un solo intento, clic exterior, arrastre, zoom y restablecimiento. Abandono sin responder y durante la corrección, recuentos, repaso, última corrección y cronómetro, incluido un salto de tiempo simulado.
- Ronda completa con los 87 barrios sin repeticiones. Selección de las dos piezas de Mauella con la misma identidad.
- Chrome con emulación táctil a 390 × 844. Nombre visible, toque exterior, pinza sin consumir intento y selección de la Seu tras ampliar el mapa.

La prueba móvil se realizó con emulación. Quedan sin verificar los dispositivos físicos y otros navegadores.
