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

## Barcelona

Los 73 barrios proceden de la distribución `BarcelonaCiutat_Barris.json`, publicada por el Ajuntament de Barcelona y actualizada el 12 de noviembre de 2024. Se conservan `codi_barri`, `nom_barri` en catalán y `geometria_wgs84`. La costa mediterránea y el agua interior proceden de la capa poligonal 13 del Referencial Topográfico Territorial del Institut Cartogràfic i Geològic de Catalunya. Se excluyen piscinas. La lámina marina conserva la costa y la zona portuaria, y se prolonga mar adentro para que el borde de las hojas cartográficas quede fuera del encuadre. Ambas fuentes se distribuyen bajo CC BY 4.0. [Barrios del Ajuntament](https://datos.gob.es/es/catalogo/l01080193-unidades-administrativas-de-la-ciudad-de-barcelona) · [Hidrografía del ICGC](https://maps.icgc.cat/vector03/rest/services/RTT/Referencial_Topogr%C3%A0fic_Territorial/MapServer/13) · [Licencia ICGC](https://www.icgc.cat/es/El-ICGC/Informacion-publica/Transparencia/Reutilizacion-de-la-informacion)

## Sevilla

Los 108 barrios proceden de la capa «Barrios» del servicio de descarga de la Gerencia de Urbanismo y Medio Ambiente del Ayuntamiento de Sevilla. Se conservan el identificador `FID` de esa capa y el nombre `BARRIO`. El Guadalquivir, la dársena y los canales proceden de la capa poligonal `Rio_Canal` de la cartografía de la misma Gerencia. [Capa de barrios](https://map4.urbanismosevilla.org/sci/rest/services/Descarga/MapaDescarga/MapServer/8) · [Capa de agua](https://map1.urbanismosevilla.org/TeamRocket01/rest/services/CARTO2D/CARTOGU_WGS84/MapServer/10) · [Reutilización de datos espaciales abiertos](https://www.urbanismosevilla.org/areas/sostenibilidad-innovacion/ide/portal-de-datos-abiertos)

## Zaragoza

El mapa incluye los 15 distritos urbanos y los 14 barrios rurales de la capa «Juntas Municipales y Vecinales» del Ayuntamiento de Zaragoza. Se conserva el campo `codigo` y se excluye el registro de baja de Villamayor de Gállego. Las abreviaturas y las grafías de algunos nombres se ajustan al inventario municipal de distritos. Las capas municipales «Ríos» y «Zona menor de agua» aportan el Ebro, el Gállego, el Huerva, el Canal Imperial y otras superficies. [Juntas Municipales y Vecinales](https://www.zaragoza.es/web/espacio-de-datos/servicio/catalogo/3964) · [Inventario de distritos](https://www.zaragoza.es/web/espacio-de-datos/servicio/catalogo/3962) · [Ríos](https://www.zaragoza.es/web/espacio-de-datos/servicio/catalogo/6314) · [Zona menor de agua](https://www.zaragoza.es/web/espacio-de-datos/servicio/catalogo/5482) · [Condiciones de reutilización](https://www.zaragoza.es/sede/portal/aviso-legal)

## Actualización de Barcelona, Sevilla y Zaragoza

Con Python 3.10 o posterior y `curl` en el PATH, ejecuta el actualizador para las ciudades que quieras refrescar. Comprueba los recuentos, los códigos y los nombres. Todas las capas quedan en WGS 84. Las superficies de agua se simplifican con una tolerancia de 2 metros y se recortan a los límites del juego, con la excepción de la lámina marina de Barcelona.

```sh
python -m pip install "shapely>=2.1" pyproj
python scripts/update-cities.py barcelona
python scripts/update-cities.py sevilla
python scripts/update-cities.py zaragoza
pnpm build
```

Puedes usar `--source-dir ruta/a/descargas` para regenerar una ciudad sin conexión. El directorio debe contener los archivos originales indicados en el script.

| Ciudad | Archivos de origen |
| --- | --- |
| Barcelona | `barcelona-barris.json`, `bcn-water.json`, `bcn-sea.json` |
| Sevilla | `sevilla.json`, `sevilla-water.json` |
| Zaragoza | `zaragoza.json`, `zaragoza-water.json`, `zaragoza-minor-water.json` |

## Diez ciudades adicionales

Cada carpeta contiene una entidad por código en `barrios.geojson`, con las partes del mismo barrio agrupadas. Los datos se convierten a WGS 84, se reparan las geometrías inválidas y se ajusta la precisión a siete decimales. Se conserva la denominación de cada fuente, con ajustes de mayúsculas, abreviaturas y grafía. El juego reparte las divisiones en cuatro zonas por centroide.

| Ciudad | Divisiones jugables y fuente | Licencia o condiciones |
| --- | --- | --- |
| A Coruña | **109 barrios y sectores**, incluidas dársenas, muelles y otras zonas identificadas por el Concello. Capa 3 «Barrios / AA VV», campos `objectid` y `nom_barrio`. [IDE Coruña](https://ide.coruna.gal/server/rest/services/Publica/CB_DIVISIONES_ADMINISTRATIVAS/MapServer/3) | [Reutilización de datos del Concello](https://www.coruna.gal/encifras/es/datos-abiertos?argIdioma=es) |
| Bilbao | **40 barrios estadísticos** de Eustat y del Gobierno Vasco, campos `BAR_BARR` y `BAR_DS_O`. Se excluyen seis diseminados. [Límites estadísticos de Euskadi](https://datos.gob.es/es/catalogo/a16003011-limites-estadisticos-de-la-comunidad-autonoma-del-pais-vasco) | [CC BY 3.0](https://www.euskadi.eus/limites-estadisticos-comunidad-autonoma-del-pais-vasco/web01-tramite/es/) |
| Donostia / San Sebastián | **19 barrios**, campos `KodAuzo` e `IzenAuzo`. Se agrupan las dos entidades de Erdialdea bajo el código 7 y se simplifica la cobertura con una tolerancia de 2 m conservando los bordes compartidos. [Ayuntamiento de Donostia / San Sebastián](https://www.donostia.eus/datosabiertos/catalogo/mapa_auzoak) | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) |
| Gijón | **27 barrios del área urbana**, campos `CodeB` y `Barrio` de la capa del SADEI. Incluye El Musel. [Mapas del SADEI](https://sadei.es/sadei/metodos-y-documentacion/mapas_125_1_ap.html) | [Condiciones de reutilización del Principado de Asturias](https://ideas.asturias.es/licencias-terminos-uso) |
| Las Palmas de Gran Canaria | **112 barrios** del Callejero municipal. Se conservan `OBJECTID` y `NUCL_DS_NOMBRE` y se excluyen diez diseminados. [Callejero municipal](https://datosabiertos.laspalmasgc.es/resource/?ds=callejero-municipal&id=07d4301f-c211-4ea0-9021-a9c63ab0b8a5) | [Condiciones de reutilización municipales](https://datosabiertos.laspalmasgc.es/sabes/) |
| Málaga | **419 barrios** de la capa «Barrio» del Sistema de Información Cartográfica municipal, campos `NUMBARRIO` y `NOMBARRIO`. [Ayuntamiento de Málaga](https://datosabiertos.malaga.eu/dataset/c69dbf90-a9df-462f-805b-ec8d173b562e) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Murcia | **28 barrios y 55 pedanías** de la capa municipal «Pedanías y barrios WFS V2», campos `id` y `nombre`. La capa geográfica agrupa algunos ámbitos que la relación de juntas municipales desglosa. [Geoportal del Ayuntamiento de Murcia](https://sitam.murcia.es/server/rest/services/pedanias_barrios_WFS_V2/MapServer/10) | [Ordenanza municipal de reutilización](https://web.murcia.es/sites/default/files/2025-02/7197-2017.pdf#page=20) |
| Oviedo | **29 barrios del área urbana**, campos `CodeB` y `Barrio` de la capa del SADEI. [Mapas del SADEI](https://sadei.es/sadei/metodos-y-documentacion/mapas_125_1_ap.html) | [Condiciones de reutilización del Principado de Asturias](https://ideas.asturias.es/licencias-terminos-uso) |
| Pamplona | **14 barrios**, campos `ID_N` y `BARRIO`. El Ayuntamiento identifica su delimitación como provisional en la ficha. [Ayuntamiento de Pamplona / Iruñeko Udala](https://datosabiertos.navarra.es/dataset/spapamplona_urba_pol_barrios) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Valladolid | **41 barrios**, campos `CODIGO_BAR` y `NOMBRE_BAR`. Se excluyen los cinco polígonos del código 00, «Extrarradio». [Ayuntamiento de Valladolid](https://gisava.valladolid.es/server/rest/services/Barrios_y_Subzonas_de_Valladolid/MapServer/0) | [Condiciones de reutilización municipales](https://www.valladolid.es/es/temas/hacemos/open-data-datos-abiertos/condiciones-reutilizacion) |

Los archivos `agua.geojson` de estas diez ciudades son extractos derivados de la capa `base/water` de Overture Maps, edición `2026-11-18.0`, a partir de datos de © OpenStreetMap contributors. Se guardan por separado bajo **ODbL 1.0**. El proceso extrae las superficies poligonales, recorta el agua interior a los límites jugables y extiende el encuadre de la costa a los alrededores. El juego dibuja estas capas locales sin conectarse a Overture ni a OpenStreetMap. [Datos y atribución de Overture Maps Foundation](https://docs.overturemaps.org/attribution/) · [OpenStreetMap y licencia ODbL](https://www.openstreetmap.org/copyright)

### Actualización de estas diez ciudades

Con Python 3.10 o posterior, `curl` y, para Gijón u Oviedo, `tar` de Windows o `bsdtar` en otras plataformas:

```sh
python -m pip install "shapely>=2.1" "pyshp>=3" pyproj duckdb
python scripts/update-more-cities.py malaga murcia las-palmas bilbao valladolid gijon oviedo coruna pamplona donostia
pnpm build
```

Puedes pasar los identificadores de las ciudades que quieras actualizar. Usa `--source-dir ruta/a/descargas` con los originales de límites nombrados en `SOURCES` del script. La descarga de hidrografía sigue consultando la edición de Overture indicada arriba.

## Encuadres de costa

Cada `costa.json` guarda un encuadre por barrio próximo al mar. El cálculo usa un margen de 2 km desde el litoral y una tolerancia de 120 m para conciliar los límites de barrios y agua. La vista amplia incorpora los márgenes de las zonas seleccionadas, también en pantalla completa. La corrección de un fallo sigue encuadrando los dos barrios implicados.

La lámina del Mediterráneo de València está incluida en su `costa.json` y deriva de `base/water`, subtipo `ocean`, de Overture Maps, edición `2026-11-18.0`, a partir de datos de © OpenStreetMap contributors bajo ODbL 1.0. En las otras ciudades el cálculo coteja la lámina marina de Overture con la que ya contiene el mapa. [Atribución de Overture Maps Foundation](https://docs.overturemaps.org/attribution/) · [OpenStreetMap y licencia ODbL](https://www.openstreetmap.org/copyright)

Regenera los encuadres después de actualizar los límites o las capas de agua.

```sh
python -m pip install "shapely>=2.1" pyproj duckdb
python scripts/update-coast.py valencia barcelona coruna donostia gijon las-palmas malaga
```

## Calles de ciudades, provincias y comunidades

Cada mapa carga un archivo local `calles.geojson`. Las capas utilizan los tramos viarios de OpenStreetMap publicados en `transportation/segment` de Overture Maps, edición `2026-11-18.0`, bajo **ODbL 1.0**. El proceso recorta los tramos al contorno jugable, simplifica su geometría y los agrupa en vías principales y calles locales. Los archivos conservan la geometría y el grupo visual. [Fuente y atribución de Overture](https://docs.overturemaps.org/attribution/#transportation) · [OpenStreetMap y licencia ODbL](https://www.openstreetmap.org/copyright)

En los mapas de municipios, `calles.geojson` contiene las vías de la vista general. `calles/indice.json` indica qué archivos de detalle hay para cada provincia en una cuadrícula Web Mercator de nivel 11. El juego pide solo las celdas que se ven en pantalla al alcanzar el nivel 12 de zoom. Los mapas de la Comunitat Valenciana y sus provincias comparten los archivos y cada mapa provincial carga su propio detalle.

Para actualizar la capa de una ciudad o de todas, indica sus identificadores con Python y `curl` disponibles:

```sh
python -m pip install "shapely>=2.1" "duckdb>=1.6"
python scripts/update-streets.py valencia madrid barcelona sevilla zaragoza malaga murcia las-palmas bilbao valladolid gijon oviedo coruna pamplona donostia
python scripts/update-streets.py --municipalities comunitat-valenciana canarias cuenca-provincia ciudad-real-provincia guadalajara-provincia
pnpm build
```

## Canarias

El mapa incluye los 88 municipios del archipiélago. Los recintos, los códigos municipales y los nombres proceden de la colección de unidades administrativas del Instituto Geográfico Nacional. Los códigos de isla `codnut3` determinan los grupos de juego. Teguise conserva como una sola entidad sus partes en Lanzarote, La Graciosa y los islotes anexos. [Unidades administrativas del IGN](https://api-features.ign.es/collections/administrativeunit) · [La Graciosa y Teguise](https://www.miteco.gob.es/ca/parques-nacionales-oapn/centros-fincas/graciosa/ficha-tecnica.html)

Obra derivada de Unidades Administrativas del IGN, CC BY 4.0, ign.es. Los recintos se guardan en WGS 84 y se simplifican conjuntamente con una tolerancia de 8 m cuando la cobertura permite conservar los límites compartidos. Las capas de mar y agua interior provienen de Overture Maps, edición `2026-11-18.0`, a partir de datos de © OpenStreetMap contributors bajo ODbL 1.0. Se simplifican las láminas de agua y se filtran las más pequeñas para reducir el peso del mapa. [Licencia del IGN](https://www.ign.es/resources/licencia/Condiciones_licenciaUso_IGN.pdf) · [Licencia y atribución de Overture](https://docs.overturemaps.org/attribution/)

Para actualizar el mapa, ejecuta estos comandos con Python y `curl` disponibles. `--source` acepta una descarga previa con los 88 recintos en una colección GeoJSON.

```sh
python -m pip install "shapely>=2.1" pyproj duckdb
python scripts/update-canarias.py
python scripts/update-coast.py canarias
pnpm build
```

## Municipios de la Comunitat Valenciana

El mapa incluye **542 municipios**. Los recuentos por provincia son **141 en Alicante**, **135 en Castellón** y **266 en Valencia**. Los cuatro mapas usan la misma colección. La vista provincial selecciona los códigos INE con prefijo `03`, `12` o `46`. Las preguntas usan el campo `noms_mun` del Institut Cartogràfic Valencià, con las variantes lingüísticas proporcionadas por la fuente. [Delimitación municipal del ICV](https://dadesobertes.gva.es/dataset/delimitacion-territorial-municipios-de-la-comunitat-valenciana)

Los recintos del ICV derivan de las líneas inscritas en el Registro Central de Cartografía, con mejoras geométricas autonómicas y la línea de costa a escala 1:5.000. Se guardan en WGS 84 y se simplifican conjuntamente con una tolerancia de 12 m cuando la cobertura permite conservar los bordes compartidos. La cartografía municipal se reutiliza con atribución al ICV. El Mediterráneo y el agua interior proceden de Overture Maps, edición `2026-11-18.0`, a partir de datos de © OpenStreetMap contributors bajo ODbL 1.0. [Condiciones de uso del ICV](https://geocataleg.gva.es/) · [Atribución de Overture](https://docs.overturemaps.org/attribution/)

Para actualizar la colección común y la capa de agua:

```sh
python -m pip install "shapely>=2.1" "pyshp>=3" pyproj duckdb
python scripts/update-valencian-municipalities.py
python scripts/update-coast.py comunitat-valenciana
pnpm build
```

El actualizador de municipios admite `--source ruta/municipios.zip` para usar una descarga previa del servicio WFS del ICV.

## Provincias de Ciudad Real, Cuenca y Guadalajara

El mapa de **Ciudad Real** incluye 102 municipios en cuatro zonas de 25 o 26. El de **Cuenca** incluye 238 en cuatro zonas de 59 o 60 y el de **Guadalajara** incluye 288 en cuatro zonas de 72. Los recintos, nombres y códigos INE proceden de la colección de unidades administrativas del IGN, filtrada por `ES422` (Ciudad Real), `ES423` (Cuenca) y `ES424` (Guadalajara), el nivel `Municipio` y el prefijo provincial. Cada código del INE tiene una entidad, incluso cuando el término municipal tiene varias partes. [Unidades administrativas del IGN](https://api-features.ign.es/collections/administrativeunit) · [Recuento oficial del INE](https://www.ine.es/daco/daco42/codmun/cod_num_muni_provincia_ccaa.htm)

Los 288 nombres y códigos de Guadalajara coinciden con la relación de población municipal del INE de 2026. Aldovera figura en la consulta del IGN con el código `53047` y queda fuera de las preguntas por ser un territorio de jurisdicción compartida entre Illana y Albalate de Zorita. [Relación municipal del INE](https://www.ine.es/jaxiT3/Tabla.htm?L=0&t=2872) · [Registro de Entidades Locales](https://mpt.gob.es/dam/es/portal/politica-territorial/local/sistema_de_informacion_local_-SIL-/registro_eell/estudios/estudios_ccaa/parrafo/013/LASENTIDADESLOCALESENCASTILLA-LAMANCHA#page=52)

Obra derivada de Unidades Administrativas del IGN, CC BY 4.0, ign.es. Los recintos se guardan en WGS 84 y se simplifican conjuntamente con una tolerancia de 8 m cuando la cobertura permite conservar los bordes compartidos. Las aguas interiores proceden de Overture Maps, edición `2026-11-18.0`, a partir de datos de © OpenStreetMap contributors bajo ODbL 1.0. [Licencia del IGN](https://www.ign.es/resources/licencia/Condiciones_licenciaUso_IGN.pdf) · [Atribución de Overture](https://docs.overturemaps.org/attribution/)

Para actualizar estos mapas con Python y `curl` disponibles:

```sh
python -m pip install "shapely>=2.1" pyproj duckdb
python scripts/update_ign_municipalities.py ciudad-real-provincia
python scripts/update_ign_municipalities.py cuenca-provincia
python scripts/update_ign_municipalities.py guadalajara-provincia
python scripts/update-coast.py ciudad-real-provincia cuenca-provincia guadalajara-provincia
pnpm build
```

## Italia

Los mapas contienen las **20 regiones** y las **110 unidades de nivel provincial** del Istat a 1 de enero de 2026. El nivel provincial reúne provincias, provincias autónomas, ciudades metropolitanas, consorcios municipales y unidades estadísticas equivalentes. Los mapas nacionales y los filtros por región incluyen la reorganización de Cerdeña de 2026. [Cartografía oficial del Istat](https://www.istat.it/notizia/confini-delle-unita-amministrative-a-fini-statistici-al-1-gennaio-2018-2/) · [Clasificación y reorganización de Cerdeña](https://www.istat.it/classificazione/codici-dei-comuni-delle-province-e-delle-regioni/)

Se utiliza el shapefile generalizado bajo CC BY 4.0. Las regiones conservan `COD_REG` y `DEN_REG`. Las provincias conservan `COD_UTS`, `DEN_UTS` y su código de región. El proceso reproyecta a WGS 84, simplifica los límites compartidos cuando la cobertura lo permite y genera el catálogo del selector regional. El mar, los lagos y las carreteras principales proceden de Natural Earth a escala 1:10 millones, con ficheros locales recortados al área del mapa. [Licencia del Istat](https://www.istat.it/dati/open-data/) · [Condiciones de Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/)

Para actualizar la cartografía italiana con Python y `curl` disponibles:

```sh
python -m pip install "shapely>=2.1" "pyshp>=3" pyproj
python scripts/update-italian-boundaries.py
python scripts/update-italian-context.py
pnpm build
```

## España

El mapa de **Regiones** incluye las **17 comunidades autónomas y las dos ciudades autónomas**, Ceuta y Melilla. El mapa de **Provincias** incluye las **50 provincias**, con filtros para practicar cada comunidad. La cartografía conserva la posición geográfica de Canarias, Baleares, Ceuta y Melilla. [Relación de provincias del INE](https://www.ine.es/daco/daco42/codmun/cod_provincia.htm) · [Relación de provincias por comunidad](https://www.ine.es/daco/daco42/codmun/cod_ccaa_provincia.htm)

Obra derivada de Unidades Administrativas del IGN, CC BY 4.0, ign.es. Los recintos provinciales y de las ciudades autónomas se cruzan con la relación del INE. Se simplifica la cobertura en conjunto para conservar los bordes compartidos y se agrupan los recintos por comunidad para el mapa de regiones. Los códigos de provincia se rellenan a tres cifras para distinguirlos de los códigos autonómicos en el encuadre costero. El mar, los lagos y las carreteras principales se recortan de Natural Earth a escala 1:10 millones. [Unidades administrativas del IGN](https://api-features.ign.es/collections/administrativeunit) · [Licencia del IGN](https://www.ign.es/resources/licencia/Condiciones_licenciaUso_IGN.pdf) · [Condiciones de Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/)

Para actualizar los mapas nacionales de España con Python y `curl` disponibles:

```sh
python -m pip install "shapely>=2.1" "pyshp>=3" pyproj
python scripts/update-spanish-boundaries.py
python scripts/update_country_context.py espana
pnpm build
```
