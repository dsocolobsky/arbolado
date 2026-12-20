const byId = (id) => document.getElementById(id);
const species = byId('species'), palette = byId('palette'), density = byId('density');
const status = byId('status'), poster = byId('poster'), save = byId('save'), print = byId('print');
const initialId = new URLSearchParams(location.search).get('species') || 'jacaranda-mimosifolia';
const palettes = {
  lila: { paper:'#f9f4ed', city:'#eeebe3', road:'#a6a0aa', edge:'#5c5369', ink:'#292134', accent:'#693688', park:'#612d83', street:'#8248ae' },
  mora: { paper:'#f9f4ed', city:'#eeebe3', road:'#a6a0aa', edge:'#65525d', ink:'#32242d', accent:'#743451', park:'#722344', street:'#914461' },
  atlas: { paper:'#171927', city:'#212536', road:'#677082', edge:'#b8aec9', ink:'#f5eee5', accent:'#dcc3ff', park:'#f5d7ff', street:'#b68cea' }
};
const count = new Intl.NumberFormat('es-AR', {minimumGroupingDigits: 1});
for (const input of [palette, density]) input.addEventListener('change', render);
species.addEventListener('change', loadSpecies);
print.addEventListener('click', () => window.print());
save.addEventListener('click', () => {
  const svg = poster.querySelector('svg');
  if (!svg) return;
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], {type:'image/svg+xml;charset=utf-8'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = species.value + '-caba-a3.svg';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
async function json(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(url + ': ' + response.status);
  return response.json();
}
let entries, map, points, request = 0;
async function init() {
  [entries,map] = await Promise.all([json('./data/catalog.json'),json('./data/basemap.json')]);
  const mulberries = entries.filter(t => /^Morus(?:\s|$)/i.test(t.scientific));
  if (mulberries.length) entries.push({
    id: 'moreras', name: 'Moreras (todas)', scientific: 'Morus spp.',
    members: mulberries
  });
  species.replaceChildren(...[...entries].sort((a,b) => a.name.localeCompare(b.name,'es')).map(t => new Option(t.name, t.id)));
  species.value = entries.some(t => t.id === initialId) ? initialId : entries.find(t => t.id === 'jacaranda-mimosifolia')?.id || entries[0].id;
  if (species.value === 'moreras') palette.value = 'mora';
  species.disabled = false;
  await loadSpecies();
}
async function loadSpecies() {
  const id = ++request;
  const entry = entries.find(e => e.id === species.value);
  if (!entry || !/^[a-z0-9-]+$/.test(entry.id)) return;
  points = null;
  poster.replaceChildren();
  status.textContent = 'Cargando puntos…';
  save.disabled = print.disabled = true;
  const url = new URL(location.href); url.searchParams.set('species',entry.id);
  history.replaceState(null,'',url);
  try {
    const [p,s] = await Promise.all(['parks','streets'].map(async layer => {
      const parts = await Promise.all((entry.members || [entry]).filter(t => t[layer])
        .map(t => json('./data/species/'+t.id+'-'+layer+'.json')));
      return parts.flat();
    }));
    if (request !== id) return;
    points = {entry,p,s}; render();
    save.disabled = print.disabled = false;
  } catch (error) { if (request === id) fail(error); }
}
function fail(error) {
  console.error(error);
  status.textContent = 'No pude cargar los datos del póster. Probá recargar la página.';
}
function esc(value) {
  return String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'})[c]);
}
function render() {
  if (!points) return;
  const {entry,p,s} = points;
  const t = palettes[palette.value], radius = Number(density.value);
  const W=900,H=H_A3;
  const mx=53,my=259,mw=794,mh=801;
  // Local equirectangular projection: for CABA, scaling longitude at the
  // latitude of the city keeps the graphic proportional and north-up.
  const k = Math.cos(34.61*Math.PI/180);
  const fit = [...map.boundary.flat(),...map.streets];
  let west=Infinity,east=-Infinity,south=Infinity,north=-Infinity;
  function include(lon,lat) {
    west=Math.min(west,lon*k); east=Math.max(east,lon*k);
    south=Math.min(south,lat); north=Math.max(north,lat);
  }
  for (const line of fit) for (const [lon,lat] of line) include(lon,lat);
  for (const [lat,lon] of p) include(lon,lat);
  for (const [lat,lon] of s) include(lon,lat);
  if (!(east>west && north>south)) throw new Error('Invalid map geometry');
  const scale=Math.min(mw/(east-west),mh/(north-south));
  const cx=mx+mw/2,cy=my+mh/2;
  const project=(lon,lat)=>[(cx+(lon*k-(east+west)/2)*scale).toFixed(2),(cy+((south+north)/2-lat)*scale).toFixed(2)];
  const pathLine=(line)=>line.map(([lon,lat],i)=> (i?'L':'M')+project(lon,lat).join(' ')).join('');
  const outline=map.boundary.flat().map(ring=>pathLine(ring)+'Z').join('');
  const roads=map.streets.map(pathLine).join('');
  const dots=(data,r)=>data.map(([lat,lon])=>{const [x,y]=project(lon,lat);return '<circle cx="'+x+'" cy="'+y+'" r="'+r+'"/>';}).join('');
  const title = entry.id === 'jacaranda-mimosifolia' ? 'Jacarandás' : entry.id === 'moreras' ? 'Moreras' : entry.name;
  const titleSize = Math.max(25,Math.min(82,1240/title.length));
  poster.innerHTML=`<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-labelledby="svg-title svg-desc" viewBox="0 0 ${W} ${H}" width="297mm" height="420mm" font-family="Georgia,serif">
<title id="svg-title">${esc(title)} de Buenos Aires</title><desc id="svg-desc">Mapa de arbolado público: ${count.format(p.length+s.length)} registros con coordenadas de los censos abiertos.</desc>
<rect width="${W}" height="${H}" fill="${t.paper}"/>
<g fill="${t.ink}">
<text x="55" y="62" font-family="sans-serif" font-size="14" font-weight="bold" letter-spacing="3.8">HERBARIO URBANO / BUENOS AIRES</text>
<path d="M55 84H845" stroke="${t.edge}" stroke-width=".7"/>
<text x="51" y="167" font-size="${titleSize}" fill="${t.accent}">${esc(title)}</text>
<text x="56" y="205" font-style="italic" font-size="24">${esc(entry.scientific)}</text>
<text x="845" y="205" text-anchor="end" font-family="sans-serif" font-size="14">${count.format(p.length+s.length)} registros georreferenciados</text>
</g>
<path d="${outline}" fill="${t.city}" fill-rule="evenodd"/>
<path d="${roads}" fill="none" stroke="${t.road}" stroke-width=".48" stroke-opacity=".63" stroke-linejoin="round"/>
<path d="${outline}" fill="none" stroke="${t.edge}" stroke-width="1.15"/>
<g fill="${t.street}" opacity=".76">${dots(s,radius*1.05)}</g>
<g fill="${t.park}" opacity=".88">${dots(p,radius*1.38)}</g>
<g transform="translate(798 292)" fill="${t.ink}" stroke="${t.ink}">
<path d="M0 36V8M-5 16L0 7 5 16" fill="none"/><text text-anchor="middle" y="0" font-family="sans-serif" font-size="11" stroke="none">N</text></g>
<path d="M55 1111H845" stroke="${t.edge}" stroke-width=".7"/>
<g font-family="sans-serif" fill="${t.ink}">
<circle cx="61" cy="1142" r="4" fill="${t.street}"/><text x="74" y="1147" font-size="15">${count.format(s.length)} de vereda</text>
<circle cx="264" cy="1142" r="4" fill="${t.park}"/><text x="277" y="1147" font-size="15">${count.format(p.length)} de espacios verdes</text>
<text x="55" y="1185" font-size="12">Fuente: Buenos Aires Data · Arbolado lineal 2017–2018 y Arbolado en espacios verdes.</text>
<text x="55" y="1205" font-size="12">Cartografía: Callejero y Perímetro de CABA (GCBA). Los puntos no representan un inventario actual.</text>
<text x="845" y="1223" text-anchor="end" font-size="11" letter-spacing="2">CABA / ARGENTINA</text>
</g></svg>`;
  status.textContent = '';
}
const H_A3 = 900*420/297;
init().catch(fail);
