import type { ContactsResponse } from "../types";

export async function fetchContacts(pdbId: string, ligand?: string): Promise<ContactsResponse> {
  const params = new URLSearchParams({ pdb: pdbId.toLowerCase() });
  if (ligand) params.set("ligand", ligand);
  const res = await fetch(`/api/contacts?${params.toString()}`);
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`Backend returned ${res.status}: ${txt || res.statusText}`);
  }
  return (await res.json()) as ContactsResponse;
}
