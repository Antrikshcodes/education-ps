import { materials } from "./demo";

export function searchMaterials(query: string) {
  const normalized = query.trim().toLowerCase();
  return materials.filter(({ title, course, type }) =>
    [title, course, type].some((value) => value.toLowerCase().includes(normalized)),
  );
}
