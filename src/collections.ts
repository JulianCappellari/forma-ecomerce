// A campaign is illustrative. Only associate it with the original sample photography.
export const rooms = [
  {
    name: 'Deco',
    file: 'sala',
    alt: 'Sillón de bouclé junto a una mesa torneada',
    items: ['nube', 'torno'],
  },
  {
    name: 'Muebles',
    file: 'ambiente-muebles',
    alt: 'Butaca de cuero y nogal a la luz de la tarde',
    items: ['rio'],
  },
  {
    name: 'Iluminación',
    file: 'luz',
    alt: 'Lámpara ámbar encendida sobre un aparador',
    items: ['ambar'],
  },
  {
    name: 'Objetos',
    file: 'objetos',
    alt: 'Jarrón de cerámica negra y cuenco de piedra',
    items: ['lava', 'alba'],
  },
  {
    name: 'Textiles',
    file: 'ambiente-textiles',
    alt: 'Manta de punto y almohadones en oliva y rayas',
    items: ['brasa', 'oliva', 'trama'],
  },
  {
    name: 'Cocina',
    file: 'ambiente-cocina',
    alt: 'Olla verde y taza de cerámica sobre madera',
    items: ['olla', 'taza'],
  },
  {
    name: 'Exterior',
    file: 'ambiente-exterior',
    alt: 'Butaca de ratán en un patio bajo la pérgola',
    items: ['bahia'],
  },
  {
    name: 'Escritorio',
    file: 'ambiente-escritorio',
    alt: 'Lámpara de escritorio junto a un lapicero acanalado y un cuaderno',
    items: ['foco', 'lapiz', 'agenda', 'cuero'],
  },
  {
    name: 'Decoración',
    file: 'ambiente-decoracion',
    alt: 'Espejo de arco, escultura de nudo y portavela ámbar',
    items: ['arco', 'lazo', 'vela'],
  },
  {
    name: 'Plantas',
    file: 'ambiente-plantas',
    alt: 'Monstera junto a una ventana',
    items: ['monstera'],
  },
  {
    name: 'Audio',
    file: 'ambiente-audio',
    alt: 'Tocadiscos y radio de madera en un aparador',
    items: ['vinilo', 'radio'],
  },
]
export const sceneUrl = (room: (typeof rooms)[number]) => '/media/' + room.file + '.webp'
