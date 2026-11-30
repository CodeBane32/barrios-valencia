# Datos geográficos

## València

Los límites y códigos proceden del conjunto «Barris / Barrios» de Ajuntament de València – Dades Obertes, publicado bajo la licencia CC BY 4.0. [Ficha del catálogo municipal](https://opendata.vlci.valencia.es/dataset/barris-barrios) · [Licencia CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.es)

La capa 224 del Geoportal, consultada el 30 de noviembre de 2026, devuelve 88 registros para 87 barrios de los 19 distritos. Se conserva el código `coddistbar` como cadena en `properties.id`, incluido el cero inicial cuando corresponde. Los registros `MAHUELLA-TAULADELLA` y `RAFALELL-VISTABELLA` comparten el código `175` y conservan sus dos polígonos en una única entidad `MultiPolygon`. Los límites se solicitan en WGS 84, en pares `[longitud, latitud]`, y se guardan sin simplificar. [Capa municipal de barrios](https://geoportal.valencia.es/server/rest/services/OPENDATA/UrbanismoEInfraestructuras/MapServer/224)

`properties.nombre` toma la grafía valenciana de la tabla 1.3 del Padrón municipal a 1 de enero de 2026, incluidas las tildes y la puntuación. La tabla identifica el código `175` como «Mauella». [Padrón municipal de 2026](https://www.valencia.es/estadistica/Padron/2026/Padron2026Cast.pdf)

Las cuatro zonas del juego se calculan a partir del centroide de cada barrio, con un corte este-oeste en la longitud −0,37558 y un corte norte-sur en la latitud 39,47096. Con los datos actuales incluyen entre 21 y 23 barrios por zona.

## Actualización

Ejecuta el siguiente comando desde la raíz del proyecto con Node.js 20 o posterior y acceso al Geoportal.

```sh
node scripts/update-neighborhoods.mjs
```

El script valida los códigos y los anillos de la respuesta antes de reemplazar `public/data/valencia/barrios.geojson`. Si cambia la nomenclatura o se añade un barrio, actualiza primero la correspondencia de códigos y nombres en el script con la tabla municipal vigente.

Para generar el archivo local a partir de una descarga previa, pasa su ruta al script. [GeoJSON municipal en WGS 84](https://geoportal.valencia.es/server/rest/services/OPENDATA/UrbanismoEInfraestructuras/MapServer/224/query?where=1%3D1&outFields=coddistbar&outSR=4326&orderByFields=objectid&f=geojson)

```sh
node scripts/update-neighborhoods.mjs ruta/al/archivo.geojson
```

## Cauces del Túria

`public/data/valencia/agua.geojson` incluye el antiguo cauce, que une los 14 tramos municipales del Jardí del Túria y cierra las pequeñas discontinuidades entre ellos. Ajuntament de València · Dades Obertes, CC BY 4.0. [Inventario municipal de Espacios Verdes](https://opendata.vlci.valencia.es/es/dataset/espais-verds-espacios-verdes)

El cauce nuevo usa el eje de la masa de agua 15-19 del Plan Hidrológico del Júcar 2022–2027 y una anchura orientativa de 200 m según el planeamiento municipal. El trazado se recorta con la unión de los 87 barrios. Origen de los datos del eje: Confederación Hidrográfica del Júcar. [Datos y cartografía del Júcar](https://aps.chj.es/down/html/descargas.html) · [Condiciones de reutilización](https://www.chj.es/es-es/Organismo/Paginas/avisolegal.aspx) · [Planeamiento municipal](https://www.valencia.es/ayuntamiento/urbanismo2.nsf/0/CC1537F89B8A258EC1257DBE005015A3/%24FILE/MEMORIA%20Adaptacion%20PATRICOVA%20PGOU%20de%20Valencia_firmado.pdf)

La lámina de l’Albufera procede de la masa L06 del mismo plan y se recorta al término de València. [Datos y cartografía del Júcar](https://aps.chj.es/down/html/descargas.html)

Para regenerar el GeoJSON, descarga las dos fuentes y ejecuta estos comandos. [Tramos del jardín en WGS 84](https://geoportal.valencia.es/server/rest/services/OPENDATA/MedioAmbiente/MapServer/8/query?where=nombre%20LIKE%20%27JARDIN%20DEL%20TURIA%20%28TRAMO%20%25%27&outFields=nombre&outSR=4326&f=geojson) · [Masas de agua del PHJ 2022–2027](https://aps.chj.es/down/SHP/F2333_PHJ_2022_2027_Masas_de_agua_superficial.zip)

```sh
python -m pip install "shapely>=2.1" "pyshp>=3" pyproj
python scripts/update-turia.py jardin.geojson masas-de-agua.zip
pnpm build
```

## Madrid

Los 131 barrios se cargan desde `public/data/madrid/barrios.geojson`. Se conservan el código `COD_BAR`, el nombre oficial `NOMBRE` y los polígonos de la capa 25 de límites administrativos del Geoportal. La ficha de los barrios indica datos a 31 de agosto de 2026. [Inventario municipal de barrios](https://geoportal.madrid.es/IDEAM_WBGEOPORTAL/dataset.iam?id=422fa235-762b-11e9-861d-ecb1d753f6e8) · [Capa de límites administrativos](https://sigma.madrid.es/hosted/rest/services/CARTOGRAFIA/LIMITES_ADMINISTRATIVOS/MapServer/25)

`public/data/madrid/agua.geojson` deriva de la capa de masas de agua de la cartografía municipal. Se simplifica a 2 metros y se recorta al municipio para mostrar el Manzanares, los embalses y los estanques sin cargar cartografía externa durante la partida. Origen de los datos: Ayuntamiento de Madrid. [Capa de masas de agua](https://sigma.madrid.es/hosted/rest/services/CARTOGRAFIA/GRANDES_AREAS_INFRAESTRUCTURAS/MapServer/1) · [Condiciones de reutilización](https://datos.madrid.es/pages/condiciones-generales-ayuntamiento-de-madrid)

Las zonas se obtienen ordenando los centroides primero de norte a sur y después de oeste a este dentro de cada mitad. El reparto resultante es 33 barrios en el Noroeste, 33 en el Noreste, 33 en el Suroeste y 32 en el Sureste.

```sh
python -m pip install "shapely>=2.1" pyproj
python scripts/update-madrid.py
pnpm build
```
