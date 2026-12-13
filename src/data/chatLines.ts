// What a matched building says in its chat, and the replies the player can pick. The player never
// types: they tap one of three replies, so there is nothing to moderate.
//
// A chat has three rounds. Each round the building asks something, the player picks a reply, and
// the building answers it. After the third round the building signs off. Which version of each
// round a building uses is picked from its id (src/game/chat.ts), so it always says the same thing.
//
// Rules (CONTENT-GUIDE.md, "Chat lines"):
// - The building talks about its feelings. It never states a fact about itself, except in the
//   versions with a `need`, which are only used when the building's data really has that trait.
// - {neighborhood} is replaced with the building's neighborhood. Nothing else is filled in.
// - Affectionate, nothing about real people or businesses. Asks and answers at most 120
//   characters, replies at most 40 (they are buttons).
import type { Extra, Height } from '../game/profile'
import type { LandUse, Status } from './schema'

export interface ChatReply {
  /** What the player says (a button). */
  text: string
  /** What the building says back. */
  answer: string
}

/** Only for buildings whose data has this trait. Every field given must hold. */
export interface ChatNeed {
  statuses?: Status[]
  /** Not for these land uses (a park has no lobby). */
  notLandUses?: LandUse[]
  extra?: Extra
  height?: Height
}

export interface ChatRound {
  ask: string
  replies: [ChatReply, ChatReply, ChatReply]
  need?: ChatNeed
}

const NOT_A_PARK: ChatNeed = { notLandUses: ['park'] }

/** Round 1: the building's first message, sent the moment you match. */
export const OPENERS: ChatRound[] = [
  {
    ask: 'So… was it the floor plan or the curb appeal?',
    need: NOT_A_PARK,
    replies: [
      { text: 'Definitely the curb appeal.', answer: 'I’ve been working on it. Thank you for noticing.' },
      { text: 'Your floor plan had me at hello.', answer: 'Most people never look past the lobby. I like you already.' },
      { text: 'Honestly? Your bio.', answer: 'I rewrote that bio more times than a zoning code.' },
    ],
  },
  {
    ask: 'Do you come to {neighborhood} often?',
    replies: [
      { text: 'Every chance I get.', answer: 'Then we’re practically neighbors already.' },
      { text: 'I will now.', answer: 'Smooth. I’ll let the neighborhood know to expect you.' },
      { text: 'Is that your best line?', answer: 'It’s my only line. I’m a building, not a poet.' },
    ],
  },
  {
    ask: 'Okay, I’ll go first: what made you swipe right?',
    replies: [
      { text: 'You looked approachable.', answer: 'That’s the nicest thing anyone has called me. I’m keeping it.' },
      { text: 'I’m a sucker for a good elevation.', answer: 'An architecture pun in the first message. Be still my heart.' },
      { text: 'My thumb slipped.', answer: 'Then your thumb has excellent taste.' },
    ],
  },
  {
    ask: 'Full disclosure: I’m still just a proposal. Is that a dealbreaker?',
    need: { statuses: ['proposed'] },
    replies: [
      { text: 'I love a building with potential.', answer: 'Finally, someone who looks past the renderings.' },
      { text: 'I’ll wait for you.', answer: 'Have you seen how long a review can take? That’s very sweet.' },
      { text: 'Depends. How’s your paperwork?', answer: 'Thick. Very thick. Ask me again in a few months.' },
    ],
  },
  {
    ask: 'Good news: I just got approved. You’re the first person I’ve told.',
    need: { statuses: ['approved'] },
    replies: [
      { text: 'Congratulations!', answer: 'Thank you! I’d hug you, but I don’t have arms. Or walls yet.' },
      { text: 'Was it unanimous?', answer: 'I don’t kiss and tell about vote counts.' },
      { text: 'So when can I see you?', answer: 'As soon as the cranes show up. I’ll text you.' },
    ],
  },
  {
    ask: 'Excuse the scaffolding. I wasn’t expecting anyone to swipe right this early.',
    need: { statuses: ['under-construction'] },
    replies: [
      { text: 'I like a work in progress.', answer: 'Good, because I’m going to be one for a little while.' },
      { text: 'The hard hat look works on you.', answer: 'Stop it. High-vis is very in this season.' },
      { text: 'When’s the big reveal?', answer: 'When it’s done. I’ve learned not to promise dates.' },
    ],
  },
  {
    ask: 'I don’t usually do this. Most people just walk right past me.',
    need: { statuses: ['complete'], notLandUses: ['park'] },
    replies: [
      { text: 'Their loss.', answer: 'Okay, that was smooth. Did you practice that?' },
      { text: 'I always look up.', answer: 'Someone who looks up. Where have you been all my life?' },
      { text: 'I walked past you twice first.', answer: 'Third time’s the charm. I’m glad you stopped.' },
    ],
  },
]

