# Árboles de Buenos Aires

Mapa estático del arbolado público y generador de pósteres vectoriales. No necesita servicios propios, claves ni instalación de JavaScript.

## Abrir y probar

```sh
python -m http.server 8000
```

- Vista de moras: http://localhost:8000/?vista=moras. Prioriza tres moreras identificadas y abre su ubicación al tocar los puntos. No confirma que cada árbol dé fruto.
- Mapa: http://localhost:8000/
- El selector del póster también ofrece **Moreras (todas)**: agrupa registros de género `Morus`, sin sumar la morera de papel. **Colorear por especie** conserva todos los puntos y cambia la leyenda. Los colores representan la identificación censal, no el fruto.
- Póster inicial: http://localhost:8000/poster.html?species=jacaranda-mimosifolia
- **Modo oscuro** sigue el tema del dispositivo al principio. El botón guarda tu elección para el mapa y el editor de póster en ese navegador; el SVG y la impresión conservan la paleta que elijas.
- El mapa empieza con Jacarandá y solo carga el archivo de plazas/parques. Activá **Árboles de vereda** para cargar la segunda capa. Los puntos se dibujan en Canvas de Leaflet.
- **Crear póster** abre la primera especie seleccionada, con ambas fuentes, independientemente de las capas del mapa. El póster permite cambiar la especie, la paleta y el tamaño de los puntos; **Imprimir / guardar PDF** usa A3 vertical. Para una imprenta o para editar, descargá el **SVG** a escala A3.

## Datos y reproducibilidad

```sh
python scripts/build_data.py
python scripts/check_data.py
```

Python 3.8+. El script usa los CSV históricos del repo. Si faltan, descarga las versiones enlazadas del GCBA. También descarga y almacena calles/perímetro en `.input/` (borrar ese caché para volver a descargarlos). `data/` es el resultado estático. Prepara un archivo de puntos por especie y capa, de modo que el mapa no baja los CSV enteros. Excluye nombres sin identificar y coordenadas ausentes o evidentemente fuera de la zona. Une por el nombre científico normalizando tildes, mayúsculas y espacios, sin adivinar sinónimos taxonómicos. Los nombres comunes vienen del conjunto que los publica; si no consta uno, se usa el científico.

| Uso | Fuente |
| --- | --- |
| Vereda | [Arbolado público lineal 2017–2018, Buenos Aires Data](https://data.buenosaires.gob.ar/dataset/arbolado-publico-lineal) |
| Plazas y parques | [Arbolado en espacios verdes, Buenos Aires Data](https://data.buenosaires.gob.ar/dataset/arbolado-espacios-verdes) |
| Póster vectorial | [Callejero](https://data.buenosaires.gob.ar/dataset/calles) y [Perímetro](https://data.buenosaires.gob.ar/dataset/perimetro), Buenos Aires Data |
| Mapa interactivo | [OpenStreetMap](https://www.openstreetmap.org/copyright) y Leaflet |

Los datos de árboles son históricos, no confirman qué ejemplares siguen en pie. El póster no descarga teselas de OpenStreetMap y utiliza cartografía vectorial del GCBA.

Para actualizar GitHub Pages, publicar la raíz de `gh-pages` (sin paso de build). Los cambios modernos funcionan con rutas relativas y los archivos históricos siguen en Git.
