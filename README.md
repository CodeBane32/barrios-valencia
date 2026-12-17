# Barrios y municipios

[Jugar en GitHub Pages](https://codebane32.github.io/barrios-valencia/)

Juego en español para localizar divisiones administrativas en un mapa mudo. Elige primero «España» o «Italia» en «País» y después una modalidad.

Las calles aparecen como líneas semitransparentes sin nombres. Las fronteras se dibujan por encima y el botón «Calles», junto al zoom, permite mostrar u ocultar esa capa durante la partida. En los mapas de municipios se ven las vías principales en la vista general y las calles locales al acercarse. Los mapas de regiones y provincias muestran la red de carreteras principales.

En España, «Regiones» incluye las 17 comunidades autónomas y las ciudades autónomas de Ceuta y Melilla. «Provincias» incluye las 50 provincias y permite practicar una comunidad cada vez. [Fuentes de los mapas nacionales de España](DATA.md#españa)

En «Pueblos y municipios» se puede jugar con los 542 municipios de la Comunitat Valenciana o elegir una de sus tres provincias. También están disponibles Ciudad Real (102 municipios), Cuenca (238), Guadalajara (288) y Canarias (88, con selección por islas). En «Barrios» se puede elegir entre 15 ciudades españolas. [Recuentos y fuentes](DATA.md)

En Italia, «Regiones» incluye sus 20 regiones y «Provincias» sus 110 provincias y unidades equivalentes. En la modalidad provincial puedes elegir todo el país o una región en «Ámbito de la partida». Los nombres se muestran tal como aparecen en el Istat. [Fuentes de los mapas italianos](DATA.md#italia)

Elige una o varias zonas antes de empezar. El mapa encuadra las divisiones elegidas y atenúa las restantes. «Nueva partida» conserva la selección y «Cambiar mapa o zonas» vuelve al selector.

Activa «Confirmar antes de responder» en la configuración de la partida si quieres revisar cada elección. Puedes cambiarla tocando otro sitio o descartarla con «Cancelar». El intento se registra al pulsar «Confirmar».

Los encuadres iniciales con litoral incluyen una franja de al menos dos kilómetros de mar abierto. Al pasar a la siguiente pregunta, el mapa vuelve al encuadre de la ronda con un 22,4 % más de zoom respecto a la vista amplia. «Restablecer encuadre» aplica ese mismo centro y nivel de zoom.

Al terminar puedes consultar tus fallos y volver a jugar solo con esos barrios. Los ríos, lagos y mares se dibujan en un azul marino suave.

Al fallar, el sitio elegido aparece en rojo y el correcto aparece en azul durante la corrección. Al avanzar, el sitio revelado queda en amarillo ámbar. Los sitios acertados quedan en verde. Tanto los verdes como los ámbar quedan bloqueados hasta empezar otra ronda.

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

Para añadir una ciudad, registra su identificador, nombre y fuentes en `src/cities.ts`. Crea `public/data/<identificador>/barrios.geojson`, `agua.geojson` y `calles.geojson` con coordenadas WGS 84. Los barrios necesitan un `id` único, un `nombre` y una geometría poligonal. Las superficies de agua también son polígonos. Usa `scripts/update-streets.py` para generar las calles a partir del contorno jugable. El juego calcula automáticamente cuatro zonas con tamaños que difieren como máximo en un barrio. Puedes configurar las etiquetas de las divisiones administrativas, un encuadre específico o cortes geográficos como en València. [Fuentes y actualización](DATA.md)

## Comprobaciones

- Compilación de TypeScript y Vite y prueba del resultado estático servido desde una subcarpeta.
- Chrome en escritorio. Encuadre general, desplazamiento y selección en el Perellonet, acierto, fallo, doble clic con un solo intento, clic exterior, arrastre, zoom y restablecimiento. Abandono sin responder y durante la corrección, recuentos, repaso, última corrección y cronómetro, incluido un salto de tiempo simulado.
- Ronda completa con los 87 barrios sin repeticiones. Selección de las dos piezas de Mauella con la misma identidad.
- Chrome con emulación táctil a 390 × 844. Nombre visible, toque exterior, pinza sin consumir intento y selección de la Seu tras ampliar el mapa.
- Barcelona, Sevilla y Zaragoza. Rondas completas con 73, 108 y 29 preguntas únicas, respectivamente. Selector, cuatro zonas, acierto, fallo y repaso verificados con ratón y con toques emulados.
- Diez ciudades adicionales. Carga de los 15 mapas, cuatro zonas equilibradas en cada nueva ciudad y rondas automatizadas con 893 preguntas únicas. Con ratón y toques emulados se verificaron aciertos, fallos, abandono, repaso y cambio de ciudad.
- Canarias. Ronda completa de 88 municipios sin repeticiones, partida por islas, selección de Teguise desde La Graciosa con ratón y toque, repaso y cambio al mapa de Las Palmas de Gran Canaria.
- Comunitat Valenciana. Ronda completa de 542 municipios sin repeticiones, recuentos de las tres provincias, cambio de modalidad, selección de València con ratón y toque emulado y repaso de errores.
- Cuenca. Ronda completa de 238 municipios sin repeticiones, selección por zonas, acierto con ratón y toque emulado y repaso de errores.
- Ciudad Real. Ronda completa de 102 municipios sin repeticiones, selección por zonas, acierto con ratón y toque emulado y repaso de errores.
- Guadalajara. Ronda completa de 288 municipios sin repeticiones, cuatro zonas de 72, calles al acercar el mapa, acierto con ratón y toque emulado y repaso de errores.
- Italia. Rondas completas con 20 regiones y 110 unidades provinciales sin repeticiones, recuento en los 20 filtros regionales, confirmación y selección de Sicilia con ratón y Cagliari con toque emulado.
- España. Rondas completas con 19 comunidades y ciudades autónomas y 50 provincias sin repeticiones. Se comprobaron los 17 filtros autonómicos, el selector de país y los enlaces existentes en escritorio y móvil emulado.
- Calles. Carga de las capas en las 15 ciudades y selección de un barrio al pulsar sobre una calle en València con ratón y toque emulado. En municipios se comprobó la carga de calles al acercar el mapa y el botón «Calles» en la provincia de Valencia y en Gran Canaria.

La prueba móvil se realizó con emulación. Quedan sin verificar los dispositivos físicos y otros navegadores.
