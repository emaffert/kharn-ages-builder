import {
  addedEquipmentCount,
  baseEquipmentCount,
  evaluateList,
  munitionKindForEquip,
  munitionLinesFor,
  spellGrants,
  type Catalog,
  type ListDocument,
  type PionsSummary,
  type ProfileInstance,
} from "@core";
import { newListId } from "./ids";

/**
 * Format TEXTE lisible d'une liste (partage/impression) + import best-effort par nom.
 * Le code portable reste le format fiable ; le texte est tolérant et signale les lignes
 * non reconnues (cf. docs/regles-creation-liste.md - import dans les deux formats).
 */

const LEVEL = ["", "I", "II", "III"];
const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim();

// ── Export ──────────────────────────────────────────────────────────────────

export function exportText(cat: Catalog, doc: ListDocument): string {
  const ev = evaluateList(cat, doc);
  const profile = (id: string) => cat.profiles.find((p) => p.id === id);
  const nameOf = (m: ProfileInstance) => {
    const p = profile(m.profileId);
    if (!p) return m.profileId;
    // Le peuple d'origine fait partie de l'identité de la figurine quand il se choisit : sans lui,
    // deux Agents sombres du même niveau seraient indiscernables à la relecture.
    const peuple = p.originChoices?.length && m.origin
      ? ` (${cat.factions.find((f) => f.id === m.origin)?.name ?? m.origin})`
      : "";
    return `${p.name}${p.level ? ` ${LEVEL[p.level]}` : ""}${peuple}`;
  };
  const equipName = (id: string) => cat.equipment.find((e) => e.id === id)?.name ?? id;
  const details = (m: ProfileInstance): string[] => {
    const out: string[] = [];
    const active = new Set(m.removedBaseEquipmentIds);
    const base = profile(m.profileId)?.baseEquipmentIds ?? [];
    for (const id of base) if (!active.has(id)) out.push(equipItem(m, id, "de base"));
    // Base retirée : listée explicitement pour un round-trip fidèle (sinon réimportée par défaut).
    for (const id of base) if (active.has(id)) out.push(equipItem(m, id, "retiré"));
    // Un objet empilable peut être à la fois porté d'office et acheté : la ligne achetée est
    // marquée, sinon la relecture la prendrait pour l'équipement de base et l'oublierait.
    for (const id of new Set(m.addedEquipmentIds)) {
      out.push(equipItem(m, id, base.includes(id) ? "acheté" : undefined));
    }
    if (m.grimoireId) out.push(`    grimoire · ${cat.grimoires.find((g) => g.id === m.grimoireId)?.name ?? m.grimoireId}`);
    for (const id of m.spellIds) out.push(`    sort · ${cat.spells.find((s) => s.id === id)?.name ?? id}`);
    // Le sort offert est nommé, pas rattaché à l'identifiant de son effet : le format texte est fait
    // pour être lu et recopié à la main. La relecture rattache le sort à l'offre qui peut l'accueillir.
    for (const id of new Set(Object.values(m.grantedSpellIds ?? {}).flat())) {
      out.push(`    sort offert · ${cat.spells.find((s) => s.id === id)?.name ?? id}`);
    }
    for (const id of m.specialCardIds ?? []) out.push(`    amélioration · ${cat.specialCards.find((c) => c.id === id)?.name ?? id}`);
    return out;
  };
  const equipItem = (m: ProfileInstance, id: string, suffix?: string) => {
    const lines = munitionLinesFor(cat, m, id);
    const mun = lines.length ? ` (munitions: ${lines.map((l) => `${l.qty} ${l.label}`).join(", ")})` : "";
    // Exemplaires d'un objet empilable : « ×3 » après le nom, relu tel quel à l'import.
    const p = profile(m.profileId);
    const qty = suffix === "acheté" || suffix == null ? addedEquipmentCount(m, id) : p ? baseEquipmentCount(p, id) : 1;
    return `    équip. · ${equipName(id)}${qty > 1 ? ` ×${qty}` : ""}${mun}${suffix ? ` [${suffix}]` : ""}`;
  };

  const fac = cat.factions.find((f) => f.id === doc.fersDeLance[0]?.factionId)?.name ?? "?";
  const lines: string[] = [
    doc.name,
    `${fac} · ${doc.format === "escarmouche" ? "Escarmouche" : "Bataille"} · ${doc.pointsLimit ?? "?"} Ko · total ${ev.totalCost} Ko`,
    ...(ev.pions && ev.pions.total > 0 ? [pionsLine(ev.pions)] : []),
    "",
  ];
  for (const fdl of doc.fersDeLance) {
    const attached = new Set(fdl.members.flatMap((m) => m.attachedInstanceIds ?? []));
    const cost = (m: ProfileInstance) => {
      const c = ev.costByInstance[m.instanceId] ?? 0;
      return c === 0 ? "gratuit" : `${c} Ko`;
    };
    for (const m of fdl.members) {
      if (attached.has(m.instanceId)) continue;
      const leader = m.instanceId === fdl.leaderInstanceId ? " · meneur" : "";
      lines.push(`• ${nameOf(m)} - ${cost(m)}${leader}`);
      lines.push(...details(m));
      for (const cid of m.attachedInstanceIds ?? []) {
        const child = fdl.members.find((x) => x.instanceId === cid);
        if (child) {
          lines.push(`  ↳ ${nameOf(child)} - ${cost(child)}`);
          lines.push(...details(child).map((l) => `  ${l}`));
        }
      }
    }
  }
  return lines.join("\n");
}

