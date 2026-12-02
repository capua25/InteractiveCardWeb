// Medidas de Barbato's como medidas base y offsets desde su pared o esquina de
// referencia. Pasar a medidas láser = copiar números acá; layout.ts deriva todo.
// Convención de ejes: x a lo largo del salón (hastial izquierdo -x, derecho +x),
// z de fondo (-z) a frente (+z), y hacia arriba. Origen en el centro del salón.

export type CornerRef = "front-left" | "front-right";

export const ROOF_COLOR = "#6b6e75";

export type BarbatosDimensions = {
  // Salón: largo en x, ancho en z.
  hall: { length: number; width: number; wallHeight: number; ridgeHeight: number; wallThickness: number };
  // Puerta a `fromLeft` de la esquina frente-izquierda (centro de la puerta).
  frontDoor: { width: number; height: number; fromLeft: number; rows: number };
  // Ventanas del frente: centro a `offset` de la esquina indicada.
  frontWindows: {
    width: number;
    height: number;
    sill: number;
    centers: { from: CornerRef; offset: number }[];
  };
  // Apliques del frente: en el punto medio de cada paño entre aberturas vecinas (puerta–ventana y ventana–ventana).
  frontSconces: {
    doorGap: number; // solo si no hay ventana de ese lado de la puerta: distancia a la jamba
    height: number;
  };
  // Tramo de ventanales del fondo, a `cornerInset` de cada esquina del fondo.
  backWindows: {
    cornerInset: number;
    count: number;
    pillar: number;
    height: number;
    sill: number;
    sconceOutside: number; // por fuera de cada extremo del tramo
    sconceHeight: number;
  };
  // Hastial derecho: ventanas a `offsetFromAxis` a cada lado del eje del hogar.
  gableWindows: { width: number; offsetFromAxis: number };
  plinth: { height: number; thickness: number; overhang: number };
  trusses: { count: number; spacing: number };
  // Vuelo de los faldones de chapa en los hastiales y en los aleros.
  roof: { gableOverhang: number; eaveOverhang: number };
  // Hogar interior contra el hastial derecho; bloque exterior (`stack`, altura = heightRatio * muro) y
  // caño que sube por fuera del hastial (`offsetX` desde el eje del bloque).
  chimney: {
    depth: number;
    height: number;
    width: number;
    hearthFromInnerWall: number;
    stack: { depth: number; width: number; heightRatio: number };
    flue: { radius: number; capRadius: number; aboveRidge: number; offsetX: number };
  };
  // Losa de cemento contra el zócalo del hastial +x y equipos encima (z de cada uno).
  acUnits: {
    pad: { h: number; margin: number }; // una losa por equipo, `margin` más grande que el equipo por lado
    unit: { w: number; h: number; d: number };
    z: number[];
  };
  // Desde el muro izquierdo interior hasta `frontGap` antes del frente de la chimenea.
  carpet: { width: number; fromEntrepiso: number; chimneyGap: number }; // fromEntrepiso: luz entre el frente del entrepiso y el borde -x de la alfombra
  // A la izquierda del salón.
  // Ventana angosta del frente, ventana horizontal del fondo y zócalo del fondo (fracción del alto).
  annex: {
    width: number;
    heightRatio: number;
    setbackFromFront: number;
    // Ventanas esmeriladas del frente (+z): centro a `fromWest` del lado oeste (-x) del anexo, cada una sobre un ambiente.
    frontWindows: { width: number; height: number; fromWest: number[] };
    rearWindow: { width: number; height: number };
    rearPlinthRatio: number;
  };
  // Hastial sur (-x) por dentro, medido desde el eje del salón (z) y la cara interior del hastial (x). Estimado de
  // las fotos del interior (sin medidas láser): cada abertura es `z` = centro, `width`, `sill`, `height`.
  // Las coordenadas z están estimadas para un salón de `estimatedForWidth` m de ancho; si el salón es más ancho, lo del
  // fondo (barra, puerta de la cocina, pasaplatos, pasillo, columna, entrepiso, péndulos, split) se corre con el muro -z
  // y lo del frente (ventana de 6 paños, paño acanalado) con el muro +z. El hastial tiene solo 2 puertas (hueco del pasillo,
  // detrás de la columna acanalada, y puerta de la cocina, sobre el espacio abierto del salón: la barra termina en su
  // jamba −z) y un solo pasaplatos; no hay puerta vidriada.
  south: {
    estimatedForWidth: number;
    corridor: { z: number; width: number; height: number }; // hueco al pasillo de sanitarios
    kitchenDoor: { z: number; width: number; height: number }; // puerta de madera a la cocina
    passWindows: { zs: number[]; width: number; sill: number; height: number }; // ventana pasaplatos detrás de la barra (las fotos 06-08 muestran una sola)
    paneWindow: { z: number; width: number; sill: number; height: number }; // ventana de 3 × 3 paños, lado +z
    flutedWall: { z: number; width: number; height: number }; // paño acanalado pegado al hastial
    ac: { z: number; y: number; w: number; h: number; d: number }; // split interior en lo alto
    // el entrepiso va del muro -z al frente de la columna (`zFront`, z estimado) y sale del hastial solo hasta la cara de la
    // barra que mira al salón: su profundidad en x sale de `bar.fromWall + bar.depth`, no es una medida propia
    entrepiso: { level: number; zFront: number; beam: number; railHeight: number; joistSpacing: number; postZs: number[] };
    column: { z: number; width: number; depth: number }; // columna acanalada delante del hueco del pasillo (centrada en él); su frente = frente del entrepiso (z) y su cara del salón (x) = la del frente del entrepiso
    bar: { z0: number; z1: number; depth: number; fromWall: number; height: number; topThickness: number; topOverhang: number };
    pendants: { count: number; zFirst: number; step: number; y: number; shadeRadius: number; shadeHeight: number };
  };
  // Interior del anexo (cocina, pasillo de sanitarios, vestíbulo y sanitarios), de las fotos 03 y 09-10. Las posiciones
  // de los muebles de la cocina son (u, v) desde la esquina oeste-fondo de la cocina: u = metros hacia +x (el salón),
  // v = metros hacia +z (el frente), medidas entre las caras terminadas de los muros.
  kitchen: {
    ceilingHeight: number;
    wall: number; // espesor de los muros del anexo y de los tabiques
    eastWall: number; // espesor del muro este del anexo donde no hay hastial (z < −hz)
    liner: number; // revestimiento fino (mármol, pintura) pegado a los muros
    corridorLength: number; // del hastial a la puerta del fondo
    vestibuleDepth: number; // cuarto detrás de la ventana de 6 paños (cerrado, sin puerta)
    fixtures: Record<"fridgeCounter" | "alcove" | "grillCart" | "table" | "passCounter" | "shelving" | "bin", { u0: number; u1: number; v0: number; v1: number; h: number }>;
    window: { v: number; width: number; sill: number; height: number }; // ventana corrediza sobre el muro de mármol
    fan: { v: number; y: number; radius: number }; // extractor redondo
    leds: { u: number; vs: number[]; w: number; d: number };
    light: { intensity: number; distance: number }; // las dos de la cocina
    corridorLight: { intensity: number; distance: number };
  };
  // Desde el frente.
  pergola: { distanceFromFront: number; height: number; columnsFromAxis: number };
  // Desde el fondo.
  gallery: {
    depth: number;
    roofOverhang: number;
    postInset: number;
    postSpacing: number;
    postCount: number; // postes desde la esquina izquierda, sin contar la esquina
    postHeight: number;
    fasciaHeight: number;
    curtains: { skirtHeight: number; rollRadius: number; offset: number };
  };
  // Vegetación del parque; las posiciones absolutas salen del layout. Todo es relativo a un ancla: muro del fondo,
  // fogón (`fromPit`: dx/dz desde el centro del fogón), muro lateral, techo de la galería o extremo +x del salón.
  vegetation: {
    saplings: { xs: number[]; heights: number[]; fromBackWall: number };
    wallRow: { xs: number[]; height: number; radius: number; fromBackWall: number };
    tallSaplings: { fromPit: { dx: number; dz: number }; height: number }[];
    tallCrownRadius: number;
    poplars: { count: number; fromSideWall: number; zStart: number; endFromBackWall: number; baseHeight: number; heightStep: number; heightCycle: number };
    phormiums: { count: number; fromSideWall: number; zStart: number; endFromBackWall: number };
    willows: { dx: number; dz: number }[];
    willowHeight: number;
    photinia: { fromSideWall: number; behindGallery: number; height: number }; // contra el muro +x; detrás del borde del techo de la galería
  };
  // Guirnalda hexagonal: 6 postes en los vértices de la arena; `hangBelowTop` es el enganche bajo la punta del poste.
  garland: { poleHeight: number; hangBelowTop: number; sag: number; bulbSpacing: number };
  // Fogón sobre arena hexagonal: `fromHallLeft` desde el borde -x del salón (cruce galería/anexo; 0 = justo ahí) y `fromBackWall` desde el muro del fondo; `sandRadius` es el
  // circunradio (centro→vértice) del hexágono, alineado con los 6 postes de la guirnalda.
  firePit: { fromHallLeft: number; fromBackWall: number; ringDiameter: number; ringHeight: number; basketDiameter: number; sandRadius: number };
  // Pedregullo del frente: contorno curvo anclado al edificio y a la entrada del lote. Borde -x a `leftFromAnnex`
  // del lado -x del anexo, recto hasta `driveBend` antes del frente del pedregullo y curvando hasta el pilar izquierdo;
  // desde el pilar derecho dobla (`driveTurn` en x) hasta el frente del pedregullo, a `depth` del frente del salón;
  // el frente retrocede `frontRecede` hacia +x (abombado `frontBow`) y cierra con una esquina redonda que sale
  // `pastHall` más allá del hastial +x y vuelve al frente del salón en su extremo +x.
  // Piedras sueltas cada `stoneSpacing` por todo el contorno salvo el edificio y la entrada (`gapClear` libre junto a
  // cada pilar); lavandas cada `lavenderSpacing` sobre el borde delantero, corridas `lavenderOffset` hacia afuera.
  forecourt: {
    leftFromAnnex: number;
    depth: number;
    driveBend: number;
    driveTurn: number;
    frontRecede: number;
    frontBow: number;
    pastHall: number;
    stoneSpacing: number;
    stoneSize: [number, number];
    gapClear: number;
    lavenderSpacing: number;
    lavenderOffset: number;
  };
  // Filas desde el muro izquierdo exterior; mesas a `fromLongWall` de cada muro largo.
  tables: { rowsFromLeftWall: number[]; fromLongWall: number };
  // Maniquí de escala: `fromDoorAxis` desde el eje de la puerta en x, `z` desde el centro del salón.
  mannequin: { height: number; radius: number; fromDoorAxis: number; z: number };
  pointLights: {
    frontAhead: number; // delante del frente
    side: { x: number; y: number }[]; // x desde el centro, z = 0
    hearthAhead: number; // delante del muro interior derecho
    hearthY: number;
    backBehind: number; // detrás del fondo
    frontY: number;
    backY: number;
  };
  // Lote: `length` en z y `width` en x; el fondo queda a `backWallFromGallery` del borde del techo de la
  // galería. Muro perimetral de bloques; la entrada del frente va centrada a `centerFromAnnex` del eje
  // del anexo. Los márgenes arman la caja del target.
  lot: {
    length: number;
    width: number;
    backWallFromGallery: number;
    wallHeight: number; // laterales y fondo
    frontWallHeight: number;
    wallThickness: number;
    entrance: { width: number; centerFromAnnex: number };
    marginX: number;
    marginBehindWall: number;
    topAboveRidge: number;
  };
};

