'use strict';

const byId = id => document.getElementById(id);
const normalize = text => String(text ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
const colors = ['#6a3093', '#006951', '#ae4427', '#164ba4', '#9a6b04', '#a42166'];
const darkColors = ['#c79af3', '#5ce0b3', '#ff9d7b', '#8abaff', '#ffd477', '#f48bc9'];
const displayColor = color => document.documentElement.dataset.theme === 'dark'
  ? darkColors[colors.indexOf(color)] || color : color;
const defaultSpecies = 'jacaranda-mimosifolia';
const visibleLimit = 6;
const fruitMode = new URLSearchParams(location.search).get('vista') === 'moras';
const fruitCandidates = ['morus-nigra', 'morus-alba', 'morus-alba-var-pendula'];
const rendered = typeof L === 'undefined' ? null : L.layerGroup();
const selected = new Map();
const requests = new Map();
const format = new Intl.NumberFormat('es-AR');
let list = [];
let map;
let canvas;
let revision = 0;

async function getJSON(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`No se pudo cargar ${url} (${response.status})`);
  return response.json();
}

function getPoints(species, layer) {
  if (!species[layer]) return Promise.resolve([]);
  const key = `${species.id}-${layer}`;
  if (!requests.has(key)) {
    requests.set(key, getJSON(`./data/species/${encodeURIComponent(key)}.json`).catch(error => {
      requests.delete(key);
      throw error;
    }));
  }
  return requests.get(key);
}

function renderResults() {
  const query = normalize(byId('query').value);
  byId('results').replaceChildren();
  if (!query) return;
  const results = list.filter(row => row.search.includes(query) && !selected.has(row.id))
    .sort((a,b) => Number(!normalize(a.name).startsWith(query)) - Number(!normalize(b.name).startsWith(query)))
    .slice(0, 12);
  if (!results.length) {
    const message = document.createElement('li');
    message.textContent = 'No encontré más coincidencias.';
    byId('results').append(message);
  }
  for (const row of results) {
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = row.name;
    const description = document.createElement('small');
    description.textContent = `${row.scientific} · ${format.format(row.parks + row.streets)} registros`;
    button.append(description);
    button.addEventListener('click', () => choose(row));
    item.append(button);
    byId('results').append(item);
  }
}

function choose(row) {
  if (selected.size >= visibleLimit || selected.has(row.id)) {
    if (selected.size >= visibleLimit) byId('status').textContent = 'Podés comparar hasta seis especies a la vez.';
    return;
  }
  const occupied = new Set([...selected.values()].map(item => item.color));
  selected.set(row.id, { row, color: colors.find(color => !occupied.has(color)) });
  byId('query').value = '';
  renderSelection();
}

function renderSelection() {
  byId('legend').replaceChildren();
  for (const { row, color } of selected.values()) {
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-label', `Quitar ${row.name}`);
    const swatch = document.createElement('span');
    swatch.className = 'swatch';
    swatch.style.backgroundColor = displayColor(color);
    const close = document.createElement('span');
    close.textContent = '×';
    close.setAttribute('aria-hidden', 'true');
    button.append(swatch, document.createTextNode(row.name), close);
    button.addEventListener('click', () => { selected.delete(row.id); renderSelection(); });
    item.append(button);
    byId('legend').append(item);
  }
  byId('poster').href = `./poster.html?species=${encodeURIComponent(fruitMode ? 'moreras' : (selected.keys().next().value ?? defaultSpecies))}`;
  renderResults();
  renderMap();
}

async function renderMap() {
  const token = ++revision;
  rendered.clearLayers();
  if (!selected.size) {
    byId('status').textContent = 'Elegí una especie para verla en el mapa.';
    return;
  }
  const layers = ['parks', 'streets'].filter(id => byId(id).checked);
  if (!layers.length) {
    byId('status').textContent = 'Activá al menos una capa.';
    return;
  }
  byId('status').textContent = 'Cargando puntos…';
  try {
    const batches = await Promise.all([...selected.values()].flatMap(({ row, color }) =>
      layers.map(async layer => ({layer, color, row, points: await getPoints(row, layer)}))));
    if (token !== revision) return;
    const counts = {parks: 0, streets: 0};
    const radius = Number(byId('radius').value);
    for (const {layer, color, row, points} of batches) {
      counts[layer] += points.length;
      for (const point of points) {
        const marker = L.circleMarker(point, { renderer: canvas, radius, fillColor: displayColor(color), fillOpacity: layer === 'parks' ? .83 : .65, stroke: false, interactive: fruitMode }).addTo(rendered);
        if (fruitMode) {
          marker.bindPopup(() => {
            const content = document.createElement('div');
            const title = document.createElement('strong');
            title.textContent = row.name;
            const detail = document.createElement('p');
            detail.textContent = layer === 'parks' ? 'Espacio verde · fruto no verificado' : 'Vereda · fruto no verificado';
            const link = document.createElement('a');
            link.href = `https://www.openstreetmap.org/?mlat=${point[0]}&mlon=${point[1]}#map=19/${point[0]}/${point[1]}`;
            link.textContent = 'Abrir ubicación';
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            content.append(title, detail, link);
            return content;
          });
        }
      }
    }
    byId('status').textContent = counts.parks + counts.streets
      ? layers.map(layer => `${format.format(counts[layer])} en ${layer === 'parks' ? 'espacios verdes' : 'veredas'}`).join(' · ')
      : 'No hay registros de las especies elegidas en las capas activas.';
  } catch (error) {
    if (token === revision) byId('status').textContent = 'No se pudieron cargar los puntos. Cambiá una capa para reintentar.';
    console.error(error);
  }
}

async function init() {
  if (!rendered) {
    byId('status').textContent = 'No se pudo cargar el mapa base. El póster sigue disponible.';
    return;
  }
  map = L.map('map', { preferCanvas: true }).setView([-34.605, -58.435], 12);
  canvas = L.canvas({ padding: .3 });
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  }).addTo(map);
  rendered.addTo(map);
  try {
    list = (await getJSON('./data/catalog.json')).map(row => ({
      ...row, search: normalize([row.name, row.scientific, ...(row.aliases ?? [])].join(' '))
    })).sort((a,b) => a.name.localeCompare(b.name, 'es'));
    if (fruitMode) {
      document.title = 'Dónde buscar moras · Buenos Aires';
      byId('headline').textContent = 'Dónde buscar moras';
      byId('intro').textContent = 'Morera negra, blanca y péndula registradas en el censo. Pueden dar fruto, pero no se registró cuáles fructifican. Tocá un punto para ver la ubicación.';
      byId('mode-link').href = './';
      byId('mode-link').textContent = 'Volver al mapa de todas las especies';
      byId('streets').checked = true;
      for (const [i,id] of fruitCandidates.entries()) {
        const row = list.find(item => item.id === id);
        if (row) selected.set(id, { row, color: colors[i] });
      }
      renderSelection();
      return;
    }
    const startingId = new URLSearchParams(location.search).get('species') ?? defaultSpecies;
    const startingSpecies = list.find(row => row.id === startingId);
    if (startingSpecies) choose(startingSpecies);
    else renderSelection();
  } catch (error) {
    byId('status').textContent = 'No se pudo cargar el catálogo de especies. Probá recargar la página.';
    console.error(error);
  }
}

byId('query').addEventListener('input', renderResults);
if (rendered) for (const id of ['parks', 'streets']) byId(id).addEventListener('change', renderMap);
byId('radius').addEventListener('input', event => rendered?.eachLayer(layer => layer.setRadius(Number(event.target.value))));
window.addEventListener('arbolado-theme', () => { if (map) renderSelection(); });
init();
