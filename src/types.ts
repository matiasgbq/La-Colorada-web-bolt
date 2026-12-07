export const SITE_SECTION_IDS = [
  'inicio',
  'menu',
  'galeria',
  'opiniones',
  'ubicacion',
] as const;

export type Section = (typeof SITE_SECTION_IDS)[number];

export type Dish = {
  /** Missing fields preserve the current menu; availability is not confirmed stock. */
  /** Vegetarian recipe classification; does not imply vegan or allergen-free. */
  vegetarian?: boolean;
  /** Position among primary dishes in the category, starting at 1. */
  primaryOrder?: number;
  includesSalad?: boolean;
  active?: boolean;
  available?: boolean;
  id: string;
  code: string;
  name: string;
  desc: string;
  price: number;
  tag?: string;
  saladAddon?: { code: string; name: string; price: number };
  img: string;
  imgFit?: 'cover' | 'contain';
  promo?: { people: string; regularPrice: number; empanadas: number; pizzas: string[] };
  promoChoices?: Record<string, number>;
};

export type CartItem = {
  dish: Dish;
  qty: number;
};

export type Review = {
  name: string;
  initials: string;
  color: string;
  text: string;
};
