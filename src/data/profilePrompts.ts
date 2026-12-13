// Prompts for the player's own dating profile. Players pick answers from these lists (no free
// text), so profiles never need moderating. `topic` finishes the sentences
// "<building> liked your answer about ___" on the match screen, and "Loves your answer about ___"
// and "Winces at your answer about ___" on a building's full profile.
// Same voice as CONTENT-GUIDE.md: affectionate, nerdy about buildings, never mean about people.

export interface ProfileAnswer {
  id: string
  text: string
  topic: string
}

export interface ProfilePrompt {
  id: string
  question: string
  answers: ProfileAnswer[]
}

export const PROFILE_PROMPTS: ProfilePrompt[] = [
  {
    id: 'ideal-neighborhood',
    question: 'My ideal neighborhood…',
    answers: [
      { id: 'walk-everywhere', text: 'Walk to coffee, walk to tacos, walk to everything', topic: 'walking to tacos' },
      { id: 'jacaranda-streets', text: 'Quiet streets under the jacarandas', topic: 'jacaranda streets' },
      { id: 'trolley-line', text: 'Right on the trolley line', topic: 'the trolley' },
      { id: 'where-the-cranes-are', text: 'Wherever the cranes are', topic: 'construction cranes' },
      { id: 'ocean-breeze', text: 'Ocean breeze, whatever the rent', topic: 'the ocean breeze' },
      { id: 'up-high', text: 'Downtown, as high up as possible', topic: 'living up high' },
    ],
  },
  {
    id: 'dealbreaker',
    question: 'Dealbreaker…',
    answers: [
      { id: 'blank-walls', text: 'A blank wall facing the street', topic: 'blank walls' },
      { id: 'parking-podium', text: 'Five floors of parking podium', topic: 'parking podiums' },
      { id: 'no-retail', text: 'No ground-floor retail', topic: 'ground-floor retail' },
      { id: 'all-beige', text: 'Beige. Just beige.', topic: 'beige' },
      { id: 'slow-approvals', text: 'A ten-year approval process', topic: 'approval timelines' },
      { id: 'no-bike-parking', text: 'Nowhere to lock my bike', topic: 'bike parking' },
    ],
  },
  {
    id: 'love-language',
    question: 'My love language…',
    answers: [
      { id: 'retail', text: 'Ground-floor retail', topic: 'ground-floor retail' },
      { id: 'bike-lanes', text: 'Protected bike lanes', topic: 'bike lanes' },
      { id: 'rooftop-decks', text: 'Rooftop decks at sunset', topic: 'rooftop decks' },
      { id: 'affordable', text: 'Affordable homes', topic: 'affordable homes' },
      { id: 'good-lobby', text: 'A really good lobby', topic: 'lobbies' },
      { id: 'setbacks', text: 'A tasteful upper-floor setback', topic: 'setbacks' },
    ],
  },
  {
    id: 'looking-for-someone',
    question: 'Looking for someone who…',
    answers: [
      { id: 'strong-foundation', text: 'Has a strong foundation', topic: 'strong foundations' },
      { id: 'not-afraid-of-height', text: 'Isn’t afraid of a little height', topic: 'height' },
      { id: 'brings-block-together', text: 'Brings the whole block together', topic: 'bringing the block together' },
      { id: 'good-bones', text: 'Has good bones and great light', topic: 'good bones' },
      { id: 'public-comment', text: 'Can survive a public comment period', topic: 'public comment' },
      { id: 'mixes-it-up', text: 'Mixes it up: homes over shops', topic: 'mixed use' },
    ],
  },
  {
    id: 'perfect-sunday',
    question: 'My perfect Sunday…',
    answers: [
      { id: 'farmers-market', text: 'Farmers market, then a long walk', topic: 'farmers markets' },
      { id: 'crane-watching', text: 'Watching a crane lift a steel beam', topic: 'crane watching' },
      { id: 'council-minutes', text: 'Reading old city council minutes', topic: 'council minutes' },
      { id: 'beach-burrito-nap', text: 'Beach, burrito, nap', topic: 'burritos' },
      { id: 'open-houses', text: 'Touring open houses just for fun', topic: 'open houses' },
      { id: 'bayfront-ride', text: 'Biking the whole bayfront', topic: 'the bayfront' },
    ],
  },
  {
    id: 'way-to-my-heart',
    question: 'The way to my heart…',
    answers: [
      { id: 'big-windows', text: 'Big windows and lots of light', topic: 'natural light' },
      { id: 'murals', text: 'A mural on the side', topic: 'murals' },
      { id: 'courtyard', text: 'A courtyard with a fountain', topic: 'courtyards' },
      { id: 'historic-details', text: 'Original historic details', topic: 'historic details' },
      { id: 'solar-roof', text: 'Solar panels on the roof', topic: 'solar panels' },
      { id: 'pet-friendly', text: 'Pet friendly, dog run included', topic: 'dogs' },
    ],
  },
]

export const PROFILE_PROMPT_COUNT = 3

export function findPrompt(id: string): ProfilePrompt | undefined {
  return PROFILE_PROMPTS.find((p) => p.id === id)
}

export function findAnswer(promptId: string, answerId: string): ProfileAnswer | undefined {
  return findPrompt(promptId)?.answers.find((a) => a.id === answerId)
}