/**
 * Ligne des P.I.O.N. de l'export, ex. « P.I.O.N. : 3 (1 acheté pour 3 Ko, 2 offerts) ». L'import en
 * relit le nombre d'achetés.
 */
export function pionsLine(p: PionsSummary): string {
  const s = (n: number) => (n > 1 ? "s" : "");
  const free = p.total - p.bought;
  const bought = p.bought > 0 ? `${p.bought} acheté${s(p.bought)} pour ${p.cost} Ko` : "";
  const offered = free > 0 ? `${free} offert${s(free)}` : "";
  if (bought && offered) return `P.I.O.N. : ${p.total} (${bought}, ${offered})`;
  return `P.I.O.N. : ${bought || offered}`;
}

// ── Import (best-effort) ──────────────────────────────────────────────────────

let importCounter = 0;
const newId = (profileId: string) => `${profileId}#imp-${importCounter++}`;

export interface TextImportResult {
  doc: ListDocument;
  unresolved: string[];
}

/** Parse un roster texte, résout au mieux par nom ; renvoie le document + les lignes non reconnues. */
export function importText(cat: Catalog, text: string): TextImportResult {
  const unresolved: string[] = [];
  const members: ProfileInstance[] = [];
  let leaderInstanceId = "";
  let factionId = "fangs";
  let name = "Liste importée";
  let format: ListDocument["format"] = "escarmouche";
  let pointsLimit = 300;

  const profByName = (label: string): (typeof cat.profiles)[number] | undefined => {
    const roman = label.match(/\b(I{1,3})\b\s*$/);
    const level = roman ? roman[1].length : undefined; // I→1, II→2, III→3
    const base = norm(label.replace(/\b(I{1,3})\b\s*$/, ""));
    const cands = cat.profiles.filter((p) => norm(p.name) === base);
    return (level != null ? cands.find((p) => p.level === level) : undefined) ?? cands[0];
  };
  const byName = <T extends { name: string }>(list: T[], label: string) =>
    list.find((x) => norm(x.name) === norm(label));

  /** Sorts offerts lus par nom, rattachés à leur offre une fois la figurine entièrement lue. */
  const pendingGranted = new Map<ProfileInstance, string[]>();

  const rawLines = text.split(/\r?\n/);
  let current: ProfileInstance | null = null;
  let currentTop: ProfileInstance | null = null;
  let sawFirst = false;
  let parsedMeta = false;
  let pions: number | undefined;

  for (const raw of rawLines) {
    const line = raw.trim();
    if (line === "") continue;

    // En-tête : 1ʳᵉ ligne = nom.
    if (!sawFirst) {
      name = line;
      sawFirst = true;
      continue;
    }
    // Ligne « méta » : la première après le nom SI elle nomme une faction (sinon c'est une figurine).
    if (!parsedMeta) {
      parsedMeta = true;
      const fac = cat.factions.find((f) => line.toLowerCase().includes(f.name.toLowerCase()));
      if (fac && /ko/i.test(line)) {
        factionId = fac.id;
        if (/bataille/i.test(line)) format = "bataille";
        const pts = line.match(/(\d+)\s*ko/i);
        if (pts) pointsLimit = Number(pts[1]);
        continue;
      }
      // sinon : on ne « consomme » pas la ligne, elle sera traitée comme figurine ci-dessous.
    }

    // P.I.O.N. de la liste : seul le nombre d'achetés compte, les offerts se recalculent.
    if (/^P\.?I\.?O\.?N\.?\s*:/i.test(line)) {
      pions = Number(line.match(/(\d+)\s+achet/i)?.[1] ?? 0) || undefined;
      continue;
    }

    // Détail d'une figurine : « mot-clé · valeur ».
    const detail = line.match(/^(équip\.?|arme|sort offert|sort|grimoire|am[ée]lioration)\s*[·:]\s*(.+)$/i);
    if (detail && current) {
      const kind = norm(detail[1]);
      let val = detail[2].trim();
      if (kind.startsWith("equip") || kind === "arme") {
        const munText = val.match(/\(munitions?:\s*([^)]*)\)/i)?.[1];
        const tag = norm(val.match(/\[([^\]]*)\]\s*$/)?.[1] ?? ""); // "de base" | "retire" | ""
        val = val.replace(/\s*\(munitions?:[^)]*\)\s*/i, "").replace(/\s*\[.*\]\s*$/, "").trim();
        // Exemplaires : « Dose de poison ×3 ». L'équipement de base tient sa quantité de la carte.
        const qty = Number(val.match(/[×x]\s*(\d+)\s*$/)?.[1] ?? 1);
        val = val.replace(/\s*[×x]\s*\d+\s*$/, "").trim();
        const e = byName(cat.equipment, val);
        const isBase =
          tag !== "achete" &&
          e != null &&
          cat.profiles.find((p) => p.id === current!.profileId)?.baseEquipmentIds.includes(e.id);
        if (!e) unresolved.push(raw);
        else if (isBase) {
          // Base explicitement retirée → on la marque comme telle (round-trip du coût).
          if (tag === "retire") current.removedBaseEquipmentIds.push(e.id);
        } else {
          current.addedEquipmentIds.push(e.id);
          if (qty > 1) current.addedEquipmentCounts = { ...current.addedEquipmentCounts, [e.id]: qty };
          // Munitions best-effort : chaque « quantité Libellé » → type + palier correspondant.
          const kindDef = munText ? munitionKindForEquip(cat, e.id) : undefined;
          if (munText && kindDef) {
            const sel: Record<string, number> = {};
            for (const part of munText.split(",")) {
              const mm = part.trim().match(/^(\d+)\s+(.+)$/);
              if (!mm) continue;
              const type = kindDef.types.find((t) => norm(t.label) === norm(mm[2]));
              const ti = type?.quantities.findIndex((q) => q === Number(mm[1])) ?? -1;
              if (type && ti >= 0) sel[type.id] = ti;
            }
            if (Object.keys(sel).length) current.munitions = { ...(current.munitions ?? {}), [e.id]: sel };
          }
        }
      } else if (kind === "grimoire") {
        const g = cat.grimoires.find((x) => norm(x.name) === norm(val) || x.id === norm(val));
        if (g) current.grimoireId = g.id;
        else unresolved.push(raw);
      } else if (kind === "sort offert") {
        // Rattachement différé : l'offre peut venir d'une amélioration, lue plus bas dans le bloc.
        const s = byName(cat.spells, val);
        if (s) pendingGranted.set(current, [...(pendingGranted.get(current) ?? []), s.id]);
        else unresolved.push(raw);
      } else if (kind === "sort") {
        const s = byName(cat.spells, val);
        if (s) current.spellIds.push(s.id);
        else unresolved.push(raw);
      } else {
        const c = byName(cat.specialCards, val);
        if (c) current.specialCardIds = [...(current.specialCardIds ?? []), c.id];
        else unresolved.push(raw);
      }
      continue;
    }

    // Ligne de figurine (top-level « • » ou rattachée « ↳ »).
    const attached = /^↳/.test(line);
    // On coupe sur « - » (format actuel) ou « — » (listes exportées avant, compat conservée).
    const brut = line.replace(/^[•↳*\-\s]+/, "").split(/\s+—\s+|\s+-\s+/)[0].trim();
    // Peuple d'origine entre parenthèses (« Agent sombre II (Khârn) ») : détaché avant la
    // reconnaissance du profil, qui ne connaît que le nom et le niveau.
    const peuple = brut.match(/\s*\(([^)]+)\)\s*$/);
    const label = peuple ? brut.slice(0, peuple.index).trim() : brut;
    const prof = profByName(label);
    if (!prof) {
      unresolved.push(raw);
      current = null;
      continue;
    }
    const origin = peuple
      ? cat.factions.find(
          (f) => (prof.originChoices ?? []).includes(f.id) && norm(f.name) === norm(peuple[1]),
        )?.id
      : undefined;
    if (peuple && !origin) unresolved.push(raw);
    const inst: ProfileInstance = {
      instanceId: newId(prof.id),
      profileId: prof.id,
      ...(origin ? { origin } : {}),
      addedEquipmentIds: [],
      removedBaseEquipmentIds: [],
      spellIds: [],
    };
    members.push(inst);
    current = inst;
    if (attached && currentTop) {
      currentTop.attachedInstanceIds = [...(currentTop.attachedInstanceIds ?? []), inst.instanceId];
    } else {
      currentTop = inst;
      if (/meneur/i.test(line) || leaderInstanceId === "") leaderInstanceId = inst.instanceId;
    }
  }

  // Sorts offerts : la figurine est complète (équipement, améliorations), on peut donc savoir quelles
  // offres elle porte et placer chaque sort dans la première qui l'accepte et qui a encore de la place.
  for (const [inst, spellIds] of pendingGranted) {
    const prof = cat.profiles.find((p) => p.id === inst.profileId);
    if (!prof) continue;
    const grants = spellGrants(cat, prof, inst, new Set(prof.traits));
    const map: Record<string, string[]> = {};
    for (const spellId of spellIds) {
      const grant = grants.find(
        (g) => (map[g.effectId]?.length ?? 0) < g.count && g.choices.some((s) => s.id === spellId),
      );
      if (grant) map[grant.effectId] = [...(map[grant.effectId] ?? []), spellId];
      else unresolved.push(`    sort offert · ${cat.spells.find((s) => s.id === spellId)?.name ?? spellId}`);
    }
    if (Object.keys(map).length) inst.grantedSpellIds = map;
  }

  const now = new Date().toISOString();
  const doc: ListDocument = {
    schemaVersion: "1",
    catalogVersion: cat.version,
    id: newListId(),
    name,
    format,
    pointsLimit,
    createdAt: now,
    updatedAt: now,
    fersDeLance: [{ id: "fdl1", factionId, leaderInstanceId, members }],
    ...(pions ? { pions } : {}),
    snapshot: { totalCost: 0, entries: [] },
  };
  return { doc, unresolved };
}
