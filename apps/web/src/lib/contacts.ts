/** Contacts and @handle pins, on this device (IndexedDB). Pins detect a handle whose address changed. */
import { createStore, get, set } from 'idb-keyval'

export interface Contact {
  name: string
  address: string
  addedAt: string
}

// Its own database: idb-keyval opens one store per database, so a second store name in 'kannuki' would never exist.
const store = () => createStore('kannuki-contacts', 'kv')

export async function listContacts(): Promise<Contact[]> {
  return (await get<Contact[]>('contacts', store())) ?? []
}

export async function saveContact(c: Omit<Contact, 'addedAt'>): Promise<void> {
  const all = await listContacts()
  const next = [...all.filter((x) => x.address !== c.address), { ...c, addedAt: new Date().toISOString() }]
  await set('contacts', next, store())
}

export async function removeContact(address: string): Promise<void> {
  await set(
    'contacts',
    (await listContacts()).filter((c) => c.address !== address),
    store(),
  )
}

/** Trust on first use: the address a handle had the first time it was paid from this device. */
export async function handlePin(handle: string): Promise<string | undefined> {
  return get<string>(`pin:${handle}`, store())
}

export async function pinHandle(handle: string, qor1: string): Promise<void> {
  await set(`pin:${handle}`, qor1, store())
}