/** Round 2: getting to know you. */
export const GETTING_TO_KNOW: ChatRound[] = [
  {
    ask: 'Important question. What’s your idea of a perfect first date?',
    replies: [
      { text: 'A walk along the trolley line.', answer: 'Romantic. Nothing says commitment like a frequent transit route.' },
      { text: 'Watching cranes at sunset.', answer: 'Stop. You’re going to make me fall for you, and structurally that would be bad.' },
      { text: 'Reading a council agenda together.', answer: 'Finally, someone who gets me. Bring snacks, it’s a long agenda.' },
    ],
  },
  {
    ask: 'Be honest: are you a morning person or a night person?',
    replies: [
      { text: 'Morning. Golden hour light.', answer: 'Same. I look my best when the light hits me just right.' },
      { text: 'Night. City lights.', answer: 'Same. Everything looks more romantic after dark, even parking lots.' },
      { text: 'Whenever the coffee kicks in.', answer: 'Relatable. Some of my favorite people are baristas.' },
    ],
  },
  {
    ask: 'What’s something you look for that most people don’t?',
    replies: [
      { text: 'Ground-floor retail done right.', answer: 'You have high standards. I respect that.' },
      { text: 'Somewhere to belong.', answer: 'That might be the sweetest thing anyone has said to a building.' },
      { text: 'Shade. So much shade.', answer: 'San Diego sun is no joke. I’ll see what I can do.' },
    ],
  },
  {
    ask: 'Quick: bike, bus, trolley or car?',
    replies: [
      { text: 'Bike, every time.', answer: 'A cyclist. My heart just did a little loop.' },
      { text: 'Whichever comes first.', answer: 'A transit romantic. We’re going to get along.' },
      { text: 'Car, but I feel bad about it.', answer: 'Honesty. I like that. We can work on it together.' },
    ],
  },
  {
    ask: 'I should warn you: I come with a lot of neighbors.',
    need: { extra: 'lots-of-homes' },
    replies: [
      { text: 'The more the merrier.', answer: 'You’d fit right in.' },
      { text: 'As long as they’re quiet.', answer: 'I can’t promise quiet. I can promise character.' },
      { text: 'I love a good block party.', answer: 'Then you’re going to love this block.' },
    ],
  },
  {
    ask: 'Something you should know: I’m really proud of my affordable homes.',
    need: { extra: 'affordable-homes' },
    replies: [
      { text: 'As you should be.', answer: 'You get it. Some days that’s my favorite thing about me.' },
      { text: 'That’s a green flag.', answer: 'Write that down. I want it on my profile.' },
      { text: 'Tell me more.', answer: 'It’s simple: homes people can actually afford. I’ll never get tired of saying that.' },
    ],
  },
]

/** Round 3: where is this going? */
export const CLOSERS: ChatRound[] = [
  {
    ask: 'So… can I see you again tomorrow?',
    replies: [
      { text: 'I’ll be back, for sure.', answer: 'I’ll be right here. Buildings are very good at staying put.' },
      { text: 'Only if you promise not to change.', answer: 'I can’t promise that. Cities change, and so do we.' },
      { text: 'Let’s take it slow.', answer: 'Slow is my speed. Have you seen a permit timeline?' },
    ],
  },
  {
    ask: 'This is going really well. What are we, exactly?',
    replies: [
      { text: 'Portfolio official.', answer: 'Portfolio official. I’m telling the whole block.' },
      { text: 'Friends with zoning benefits.', answer: 'I’m going to pretend I didn’t hear that. But I’m laughing.' },
      { text: 'Let’s not put a label on it.', answer: 'Fine by me. I’ve had enough labels from the zoning code.' },
    ],
  },
  {
    ask: 'Can I ask you something personal? What do you love about San Diego?',
    replies: [
      { text: 'The neighborhoods.', answer: 'Every one has its own personality. Like buildings.' },
      { text: 'The weather, obviously.', answer: 'Seventy-two and sunny. We’re very lucky, you and I.' },
      { text: 'Watching it grow.', answer: 'Me too. Thanks for growing with it.' },
    ],
  },
  {
    ask: 'I have to ask: am I too tall for you?',
    need: { height: 'high' },
    replies: [
      { text: 'There’s no such thing.', answer: 'Good answer. I was getting nervous.' },
      { text: 'I like looking up to someone.', answer: 'And I like being looked up to. This works.' },
      { text: 'Do you have an elevator?', answer: 'I’m not answering that on a first date.' },
    ],
  },
]

/** The building's last message, after the third round. */
export const SIGN_OFFS = [
  'Okay, I have to go. Talk soon?',
  'Swipe safe out there. Not everyone has my curb appeal.',
  'This was fun. I’ll be thinking about you all week.',
  'I’m saving this chat. Don’t be a stranger.',
]

/** The rounds, in order. */
export const ROUNDS = [OPENERS, GETTING_TO_KNOW, CLOSERS]
