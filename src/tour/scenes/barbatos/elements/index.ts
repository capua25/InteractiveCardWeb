import type { SceneElement } from "@/tour/types";
import type { BarbatosLayout } from "../layout";
import { acUnits } from "./ac-units";
import { annex } from "./annex";
import { annexChimney } from "./annex-chimney";
import { annexRoof } from "./annex-roof";
import { backWall } from "./back-wall";
import { bar } from "./bar";
import { chimney } from "./chimney";
import { column } from "./column";
import { corners } from "./corners";
import { entrepiso } from "./entrepiso";
import { firePit } from "./fire-pit";
import { floor } from "./floor";
import { forecourt } from "./forecourt";
import { frontWall } from "./front-wall";
import { gables } from "./gables";
import { gallery } from "./gallery";
import { galleryCurtains } from "./gallery-curtains";
import { galleryRoof } from "./gallery-roof";
import { garland } from "./garland";
import { ground } from "./ground";
import { mannequin } from "./mannequin";
import { kitchen } from "./kitchen";
import { kitchenCeiling } from "./kitchen-ceiling";
import { park } from "./park";
import { patio } from "./patio";
import { pergola } from "./pergola";
import { plinth } from "./plinth";
import { roof } from "./roof";
import { southWall } from "./south-wall";
import { tables } from "./tables";
import { trusses } from "./trusses";
import { vegetation } from "./vegetation";

// Registro de la escena: agregar una pieza = un archivo nuevo + una línea acá.
export const ELEMENTS: readonly SceneElement<BarbatosLayout>[] = [
  ground,
  patio,
  forecourt,
  frontWall,
  backWall,
  gables,
  southWall,
  entrepiso,
  column,
  bar,
  plinth,
  corners,
  floor,
  chimney,
  acUnits,
  trusses,
  roof,
  annex,
  kitchen,
  kitchenCeiling,
  annexRoof,
  annexChimney,
  pergola,
  gallery,
  galleryRoof,
  galleryCurtains,
  park,
  firePit,
  vegetation,
  garland,
  tables,
  mannequin,
];
