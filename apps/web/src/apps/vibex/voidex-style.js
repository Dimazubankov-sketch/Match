// OpenMapTiles schema. Two central Tula tiles stay local for a fast first frame.
export function tile(url) {
  const local = url.match(/\/14\/(990[34])\/5245\.pbf$/)
  return { url: local ? new URL('/tiles/' + local[1] + '.pbf', location.href).href : url }
}

export function style(dark, volume) {
  const c = (day, night) => (dark ? night : day)
  const zoom = (...stops) => ['interpolate', ['linear'], ['zoom'], ...stops]
  const classes = (...items) => ['in', ['get', 'class'], ['literal', items]]
  const layer = (id, type, sourceLayer, paint, options = {}) => ({
    id,
    type,
    source: 'world',
    'source-layer': sourceLayer,
    paint,
    ...options,
  })
  const area = (id, sourceLayer, color, filter) =>
    layer(id, 'fill', sourceLayer, { 'fill-color': color }, filter ? { filter } : {})
  const road = (id, types, width, color, minzoom = 4) =>
    layer(
      id,
      'line',
      'transportation',
      {
        'line-color': color,
        'line-width': zoom(5, 0.4, 12, width / 6, 16, width, 20, width * 9),
        'line-opacity': ['case', ['==', ['get', 'brunnel'], 'tunnel'], 0.38, 1],
      },
      { filter: classes(...types), minzoom, layout: { 'line-cap': 'round', 'line-join': 'round' } },
    )
  const label = (id, sourceLayer, size, color, options = {}, extra = {}) =>
    layer(
      id,
      'symbol',
      sourceLayer,
      {
        'text-color': color,
        'text-halo-width': 1.6,
        'text-halo-color': c('#ffffffeb', '#272536ef'),
      },
      {
        layout: {
          'text-field': ['coalesce', ['get', 'name:ru'], ['get', 'name_ru'], ['get', 'name']],
          'text-font': ['Noto Sans Regular'],
          'text-size': size,
          'text-padding': 6,
          ...extra,
        },
        ...options,
      },
    )
  const green = c('#c6ead9', '#294940'),
    water = c('#a9d7fa', '#24456b'),
    white = c('#ffffff', '#504f68')
  const major = ['primary', 'secondary', 'trunk', 'motorway', 'tertiary']
  const minor = ['minor', 'service', 'track', 'raceway', 'busway']
  const street = c('#6d6980', '#c4c1dc')
  const onLine = { 'symbol-placement': 'line', 'symbol-spacing': 350, 'text-max-angle': 30 }
  return {
    version: 8,
    sources: {
      world: {
        type: 'vector',
        tiles: ['https://tiles.openfreemap.org/planet/latest/{z}/{x}/{y}.pbf'],
        maxzoom: 14,
      },
    },
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    light: {
      anchor: 'map',
      color: c('#f6f5ff', '#e3dffd'),
      intensity: 0.29,
      position: [1.25, 218, 38],
    },
    layers: [
      { id: 'ground', type: 'background', paint: { 'background-color': c('#edebf6', '#252537') } },
      area('nature', 'landcover', green, classes('wood', 'grass', 'wetland', 'scrub')),
      area(
        'parks',
        'landuse',
        green,
        classes(
          'park',
          'recreation_ground',
          'cemetery',
          'village_green',
          'grass',
          'forest',
          'pitch',
          'garden',
        ),
      ),
      area('park', 'park', c('#cfefdd', '#284638')),
      area('water', 'water', water),
      layer('waterway', 'line', 'waterway', {
        'line-color': water,
        'line-width': zoom(8, 1, 15, 3, 18, 12),
      }),
      road('foot', ['path', 'pedestrian'], 3.7, c('#ffffffcc', '#404057'), 13),
      road('rail', ['rail', 'transit'], 1.4, c('#d2d0df', '#46445b'), 10),
      road('minor-edge', minor, 10, c('#dfdfea', '#2a2a3e'), 11),
      road('main-edge', major, 20, c('#dcdae9', '#35344a')),
      road('street', minor, 8.5, white, 11),
      road('avenue', major, 18, white),
      layer(
        'shadow',
        'fill',
        'building',
        {
          'fill-color': c('#746b97', '#090911'),
          'fill-opacity': 0.18,
          'fill-translate': zoom(13, ['literal', [0, 0]], 16, ['literal', [3, 5]], 19, [
            'literal',
            [9, 12],
          ]),
        },
        { minzoom: 13 },
      ),
      layer(
        'houses',
        'fill',
        'building',
        { 'fill-color': c('#e0deeb', '#38374d'), 'fill-outline-color': c('#d5d2e7', '#45435c') },
        { minzoom: 13 },
      ),
      ...(volume
        ? [
            layer(
              'volume',
              'fill-extrusion',
              'building',
              {
                'fill-extrusion-color': c('#f7f6ff', '#464460'),
                'fill-extrusion-height': [
                  'min',
                  125,
                  ['max', 6, ['coalesce', ['get', 'render_height'], 7]],
                ],
                'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
                'fill-extrusion-vertical-gradient': true,
              },
              { minzoom: 14 },
            ),
          ]
        : []),
      label('place', 'place', zoom(3, 12, 10, 18, 16, 20), c('#484461', '#fff'), { maxzoom: 14.5 }),
      label(
        'avenues',
        'transportation_name',
        zoom(12, 11, 16, 15, 19, 17),
        street,
        { minzoom: 10, filter: classes(...major) },
        onLine,
      ),
      label(
        'streets',
        'transportation_name',
        zoom(13, 11, 17, 14),
        street,
        { minzoom: 13, filter: classes(...minor, 'pedestrian', 'path') },
        onLine,
      ),
      label('river', 'water_name', 14, c('#428cc0', '#9fd6ff'), {}, { 'text-letter-spacing': 0.16 }),
      label(
        'numbers',
        'housenumber',
        12,
        street,
        { minzoom: 17.2 },
        { 'text-field': ['get', 'housenumber'] },
      ),
      layer('places', 'circle', 'poi', { 'circle-radius': 0, 'circle-opacity': 0 }, { minzoom: 11 }),
    ],
  }
}
