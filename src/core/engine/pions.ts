/** P.I.O.N. offerts par une figurine de la liste (effet `grant-pions`). */
export interface FreePions {
  /** Nom de la source (ex. « Courtisane »), une ligne par source distincte. */
  label: string;
  amount: number;
  /** Texte de la règle qui les offre, tel qu'imprimé sur la carte. */
  text: string;
}

/** P.I.O.N. d'une liste, tels que le constructeur et les exports les présentent. */
export interface PionsSummary {
  /** P.I.O.N. achetés (`ListDocument.pions`). */
  bought: number;
  /** Prix en Ko des P.I.O.N. achetés, déjà compté dans `totalCost`. */
  cost: number;
  /** Prix unitaires du catalogue, dans l'ordre d'achat ; leur nombre est le maximum achetable. */
  prices: number[];
  free: FreePions[];
  /** Achetés et offerts réunis. */
  total: number;
}

/**
 * Prix en Ko des `count` premiers P.I.O.N., chacun payé au prix de son rang dans `prices`
 * (`[3, 5, 7]` donne 0, 3, 8 et 15 Ko pour 0 à 3).
 */
export function pionsCost(prices: readonly number[], count: number): number {
  return prices.slice(0, Math.max(0, count)).reduce((sum, p) => sum + p, 0);
}