export const BARBATOS_DIMENSIONS: BarbatosDimensions = {
  hall: { length: 18, width: 11, wallHeight: 3.5, ridgeHeight: 6.4, wallThickness: 0.3 },
  frontDoor: { width: 2.6, height: 2.7, fromLeft: 6, rows: 4 },
  frontWindows: {
    width: 1.6,
    height: 1.75,
    sill: 0.9,
    centers: [
      { from: "front-left", offset: 1.4 },
      { from: "front-right", offset: 7.35 },
      { from: "front-right", offset: 4.4 },
      { from: "front-right", offset: 1.45 },
    ],
  },
  frontSconces: { doorGap: 1.27, height: 2.4 },
  backWindows: {
    cornerInset: 1.95,
    count: 3,
    pillar: 0.5,
    height: 2.9, // vano abierto hasta el piso: el dintel queda donde estaba (0,1 + 2,8)
    sill: 0,
    sconceOutside: 0.5,
    sconceHeight: 2.6,
  },
  gableWindows: { width: 1.4, offsetFromAxis: 3.2 },
  plinth: { height: 0.6, thickness: 0.42, overhang: 0.06 },
  trusses: { count: 5, spacing: 3.6 },
  roof: { gableOverhang: 0.05, eaveOverhang: 0.25 },
  chimney: {
    depth: 1.2,
    height: 5.2,
    width: 2.8,
    hearthFromInnerWall: 1.22,
    stack: { depth: 0.5, width: 2.8, heightRatio: 1 },
    flue: { radius: 0.22, capRadius: 0.28, aboveRidge: 1.9, offsetX: 0.03 },
  },
  acUnits: {
    pad: { h: 0.1, margin: 0.1 },
    unit: { w: 0.3, h: 0.55, d: 0.8 },
    z: [-2.1, 2.1], // uno a cada lado del bloque exterior
  },
  carpet: { width: 1.8, fromEntrepiso: 0.3, chimneyGap: 0.3 },
  annex: {
    width: 6,
    heightRatio: 1.1,
    setbackFromFront: 0,
    frontWindows: { width: 0.7, height: 1.5, fromWest: [1.5, 4.7] }, // sanitario del frente y vestíbulo; ninguna sobre un tabique
    rearWindow: { width: 2.6, height: 0.55 },
    rearPlinthRatio: 0.2,
  },
  south: {
    estimatedForWidth: 10,
    corridor: { z: 1.55, width: 1.1, height: 2.2 },
    kitchenDoor: { z: 0.175, width: 0.95, height: 2.05 },
    passWindows: { zs: [-1.175], width: 0.95, sill: 1.05, height: 1.35 },
    paneWindow: { z: 2.15, width: 1.3, sill: 1.0, height: 1.5 },
    flutedWall: { z: 3.325, width: 0.75, height: 2.4 },
    ac: { z: 0.05, y: 4.3, w: 1.05, h: 0.3, d: 0.22 },
    entrepiso: { level: 2.7, zFront: 1.95, beam: 0.2, railHeight: 1, joistSpacing: 0.6, postZs: [-0.3, -4.6] },
    column: { z: 1.55, width: 0.8, depth: 0.4 },
    bar: { z0: -4.7, z1: -0.3, depth: 0.55, fromWall: 1.1, height: 1.05, topThickness: 0.05, topOverhang: 0.05 },
    pendants: { count: 5, zFirst: -1.1, step: -0.8, y: 2.05, shadeRadius: 0.2, shadeHeight: 0.14 },
  },
  kitchen: {
    ceilingHeight: 2.95,
    wall: 0.2,
    eastWall: 0.1,
    liner: 0.03,
    corridorLength: 4.8,
    vestibuleDepth: 1.8,
    fixtures: {
      fridgeCounter: { u0: 0, u1: 0.7, v0: 2.9, v1: 5.9, h: 0.92 },
      alcove: { u0: 0, u1: 1.32, v0: 0, v1: 0.5, h: 0.9 },
      grillCart: { u0: 2.32, u1: 3.22, v0: 0.6, v1: 1.5, h: 0.85 },
      table: { u0: 2.32, u1: 3.27, v0: 2.2, v1: 6.1, h: 0.9 },
      passCounter: { u0: 4.94, u1: 5.64, v0: 1.22, v1: 9.45, h: 0.92 },
      shelving: { u0: 3.17, u1: 4.47, v0: 10.42, v1: 10.92, h: 1.8 },
      bin: { u0: 0.9, u1: 1.35, v0: 5.5, v1: 5.95, h: 0.7 },
    },
    window: { v: 4.7, width: 0.9, sill: 1.25, height: 0.45 },
    fan: { v: 4.7, y: 2.45, radius: 0.2 }, // justo encima de la ventana corrediza (fotos 09-10)
    leds: { u: 3.0, vs: [2.0, 4.6, 7.2, 9.8], w: 0.6, d: 1.2 },
    light: { intensity: 9, distance: 11 },
    corridorLight: { intensity: 3, distance: 6 },
  },
  pergola: { distanceFromFront: 3, height: 3.4, columnsFromAxis: 2.8 },
  gallery: { depth: 5, roofOverhang: 0.35, postInset: 0.1, postSpacing: 3, postCount: 6, postHeight: 3.3, fasciaHeight: 0.3, curtains: { skirtHeight: 0.9, rollRadius: 0.08, offset: 0.08 } },
  vegetation: {
    saplings: { xs: [-3, 1.5, 6, 10.5, 15], heights: [2.5, 2.2, 3.0, 2.4, 2.8], fromBackWall: 1.2 },
    wallRow: { xs: [-0.8, 3.8, 8.3, 12.8, 17.2], height: 3.2, radius: 0.5, fromBackWall: 0.8 },
    tallSaplings: [{ fromPit: { dx: 14, dz: 4.35 }, height: 6 }, { fromPit: { dx: 1, dz: 10.35 }, height: 5.5 }],
    tallCrownRadius: 1.2,
    poplars: { count: 22, fromSideWall: 1.2, zStart: -14, endFromBackWall: 1, baseHeight: 4.5, heightStep: 0.4, heightCycle: 3 },
    phormiums: { count: 8, fromSideWall: 2.2, zStart: -16, endFromBackWall: 3 },
    willows: [{ dx: -6.3, dz: 2.55 }, { dx: -5.5, dz: -4.15 }, { dx: -6.25, dz: -1.95 }, { dx: 6.5, dz: -2.65 }],
    willowHeight: 3.2,
    photinia: { fromSideWall: 2.5, behindGallery: 5.65, height: 4.5 },
  },
  garland: { poleHeight: 2.8, hangBelowTop: 0.05, sag: 0.5, bulbSpacing: 0.375 },
  firePit: { fromHallLeft: 0, fromBackWall: 7, ringDiameter: 2.4, ringHeight: 0.55, basketDiameter: 0.8, sandRadius: 5 },
  forecourt: {
    leftFromAnnex: 2,
    depth: 10,
    driveBend: 2,
    driveTurn: 4.5,
    frontRecede: 0.6,
    frontBow: 0.25,
    pastHall: 3,
    stoneSpacing: 0.45,
    stoneSize: [0.6, 0.9],
    gapClear: 0.8,
    lavenderSpacing: 0.9,
    lavenderOffset: 0.9,
  },
  // la primera fila (x = −6.5) caía sobre la barra y el entrepiso: se quita y las filas arrancan a ≥ 1,2 m de su frente
  tables: { rowsFromLeftWall: [6, 9, 12, 14.5], fromLongWall: 2.6 },
  mannequin: { height: 1.75, radius: 0.25, fromDoorAxis: 0, z: 0.55 },
  pointLights: {
    frontAhead: 0.8,
    side: [
      { x: -4, y: 3.2 },
      { x: 4, y: 3.2 },
    ],
    hearthAhead: 1.5,
    hearthY: 0.9,
    backBehind: 2,
    frontY: 2.6,
    backY: 2.6,
  },
  lot: {
    length: 61, // 60 con el salón de 10 m: el fondo sigue la galería, así que el 1 m extra de ancho se suma acá y el frente queda igual
    width: 38,
    backWallFromGallery: 32,
    wallHeight: 2,
    frontWallHeight: 1.5,
    wallThickness: 0.2,
    entrance: { width: 4.5, centerFromAnnex: 0 },
    marginX: 4,
    marginBehindWall: 2,
    topAboveRidge: 1,
  },
};
