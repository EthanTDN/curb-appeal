// Avatar choices for player profiles. Drawings live in src/components/Avatar.tsx; the ids are here
// so the profile rules can check them without importing React.
export const AVATARS = [
  { id: 'hard-hat', label: 'Hard hat' },
  { id: 'palm', label: 'Palm tree' },
  { id: 'trolley', label: 'Trolley' },
  { id: 'taco', label: 'Taco' },
  { id: 'crane', label: 'Tower crane' },
  { id: 'surfboard', label: 'Surfboard' },
  { id: 'bike', label: 'Bicycle' },
  { id: 'dog', label: 'Dog' },
  { id: 'sun', label: 'Sun' },
  { id: 'coffee', label: 'Coffee' },
] as const

export type AvatarId = (typeof AVATARS)[number]['id']

export const avatarLabel = (id: AvatarId) => AVATARS.find((a) => a.id === id)?.label ?? id
