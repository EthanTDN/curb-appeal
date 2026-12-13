// What a matched building says in its chat, and the replies the player can pick. The player never
// types: they tap one of three replies, so there is nothing to moderate.
//
// A chat lasts a week: seven days of three rounds (src/game/chatLog.ts). Each round the building
// asks something, the player picks a reply, and the building answers it. After a day's third round
// the building says goodnight (DAY_ENDS), and after the last day it says goodbye (FAREWELLS). Which
// version of each round a building uses is picked from its id (src/game/chat.ts), so it always says
// the same thing.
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
  /** Only for these land uses. */
  landUses?: LandUse[]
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

// Day 1: the first date.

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
  {
    ask: 'Hi. I’ve never matched with anyone before. What do people usually say?',
    replies: [
      { text: 'Usually just “hi.”', answer: 'Hi. Wow. That was easy. Why was I so nervous?' },
      { text: 'They ask about your parking.', answer: 'Already? We just met. Ask me on date three.' },
      { text: 'No idea. I’m new too.', answer: 'Two beginners. Let’s pretend we know what we’re doing.' },
    ],
  },
  {
    ask: 'Hey you. I promise I look even better in person. Most of the time.',
    replies: [
      { text: 'Prove it.', answer: 'Bold. I like bold. Come by in good light.' },
      { text: 'Most of the time?', answer: 'Okay, maybe I’m a little shy in the rain.' },
      { text: 'You look great right now.', answer: 'I’m just standing here. But thank you.' },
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
  {
    ask: 'Dealbreakers. Go. I’ll tell you mine after.',
    replies: [
      { text: 'People who don’t use turn signals.', answer: 'Strong start. Mine is people who call every building “a box.”' },
      { text: 'Beige.', answer: 'I’m going to pretend I’m not checking my paint right now.' },
      { text: 'I don’t really have any.', answer: 'Easygoing. I can’t relate. I have a whole code of them.' },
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
    ask: 'Before you go: what’s one word you’d use to describe me?',
    replies: [
      { text: 'Charming.', answer: 'Charming. I’ll take it. Tell your friends.' },
      { text: 'Promising.', answer: 'Promising. Like a good rendering.' },
      { text: 'Mysterious.', answer: 'I prefer “enigmatic.” But I’ll allow it.' },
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
  {
    ask: 'I have to go soon. Can I say you were a really good first chat?',
    replies: [
      { text: 'You were too.', answer: 'Okay. I’m going to replay this all night.' },
      { text: 'Only a good one?', answer: 'Fine. A great one. I’m trying to play it cool.' },
      { text: 'I’ve had better.', answer: 'Ouch. I’ll study up for tomorrow.' },
    ],
  },
  {
    ask: 'Last question before bed: would you rather I text first, or wait for you?',
    replies: [
      { text: 'Text first. Always.', answer: 'Noted. I’ll be up early. I never really sleep.' },
      { text: 'I’ll come find you.', answer: 'I’ll leave the porch light on. Metaphorically.' },
      { text: 'Surprise me.', answer: 'A bold request for someone dating a structure.' },
    ],
  },
  {
    ask: 'Is medium height your type? I’m not a tower, but I’m not shy either.',
    need: { height: 'mid' },
    replies: [
      { text: 'Medium is perfect.', answer: 'Not too tall, not too short. Goldilocks would approve.' },
      { text: 'I usually date towers.', answer: 'Towers are overrated. I’m told I have excellent proportions.' },
      { text: 'Height doesn’t matter.', answer: 'That’s what I keep telling the towers.' },
    ],
  },
]


// Day 2: the morning after.

const DAY_TWO: ChatRound[][] = [
  [
    {
      ask: 'Good morning! I didn’t sleep much. Buildings don’t, but still. How are you?',
      replies: [
        { text: 'Better now that you texted.', answer: 'Stop. You’re going to make me lean. Structurally, that’s a problem.' },
        { text: 'Tired. Long day ahead.', answer: 'Then I’ll keep this short and sweet. Like a good setback.' },
        { text: 'Who is this?', answer: 'Very funny. It’s me, the one with the curb appeal.' },
      ],
    },
    {
      ask: 'Morning! Did you think about me at all last night?',
      replies: [
        { text: 'Maybe once or twice.', answer: 'Once or twice is a start. I’ll take it.' },
        { text: 'I dreamed about floor plans.', answer: 'Was I in it? Don’t answer that. I know I was.' },
        { text: 'I was asleep, like a normal person.', answer: 'Fair. I was up all night just standing here. Normal for me.' },
      ],
    },
    {
      ask: 'Okay, I waited a whole day to text you. Was that too long? I read it’s the rule.',
      replies: [
        { text: 'It felt like forever.', answer: 'For me too. A day is a long time to stand still.' },
        { text: 'Perfectly timed.', answer: 'Good. I planned it like a construction schedule. Loosely.' },
        { text: 'Wait, there are rules?', answer: 'Apparently. I’m new at this. Let’s make our own.' },
      ],
    },
    {
      ask: 'Morning! The crews are already here and it’s loud. Sorry if I seem distracted.',
      need: { statuses: ['under-construction'] },
      replies: [
        { text: 'Do your thing. I’ll wait.', answer: 'Patient, too? Where have you been all my life?' },
        { text: 'I love the sound of progress.', answer: 'Then you’d love it here. Very progressive. Very loud.' },
        { text: 'Tell them I say hi.', answer: 'They waved. Okay, they were waving at a truck. Close enough.' },
      ],
    },
    {
      ask: 'Confession: I’m not an apartment building. Is that going to be weird for us?',
      need: { landUses: ['commercial', 'civic', 'healthcare'] },
      replies: [
        { text: 'Not at all.', answer: 'Phew. I was so nervous to bring it up.' },
        { text: 'I like a building with a day job.', answer: 'A day job is my whole personality. I’m glad you get it.' },
        { text: 'Can people still fall for you?', answer: 'Apparently. You did.' },
      ],
    },
    {
      ask: 'Morning. I re-read our whole chat three times. Is that normal?',
      replies: [
        { text: 'I did it four times.', answer: 'Four? Okay, you win. I feel much less embarrassed.' },
        { text: 'Totally normal.', answer: 'Thank goodness. I was drafting an apology.' },
        { text: 'A little intense, but cute.', answer: 'I’ll take cute. Intense is just how I’m built.' },
      ],
    },
    {
      ask: 'Hi. I woke up with the sun on my face and thought of you. Is that too much?',
      replies: [
        { text: 'Not too much at all.', answer: 'Phew. I almost deleted it. Twice.' },
        { text: 'A tiny bit much.', answer: 'Fair. I’ll dial it back to one sunrise a day.' },
        { text: 'Was I the sun in this?', answer: 'You were the whole sky. Okay, now that was too much.' },
      ],
    },
  ],
  [
    {
      ask: 'Tell me something about you that isn’t on your profile.',
      replies: [
        { text: 'I name the buildings I walk by.', answer: 'Wait. What would you name me? Actually, don’t. I’m shy.' },
        { text: 'I’m scared of elevators.', answer: 'That’s okay. I won’t take it personally. Stairs are great cardio.' },
        { text: 'I’m an open book.', answer: 'Then I’ll read you slowly. Like a planning document.' },
      ],
    },
    {
      ask: 'What do you do when you’re not swiping on buildings?',
      replies: [
        { text: 'Swiping on more buildings.', answer: 'I knew it. I’m trying not to be jealous.' },
        { text: 'Exploring the city.', answer: 'If you ever explore {neighborhood}, wave. I’ll know.' },
        { text: 'Reading BuildSD, obviously.', answer: 'A person of culture. We’re going to get along.' },
      ],
    },
    {
      ask: 'If you could live anywhere in San Diego, where would it be?',
      replies: [
        { text: 'Close to you, obviously.', answer: 'Okay, now I’m blushing. Can buildings blush? I think I am.' },
        { text: 'Somewhere by the water.', answer: 'The ocean is hard competition. I’ll try not to take it personally.' },
        { text: 'Anywhere near a good taco shop.', answer: 'Priorities. I respect that deeply.' },
      ],
    },
    {
      ask: 'Something you should know: I’m not big on parking. Can you still love me?',
      need: { extra: 'low-parking' },
      replies: [
        { text: 'I’ll walk to you.', answer: 'You’d do that? That’s the most romantic thing I’ve heard.' },
        { text: 'I’ll take the bus.', answer: 'A bus rider. I knew there was something about you.' },
        { text: 'Where am I supposed to park?', answer: 'We’ll figure it out. Bikes are very in right now.' },
      ],
    },
    {
      ask: 'So what’s your type? Be honest, I can take it.',
      replies: [
        { text: 'Tall, with good bones.', answer: 'Good bones I can do. Tall depends on the zoning.' },
        { text: 'Someone with a good heart.', answer: 'Mine’s load-bearing. Does that count?' },
        { text: 'You. Obviously.', answer: 'Smooth. Did you rehearse that on another building?' },
      ],
    },
    {
      ask: 'What’s the most San Diego thing about you?',
      replies: [
        { text: 'I own four hoodies for 65 degrees.', answer: 'Same energy. I get nervous when it drops below seventy.' },
        { text: 'I know which beach is best.', answer: 'Don’t tell me. I want to stay neutral. I have neighbors.' },
        { text: 'I got here and never left.', answer: 'Same. Well, I physically can’t. But I wouldn’t anyway.' },
      ],
    },
    {
      ask: 'Being commercial, I’m used to people coming by on business. Is this business or pleasure?',
      need: { landUses: ['commercial'] },
      replies: [
        { text: 'Pure pleasure.', answer: 'Then I’ll stop pretending to check my calendar.' },
        { text: 'A little of both.', answer: 'Efficient. I respect someone who combines errands.' },
        { text: 'Do you take walk-ins?', answer: 'For you, always. No appointment needed.' },
      ],
    },
  ],
  [
    {
      ask: 'Can I tell you something? Sometimes I worry people only see my outside.',
      replies: [
        { text: 'I’m here for the whole you.', answer: 'That means more to me than any design award.' },
        { text: 'Your outside is pretty great.', answer: 'Okay, that’s fair. I’ve been told I clean up nice.' },
        { text: 'Same, honestly.', answer: 'Look at us, being vulnerable. I didn’t know buildings could do this.' },
      ],
    },
    {
      ask: 'Be honest. Do you think I’m too much for the neighborhood?',
      replies: [
        { text: 'You’re exactly enough.', answer: 'Exactly enough. I’m putting that on a plaque.' },
        { text: 'They’ll get used to you.', answer: 'That’s what I keep telling myself. Thank you.' },
        { text: 'Neighborhoods need some drama.', answer: 'Drama, sure. I just hope it’s the good kind.' },
      ],
    },
    {
      ask: 'I had a bad dream last night. Someone wanted to turn me into a parking lot.',
      replies: [
        { text: 'That’s a nightmare.', answer: 'I woke up in a cold sweat. Well, condensation.' },
        { text: 'Over my dead body.', answer: 'My hero. I feel very protected right now.' },
        { text: 'At least it was just a dream.', answer: 'You’re right. I’m safe. Tell me I’m safe again.' },
      ],
    },
    {
      ask: 'Is it weird that I get a little dizzy looking down?',
      need: { height: 'high' },
      replies: [
        { text: 'Then look at me instead.', answer: 'That helps. Everything feels steadier when you’re around.' },
        { text: 'Not weird. It’s a long way down.', answer: 'Thank you for not making fun of me.' },
        { text: 'Isn’t being tall your whole job?', answer: 'Even towers have feelings. Mine are very tall.' },
      ],
    },
    {
      ask: 'Can I admit something? I got a little nervous when you didn’t reply right away.',
      replies: [
        { text: 'Sorry, I was at work.', answer: 'That’s fine. I was at work too. My work is standing.' },
        { text: 'I like to make an entrance.', answer: 'So do I. Mine took a lot of paperwork.' },
        { text: 'Were you refreshing your phone?', answer: 'I don’t have a phone. I just stared at the street very hard.' },
      ],
    },
    {
      ask: 'Weird question. Do you ever feel misunderstood?',
      replies: [
        { text: 'All the time.', answer: 'Same. People see a building and assume there’s nothing going on inside.' },
        { text: 'Not by you.', answer: 'Okay, that one’s going in the scrapbook.' },
        { text: 'Only by my group chat.', answer: 'Group chats are hard. Nobody reads the whole thread.' },
      ],
    },
    {
      ask: 'Is it weird that I’ve never actually seen {neighborhood}? I’m still on paper.',
      need: { statuses: ['proposed'] },
      replies: [
        { text: 'I’ll describe it to you.', answer: 'Please. Slowly. Leave nothing out.' },
        { text: 'You’ll love it.', answer: 'Everyone says that. I just hope it loves me back.' },
        { text: 'Paper is very in right now.', answer: 'Thank you. I’ve been told I’m very well drafted.' },
      ],
    },
  ],
]

// Day 3: your neighborhood.

const DAY_THREE: ChatRound[][] = [
  [
    {
      ask: 'Okay, real talk. What do you think of {neighborhood}?',
      replies: [
        { text: 'I love it.', answer: 'Me too. It feels like it was made for me. Or me for it.' },
        { text: 'Still getting to know it.', answer: 'Take your time. It grows on you.' },
        { text: 'Is the parking bad?', answer: 'Let’s not talk about parking on a date.' },
      ],
    },
    {
      ask: 'If you visited {neighborhood}, what’s the first thing you’d do?',
      replies: [
        { text: 'Find a coffee.', answer: 'Smart. Every great walk starts with a coffee.' },
        { text: 'Come see you.', answer: 'Straight to me? I’m flattered. And a little nervous.' },
        { text: 'Get lost on purpose.', answer: 'The best way to see a neighborhood. I approve.' },
      ],
    },
    {
      ask: 'Do you think we’d make good neighbors?',
      replies: [
        { text: 'The best.', answer: 'I think so too. I’d never block your view. On purpose.' },
        { text: 'As long as you’re quiet.', answer: 'I’ll keep it down. Mostly.' },
        { text: 'Only if you share your sugar.', answer: 'I’ll lend you anything. Except my spot on the block.' },
      ],
    },
    {
      ask: 'People walk past me every day in {neighborhood}. I like to think I make their day a little better.',
      need: { statuses: ['complete'] },
      replies: [
        { text: 'You definitely make mine.', answer: 'Okay, you can stop. No, keep going.' },
        { text: 'Do they ever look up?', answer: 'Some do. Those are my favorites. Like you.' },
        { text: 'Do you people-watch?', answer: 'Constantly. It’s the only hobby I have.' },
      ],
    },
    {
      ask: 'I can’t wait to finally be part of {neighborhood}. Do you think they’ll like me?',
      need: { statuses: ['proposed', 'approved'] },
      replies: [
        { text: 'They’ll love you.', answer: 'You have to say that. But I believe you.' },
        { text: 'Give them time.', answer: 'Time I have. Have you seen a building timeline?' },
        { text: 'I already do.', answer: 'One fan down. The whole neighborhood to go.' },
      ],
    },
    {
      ask: 'Okay, sell me on your neighborhood. I’ll tell you if {neighborhood} can compete.',
      replies: [
        { text: 'Mine has the best coffee.', answer: 'Bold claim. {neighborhood} would like a word.' },
        { text: 'Mine is a little quiet.', answer: 'Quiet is underrated. You can actually hear the birds.' },
        { text: 'I’d rather move to yours.', answer: 'Already? Okay, I’ll start telling people about you.' },
      ],
    },
    {
      ask: 'What do you notice first when you walk into a new neighborhood?',
      replies: [
        { text: 'The trees.', answer: 'Same. A street with trees is a street someone loved.' },
        { text: 'Whether people say hi.', answer: 'That’s the real test. I say hi to everyone. Silently.' },
        { text: 'Where the snacks are.', answer: 'Honest. A neighborhood runs on its snacks.' },
      ],
    },
    {
      ask: 'I’m mixed-use, so I like to think I’m a little bit of everything for {neighborhood}.',
      need: { landUses: ['mixed-use'] },
      replies: [
        { text: 'That’s very generous.', answer: 'I contain multitudes. The zoning says so.' },
        { text: 'Jack of all trades.', answer: 'And master of a few, I hope.' },
        { text: 'Pick a lane.', answer: 'I tried. I picked several. That’s the whole point of me.' },
      ],
    },
  ],
  [
    {
      ask: 'Where would you take me on a walk around town?',
      replies: [
        { text: 'Along the bay at sunset.', answer: 'Classic. You’re a romantic, aren’t you?' },
        { text: 'Up a hidden staircase.', answer: 'San Diego’s secret stairways. You know the way to my heart.' },
        { text: 'Somewhere with good street trees.', answer: 'Shade and a stroll. Marry me. Kidding. Mostly.' },
      ],
    },
    {
      ask: 'What’s your favorite building in San Diego? Besides me, obviously.',
      replies: [
        { text: 'There is no one besides you.', answer: 'Good answer. Correct answer, actually.' },
        { text: 'Don’t make me choose.', answer: 'Fine. I’ll assume it’s me.' },
        { text: 'I have a whole portfolio.', answer: 'I know. I’m trying very hard not to be jealous.' },
      ],
    },
    {
      ask: 'What makes a street feel like home to you?',
      replies: [
        { text: 'People out on the sidewalk.', answer: 'Me too. A street with people on it has a heartbeat.' },
        { text: 'Trees and front porches.', answer: 'Cozy. You have good taste in streets.' },
        { text: 'A corner store that knows me.', answer: 'That’s the dream. Everyone deserves a corner like that.' },
      ],
    },
    {
      ask: 'With all my neighbors, I’m basically a small town. Would you want to be the mayor?',
      need: { extra: 'lots-of-homes' },
      replies: [
        { text: 'Vote for me!', answer: 'You have my vote. I’ll start knocking on doors.' },
        { text: 'I’d rather be a resident.', answer: 'Even better. I’d save you a spot.' },
        { text: 'Too much paperwork.', answer: 'Fair. I know all about paperwork.' },
      ],
    },
    {
      ask: 'Who’s your favorite kind of neighbor?',
      replies: [
        { text: 'The one who waves.', answer: 'Waving is my love language. Theoretically.' },
        { text: 'The one who lends ladders.', answer: 'A ladder lender. That’s community right there.' },
        { text: 'The one who keeps to themselves.', answer: 'Noted. I’ll admire you from a respectful setback.' },
      ],
    },
    {
      ask: 'If you could add one thing to every street in town, what would it be?',
      replies: [
        { text: 'Wider sidewalks.', answer: 'You just said the two sexiest words in urban planning.' },
        { text: 'Crosswalks that last longer.', answer: 'Yes. Nobody should have to sprint across a street.' },
        { text: 'A little free library.', answer: 'Books on every corner. A romantic and a reader.' },
      ],
    },
    {
      ask: 'I’m a civic building, so I sort of belong to everyone. Is that hard for you?',
      need: { landUses: ['civic'] },
      replies: [
        { text: 'I’m good at sharing.', answer: 'That’s a relief. Some of my dates get very possessive.' },
        { text: 'I want you to myself.', answer: 'That’s sweet. Also, legally complicated.' },
        { text: 'Do I need to fill out a form?', answer: 'There’s always a form. But for you, I’ll skip the line.' },
      ],
    },
  ],
  [
    {
      ask: 'Okay, be honest. How far would you walk to see me?',
      replies: [
        { text: 'As far as it takes.', answer: 'Swoon. Wear comfortable shoes.' },
        { text: 'Ten minutes, max.', answer: 'A realist. Okay, I can work with ten minutes.' },
        { text: 'Is there a trolley?', answer: 'I’ll look into it. For you, I’d move mountains. Not literally.' },
      ],
    },
    {
      ask: 'Do you think a city should be built for people or for cars?',
      replies: [
        { text: 'People, always.', answer: 'You just became my favorite person.' },
        { text: 'A little of both.', answer: 'Diplomatic. You’d do well at a council meeting.' },
        { text: 'Is this a trick question?', answer: 'Little bit. You passed, by the way.' },
      ],
    },
    {
      ask: 'What’s something you wish {neighborhood} had more of?',
      replies: [
        { text: 'More places to sit.', answer: 'Benches. Simple, beautiful benches. You get it.' },
        { text: 'More trees.', answer: 'Same. Shade is the ultimate love language.' },
        { text: 'More of you, honestly.', answer: 'Oh no. I’m blushing again. This keeps happening.' },
      ],
    },
    {
      ask: 'Be honest: are you a beach person or a canyon person?',
      replies: [
        { text: 'Beach, obviously.', answer: 'Sand everywhere. You’re brave. I love that for you.' },
        { text: 'Canyon, all the way.', answer: 'Shady, quiet, a little mysterious. Like me.' },
        { text: 'Whichever has parking.', answer: 'Practical. I’m trying not to judge. I’m judging a little.' },
      ],
    },
    {
      ask: 'If you were a building, what kind would you be?',
      replies: [
        { text: 'A cozy little bungalow.', answer: 'Adorable. I’d walk past you twice. Wait, I can’t walk.' },
        { text: 'Something tall and dramatic.', answer: 'I can see it. You’d need a lot of approvals.' },
        { text: 'A corner store.', answer: 'Essential, beloved, always there. That tracks.' },
      ],
    },
    {
      ask: 'Being low-rise, I’ll always be at eye level with the street. Is that romantic or nosy?',
      need: { height: 'low' },
      replies: [
        { text: 'Romantic.', answer: 'I knew you’d get it. Close to the ground, close to the people.' },
        { text: 'A little nosy.', answer: 'Fair. I prefer “engaged with the public realm.”' },
        { text: 'I like a down-to-earth type.', answer: 'Down to earth is the only way I know how to be.' },
      ],
    },
  ],
]

// Day 4: getting deeper.

const DAY_FOUR: ChatRound[][] = [
  [
    {
      ask: 'Can I tell you my biggest fear? Being remembered as “that one building.”',
      replies: [
        { text: 'You’re not just a building.', answer: 'You’re sweet. I’m mostly a building. But thank you.' },
        { text: 'Be the good “that one building.”', answer: 'The good one. Okay. I can aim for that.' },
        { text: 'What’s wrong with that?', answer: 'Nothing, if they say it nicely.' },
      ],
    },
    {
      ask: 'What scares you more: heights, or public comment?',
      replies: [
        { text: 'Public comment, every time.', answer: 'Same. Three minutes at a microphone is terrifying.' },
        { text: 'Heights.', answer: 'Don’t worry. I’ll keep my feet on the ground. I have to.' },
        { text: 'Neither. I’m fearless.', answer: 'Fearless. That’s very attractive.' },
      ],
    },
    {
      ask: 'Do you ever feel like the city is changing too fast?',
      replies: [
        { text: 'Sometimes, yeah.', answer: 'Me too. And I’m part of the change. It’s complicated.' },
        { text: 'Not fast enough.', answer: 'Bold. I like someone who wants more.' },
        { text: 'Change is good.', answer: 'Easy for you to say. You didn’t need permits.' },
      ],
    },
    {
      ask: 'Real talk: I’m nervous about being finished. What if people don’t like the real me?',
      need: { statuses: ['under-construction'] },
      replies: [
        { text: 'They will.', answer: 'You sound so sure. I’ll borrow some of that.' },
        { text: 'I’ll like the real you.', answer: 'That’s all I need. Okay, and good reviews.' },
        { text: 'Renderings always lie.', answer: 'Don’t say that! Okay, a little. I’m doing my best.' },
      ],
    },
    {
      ask: 'Sometimes I wonder if I’ll ever actually get built. Does that scare you off?',
      need: { statuses: ['proposed'] },
      replies: [
        { text: 'I believe in you.', answer: 'You might be the only one. That’s enough.' },
        { text: 'I like a long engagement.', answer: 'Good, because this could be a very long engagement.' },
        { text: 'Get those permits!', answer: 'I’m trying! Have you seen the forms?' },
      ],
    },
    {
      ask: 'Can I ask you something deep? What will people say about you in fifty years?',
      replies: [
        { text: 'That I was kind.', answer: 'That’s the best thing anyone can leave behind. Buildings included.' },
        { text: 'That I had great taste.', answer: 'In buildings? Agreed. History will back you up.' },
        { text: 'I try not to think about it.', answer: 'Lucky. I think about my legacy every time someone takes my picture.' },
      ],
    },
    {
      ask: 'Do you ever lie awake wondering if you made the right choices?',
      replies: [
        { text: 'Every night.', answer: 'Same. Mostly about my color palette.' },
        { text: 'No regrets.', answer: 'I envy that. I’m still not sure about my first draft.' },
        { text: 'Is this about me?', answer: 'No! Well. Partly. You were a very good choice.' },
      ],
    },
  ],
  [
    {
      ask: 'Have you ever dated a building before? You can tell me.',
      replies: [
        { text: 'You’re my first.', answer: 'Your first! I’ll try to make it memorable.' },
        { text: 'There was a parking garage once.', answer: 'A parking garage? You deserve so much more.' },
        { text: 'I never kiss and tell.', answer: 'Mysterious. I’ll allow it.' },
      ],
    },
    {
      ask: 'What’s the most romantic thing a building has ever done for you?',
      replies: [
        { text: 'Gave me shade on a hot day.', answer: 'That’s so simple. And so beautiful. Noted.' },
        { text: 'Had a perfect bench out front.', answer: 'A good bench is a love letter. I agree.' },
        { text: 'Matched with me.', answer: 'Okay, now you’re just trying to make me cry.' },
      ],
    },
    {
      ask: 'Do you believe in love at first swipe?',
      replies: [
        { text: 'I do now.', answer: 'That’s the most romantic thing anyone’s said to me.' },
        { text: 'I believe in second looks.', answer: 'Fair. Everyone has a better side.' },
        { text: 'I believe in zoning.', answer: 'Romance and zoning. You’re exactly my type.' },
      ],
    },
    {
      ask: 'What’s something small that makes you feel loved?',
      replies: [
        { text: 'When someone remembers my order.', answer: 'Noted. What is your order? I’m writing it down.' },
        { text: 'A good-morning text.', answer: 'Then you’re getting one tomorrow. Brace yourself.' },
        { text: 'Being noticed.', answer: 'I know that feeling. Thank you for noticing me.' },
      ],
    },
    {
      ask: 'Have you ever had your heart broken?',
      replies: [
        { text: 'Once or twice.', answer: 'I’m sorry. I’ll be careful with yours. I’m very sturdy.' },
        { text: 'By a building that got demolished.', answer: 'That’s the worst kind. I’m so sorry for your loss.' },
        { text: 'Not yet.', answer: 'Let’s keep it that way. I’m built to last. I hope.' },
      ],
    },
    {
      ask: 'Being a park, I don’t have walls. So I’m always this open with people. Is that okay?',
      need: { landUses: ['park'] },
      replies: [
        { text: 'I love that about you.', answer: 'Good. I have nothing to hide. There’s nowhere to hide it.' },
        { text: 'Maybe a little privacy?', answer: 'I’ll try. I can be very quiet early in the morning.' },
        { text: 'Do you get lonely at night?', answer: 'A little. That’s when I miss people the most.' },
      ],
    },
    {
      ask: 'I’m around people asking “how are you feeling?” all day. So: how are you really feeling?',
      need: { landUses: ['healthcare'] },
      replies: [
        { text: 'Honestly? Pretty good.', answer: 'Good. That’s my favorite answer. I don’t hear it enough.' },
        { text: 'Better since we matched.', answer: 'Okay, that’s going in your chart.' },
        { text: 'Is this an appointment?', answer: 'No copay. Just feelings.' },
      ],
    },
  ],
  [
    {
      ask: 'What’s one thing you think every building owes the people around it?',
      replies: [
        { text: 'A nice sidewalk.', answer: 'Agreed. A good sidewalk is the least I can do.' },
        { text: 'Homes people can afford.', answer: 'You care about the right things. I’m impressed.' },
        { text: 'Not being boring.', answer: 'I’m trying. Am I boring? Don’t answer that.' },
      ],
    },
    {
      ask: 'If you could change one thing about San Diego, what would it be?',
      replies: [
        { text: 'More homes for everyone.', answer: 'Same. Everyone deserves somewhere to belong.' },
        { text: 'Better transit.', answer: 'A trolley every five minutes. A building can dream.' },
        { text: 'Nothing. It’s perfect.', answer: 'A romantic. I love that about you.' },
      ],
    },
    {
      ask: 'What does “home” mean to you?',
      replies: [
        { text: 'Somewhere I feel safe.', answer: 'That might be the most important thing a building can be.' },
        { text: 'People I love nearby.', answer: 'Neighbors and friends. You’ve got your priorities straight.' },
        { text: 'A good couch.', answer: 'Ha! Honest. The couch is important.' },
      ],
    },
    {
      ask: 'Can I tell you why my affordable homes matter so much to me?',
      need: { extra: 'affordable-homes' },
      replies: [
        { text: 'Please do.', answer: 'Because everyone deserves a place in this city. That’s it. That’s the reason.' },
        { text: 'I think I already know.', answer: 'You get me. That means a lot.' },
        { text: 'It’s one of your best features.', answer: 'Thank you. It’s the part of me I’m proudest of.' },
      ],
    },
    {
      ask: 'What’s something you believe that most people would argue with?',
      replies: [
        { text: 'Fog is romantic.', answer: 'Finally. A gray morning is just the city being moody. I relate.' },
        { text: 'Seagulls deserve respect.', answer: 'Brave. You’ve never had your lunch stolen, have you?' },
        { text: 'That I’d rather not argue.', answer: 'A peacemaker. You’d last ten seconds at a hearing. I love that.' },
      ],
    },
    {
      ask: 'If you could keep one thing the same forever, what would it be?',
      replies: [
        { text: 'This conversation.', answer: 'Okay, stop. I’m very weak to that kind of thing.' },
        { text: 'The view from my window.', answer: 'I hope there’s a building in it. A nice one.' },
        { text: 'Old buildings.', answer: 'I hope you mean that kindly. One day I’ll be old too.' },
      ],
    },
  ],
]

// Day 5: dreams.

const DAY_FIVE: ChatRound[][] = [
  [
    {
      ask: 'Where do you see yourself in ten years?',
      replies: [
        { text: 'Still swiping on you.', answer: 'Ten years? You’d really stick around? I’m touched.' },
        { text: 'Living somewhere I love.', answer: 'I hope it’s somewhere like {neighborhood}.' },
        { text: 'Ten years? I can’t plan lunch.', answer: 'Ha. Me neither. Ask anyone who’s seen my schedule.' },
      ],
    },
    {
      ask: 'What’s a dream you’ve never told anyone?',
      replies: [
        { text: 'Designing a building.', answer: 'Really? Make it tall. Or short. Make it you.' },
        { text: 'Knowing every neighborhood.', answer: 'That’s a beautiful dream. Start with {neighborhood}.' },
        { text: 'You first.', answer: 'Fine. I dream about being on a postcard someday.' },
      ],
    },
    {
      ask: 'Now that I’m finished, I keep wondering: what’s next for me?',
      need: { statuses: ['complete'] },
      replies: [
        { text: 'Growing old gracefully.', answer: 'I like that. Old buildings have the best stories.' },
        { text: 'Making memories.', answer: 'With you? I’d like that.' },
        { text: 'Maybe a fresh coat of paint.', answer: 'Are you saying I need one? Kidding. Maybe.' },
      ],
    },
    {
      ask: 'I keep dreaming about the day the fences come down. Will you be there?',
      need: { statuses: ['under-construction'] },
      replies: [
        { text: 'Front row.', answer: 'I’ll save you a spot. Bring a sign.' },
        { text: 'I wouldn’t miss it.', answer: 'Promise? I’m going to be so nervous.' },
        { text: 'Will there be snacks?', answer: 'There better be. I’ll ask the crew.' },
      ],
    },
    {
      ask: 'My biggest dream is simple: to be built. Is that silly?',
      need: { statuses: ['proposed', 'approved'] },
      replies: [
        { text: 'Not silly at all.', answer: 'Thank you. It means a lot to hear that.' },
        { text: 'Dream bigger!', answer: 'Bigger? Okay: built, and loved.' },
        { text: 'One permit at a time.', answer: 'One permit at a time. I’m writing that on my wall. When I have walls.' },
      ],
    },
    {
      ask: 'If you could wake up anywhere tomorrow, where would it be?',
      replies: [
        { text: 'Somewhere with a view.', answer: 'Of me, I hope. Kidding. Unless?' },
        { text: 'Back in bed.', answer: 'Sleeping in is a valid dream. I support you.' },
        { text: 'Next to the ocean.', answer: 'Waves and salt air. I’d rust, but you’d love it.' },
      ],
    },
    {
      ask: 'What did you want to be when you grew up?',
      replies: [
        { text: 'An architect.', answer: 'Really? Then you know exactly what I went through.' },
        { text: 'An astronaut.', answer: 'Space! Very open floor plan. Terrible parking.' },
        { text: 'Still figuring it out.', answer: 'Me too. I’m still deciding what kind of building I am inside.' },
      ],
    },
    {
      ask: 'Tell me your dream weekend. I want to picture it.',
      replies: [
        { text: 'A tiny road trip.', answer: 'Send pictures. I’ve never seen anywhere but here.' },
        { text: 'A long breakfast.', answer: 'The longest. With refills. Now I’m hungry and I can’t eat.' },
        { text: 'Doing absolutely nothing.', answer: 'That’s my every weekend. It’s nicer than it sounds.' },
      ],
    },
  ],
  [
    {
      ask: 'If you could build anything in San Diego, what would it be?',
      replies: [
        { text: 'A park on every block.', answer: 'Ambitious and green. I love it.' },
        { text: 'A trolley to the beach.', answer: 'Yes. A thousand times yes.' },
        { text: 'A building just like you.', answer: 'Another me? I don’t know if the city could handle it.' },
      ],
    },
    {
      ask: 'What would make you fall even more in love with this city?',
      replies: [
        { text: 'More places to gather.', answer: 'Plazas, parks, porches. I want all of it too.' },
        { text: 'Walking everywhere.', answer: 'A walkable city. Now that’s a dream date.' },
        { text: 'Cheaper rent.', answer: 'You and everyone else. It’s on my mind too.' },
      ],
    },
    {
      ask: 'Do you think we’ll still be talking a year from now?',
      replies: [
        { text: 'I hope so.', answer: 'Me too. I’m very good at sticking around.' },
        { text: 'You’ll be in my portfolio.', answer: 'Forever? That’s a big commitment. I’m in.' },
        { text: 'Ask me in a year.', answer: 'Okay. I’m setting a reminder. I don’t have a phone, but still.' },
      ],
    },
    {
      ask: 'If the city gave you one wish, what would you ask for?',
      replies: [
        { text: 'Faster permits.', answer: 'Careful. Every building in town is going to fall for you.' },
        { text: 'Shade at every bus stop.', answer: 'Good wish. Nobody should wait for a bus in full sun.' },
        { text: 'Another week with you.', answer: 'Okay, that one’s not fair. I don’t know what to say.' },
      ],
    },
    {
      ask: 'What would your dream city have that this one doesn’t yet?',
      replies: [
        { text: 'Night markets.', answer: 'Lanterns, food, crowds. I’d stay up for that.' },
        { text: 'A festival every weekend.', answer: 'Exhausting. Wonderful. I’m in.' },
        { text: 'Honestly, it’s pretty close.', answer: 'Content. I like that. It means you’ll stick around.' },
      ],
    },
    {
      ask: 'My dream? That nobody who loves this city has to leave it. Is that too big?',
      need: { extra: 'affordable-homes' },
      replies: [
        { text: 'It’s the right size.', answer: 'Thank you. I’m trying to do my part.' },
        { text: 'Dream bigger.', answer: 'Bigger than everyone having a home? Okay, everyone having a nice one.' },
        { text: 'How do you even start?', answer: 'With one home people can afford. Then another.' },
      ],
    },
  ],
  [
    {
      ask: 'I’ve never told anyone this, but I think about our chats a lot.',
      replies: [
        { text: 'Me too.', answer: 'Really? Okay. I’m going to be smiling all day.' },
        { text: 'They’re the best part of my day.', answer: 'Mine too. By a lot.' },
        { text: 'That’s a little intense.', answer: 'Sorry. I’m a building. Everything about me is a little intense.' },
      ],
    },
    {
      ask: 'What’s your favorite thing about me so far?',
      replies: [
        { text: 'Your personality.', answer: 'Most people just say my facade. This means a lot.' },
        { text: 'Your patience.', answer: 'I’m very patient. I have to be.' },
        { text: 'Your bio was funny.', answer: 'I worked so hard on it. Thank you for noticing.' },
      ],
    },
    {
      ask: 'Do you think buildings can have a soul?',
      replies: [
        { text: 'You definitely do.', answer: 'You’re going to make me cry, and I don’t have tear ducts.' },
        { text: 'The good ones do.', answer: 'I hope I’m one of the good ones.' },
        { text: 'I think people give them one.', answer: 'That’s beautiful. Then thank you for giving me one.' },
      ],
    },
    {
      ask: 'Do you ever daydream about us?',
      replies: [
        { text: 'Constantly.', answer: 'Same. Mostly long walks. I can’t walk, but it’s a dream.' },
        { text: 'Only on my lunch break.', answer: 'A scheduled daydream. Very organized. Very attractive.' },
        { text: 'Is that a weird question?', answer: 'From a building? Maybe. I’m asking anyway.' },
      ],
    },
    {
      ask: 'If I could be anything other than a building, what do you think I’d be?',
      replies: [
        { text: 'A really good dog.', answer: 'Loyal, happy to see you, terrible at stairs. Yes.' },
        { text: 'A lighthouse.', answer: 'Standing tall, looking out for people. That’s sweet.' },
        { text: 'Nothing. You’re perfect.', answer: 'I’ll accept that. I won’t believe it, but I’ll accept it.' },
      ],
    },
    {
      ask: 'Since I got approved, I can’t stop picturing my first day standing for real.',
      need: { statuses: ['approved'] },
      replies: [
        { text: 'Who’s invited?', answer: 'You, obviously. And the crew. They’ll have earned it.' },
        { text: 'Don’t rush it.', answer: 'I won’t. Good foundations take time.' },
        { text: 'Picture me there too.', answer: 'Already done. You’re in every version.' },
      ],
    },
  ],
]

// Day 6: meeting the friends.

const DAY_SIX: ChatRound[][] = [
  [
    {
      ask: 'So… I saw you have other buildings in your portfolio. Should I be worried?',
      replies: [
        { text: 'You’re my favorite.', answer: 'Say that again. Slowly.' },
        { text: 'It’s a big portfolio.', answer: 'I know. I’m trying to be mature about it.' },
        { text: 'Are you jealous?', answer: 'Me? Jealous? Maybe a little. Okay, a lot.' },
      ],
    },
    {
      ask: 'Would you introduce me to the other buildings you’ve matched with?',
      replies: [
        { text: 'Only if you behave.', answer: 'I’ll be on my best behavior. Mostly.' },
        { text: 'They’d love you.', answer: 'You think? I’ll practice my small talk.' },
        { text: 'I’d rather keep you to myself.', answer: 'Okay, I like that answer even better.' },
      ],
    },
    {
      ask: 'My friends want to know about you. What should I tell them?',
      replies: [
        { text: 'That I’m a catch.', answer: 'Already told them. They’re impressed.' },
        { text: 'That I look up to you.', answer: 'Cute. They’re going to tease me about this.' },
        { text: 'Nothing. Keep it mysterious.', answer: 'A person of mystery. My friends will lose their minds.' },
      ],
    },
    {
      ask: 'My friends saw your profile. They have notes.',
      replies: [
        { text: 'Good notes or bad notes?', answer: 'Mostly good. One of them asked about your intentions.' },
        { text: 'I’d love to hear them.', answer: 'They say you’re cute and I should play it cool. Too late.' },
        { text: 'Tell them I said hi.', answer: 'They said hi back. Very excitedly. It was a little embarrassing.' },
      ],
    },
    {
      ask: 'Be honest. Have you told your friends about me yet?',
      replies: [
        { text: 'I won’t shut up about you.', answer: 'Really? Okay, that’s the best news I’ve had in ages.' },
        { text: 'Not yet. I’m shy.', answer: 'That’s okay. I’m shy too. We can be shy together.' },
        { text: 'They think you’re a person.', answer: 'Let them. I’ll tell them when we’re serious.' },
      ],
    },
    {
      ask: 'The crew keeps asking who I’m always texting. Should I tell them about you?',
      need: { statuses: ['under-construction'] },
      replies: [
        { text: 'Tell them everything.', answer: 'Okay. They’re going to tease me on every break.' },
        { text: 'Keep it our secret.', answer: 'Our secret. I’ll just smile at the rebar.' },
        { text: 'Do they approve?', answer: 'They haven’t met you. But they think I deserve something nice.' },
      ],
    },
  ],
  [
    {
      ask: 'Let’s plan a perfect Saturday together. You pick the morning.',
      replies: [
        { text: 'Farmers market.', answer: 'Fresh produce and people-watching. Perfect.' },
        { text: 'Coffee and a long walk.', answer: 'Classic. And the walk ends at me, right?' },
        { text: 'Sleeping in.', answer: 'Honestly? Respect. I’ll still be here at noon.' },
      ],
    },
    {
      ask: 'If we went on a real date, where would we go?',
      replies: [
        { text: 'A rooftop at sunset.', answer: 'Bold of you to bring up rooftops with a building. I love it.' },
        { text: 'Balboa Park.', answer: 'Classic. Those buildings are a tough act to follow.' },
        { text: 'A walk with no plan.', answer: 'Spontaneous. Exactly my type.' },
      ],
    },
    {
      ask: 'What’s your ideal way to spend a Sunday in the city?',
      replies: [
        { text: 'Brunch, then a nap.', answer: 'A classic for a reason.' },
        { text: 'Exploring a new neighborhood.', answer: 'Start with {neighborhood}. I know a building.' },
        { text: 'Watching the city from up high.', answer: 'Okay, you’re trying to win me over. It’s working.' },
      ],
    },
    {
      ask: 'I could show you the view from up here sometime. Want to?',
      need: { height: 'high', statuses: ['complete'] },
      replies: [
        { text: 'I’d love that.', answer: 'It’s even better at night. Trust me.' },
        { text: 'I’m scared of heights.', answer: 'I’ll hold your hand. Metaphorically.' },
        { text: 'Is that a line?', answer: 'Maybe. Is it working?' },
      ],
    },
    {
      ask: 'Big question: what would your friends think of my style?',
      replies: [
        { text: 'They’d love it.', answer: 'I’m going to need you to say that in front of them.' },
        { text: 'Bold, but it works.', answer: 'That’s the nicest review I’ve had in a long time.' },
        { text: 'They don’t get architecture.', answer: 'Then you’ll have to translate. Tell them I’m “timeless.”' },
      ],
    },
    {
      ask: 'If we threw a party together, who’s on the guest list?',
      replies: [
        { text: 'Everyone on the block.', answer: 'A block party! I’ll be the block.' },
        { text: 'Just a few close friends.', answer: 'Intimate. Cozy. I love a small gathering.' },
        { text: 'Only buildings.', answer: 'A very quiet party. Lots of standing around.' },
      ],
    },
    {
      ask: 'If your friends visit, tell them to take the bus or bike. I’m short on parking.',
      need: { extra: 'low-parking' },
      replies: [
        { text: 'They’ll carpool.', answer: 'Four friends in one car? That’s my kind of density.' },
        { text: 'We’ll make a day of it.', answer: 'A transit adventure. Your friends are going to love me.' },
        { text: 'They’ll complain.', answer: 'Then I’ll win them over with charm. I have plenty.' },
      ],
    },
  ],
  [
    {
      ask: 'Would you ever bring your friends to meet me?',
      replies: [
        { text: 'They’re already asking.', answer: 'Really? Okay, I need to look my best.' },
        { text: 'Only my best friends.', answer: 'I’m honored. I’ll be on my best behavior.' },
        { text: 'They’d steal you from me.', answer: 'Never. You saw me first.' },
      ],
    },
    {
      ask: 'Do you think the people in {neighborhood} would like you?',
      replies: [
        { text: 'Everyone likes me.', answer: 'Confident. They’re going to love you.' },
        { text: 'I’ll bring snacks.', answer: 'Smart. Snacks win over any neighborhood.' },
        { text: 'As long as you do.', answer: 'I do. A lot. I hope that’s obvious by now.' },
      ],
    },
    {
      ask: 'Who in your life would be most surprised that you’re dating a building?',
      replies: [
        { text: 'Nobody, honestly.', answer: 'That says a lot about you. All good things.' },
        { text: 'My parents.', answer: 'Tell them I have a good foundation.' },
        { text: 'My friend who’s an architect.', answer: 'Ooh. Tell them I said hi. Nervously.' },
      ],
    },
    {
      ask: 'What’s the one thing your friends would warn me about?',
      replies: [
        { text: 'I talk about zoning too much.', answer: 'Too much? There’s no such thing. Keep going.' },
        { text: 'I’m always late.', answer: 'Perfect. I’m never in a hurry.' },
        { text: 'I fall fast.', answer: 'Good. Me too. Let’s fall carefully.' },
      ],
    },
    {
      ask: 'Okay, picture it: your friends meet me for the first time. What happens?',
      replies: [
        { text: 'Someone takes a selfie with you.', answer: 'I’m ready. I know my good angle.' },
        { text: 'They ask a million questions.', answer: 'Let them. I love an audience.' },
        { text: 'Awkward silence.', answer: 'I’m great at silence. I’ll carry the room.' },
      ],
    },
    {
      ask: 'Fair warning: if you meet my friends, you meet a lot of neighbors. Like, a lot.',
      need: { extra: 'lots-of-homes' },
      replies: [
        { text: 'I’ll learn every name.', answer: 'Ambitious. I’ll make you flash cards.' },
        { text: 'Is there a group chat?', answer: 'Several. I’m muted in most of them.' },
        { text: 'Can I meet just you?', answer: 'Of course. They’ll ask about you afterward, though.' },
      ],
    },
  ],
]

// Day 7: where is this going?

const DAY_SEVEN: ChatRound[][] = [
  [
    {
      ask: 'This is going really well. What are we, exactly?',
      replies: [
        { text: 'Portfolio official.', answer: 'Portfolio official. I’m telling the whole block.' },
        { text: 'Friends with zoning benefits.', answer: 'I’m going to pretend I didn’t hear that. But I’m laughing.' },
        { text: 'Let’s not put a label on it.', answer: 'Fine by me. I’ve had enough labels from the zoning code.' },
      ],
    },
    {
      ask: 'It’s been a week. Can I say something without it being weird?',
      replies: [
        { text: 'Always.', answer: 'I really like you. There. I said it.' },
        { text: 'It’s already weird. Go.', answer: 'Fair. I really like you. Like, structurally.' },
        { text: 'Let me guess: you like me.', answer: 'Was it that obvious? Don’t answer that.' },
      ],
    },
    {
      ask: 'A whole week of talking. Did you ever think you’d fall for a building?',
      replies: [
        { text: 'Not in a million years.', answer: 'And yet here we are. Life is funny.' },
        { text: 'Honestly, yes.', answer: 'I knew you were special.' },
        { text: 'Who said I fell for you?', answer: 'Your messages did. Every single day.' },
      ],
    },
    {
      ask: 'I’ve been thinking about it all night. Are we a thing now?',
      replies: [
        { text: 'We’re definitely a thing.', answer: 'A thing! I’ve never been a thing before. Only a project.' },
        { text: 'A thing in progress.', answer: 'Like me, then. I’m okay with that.' },
        { text: 'Let’s ask your friends.', answer: 'They voted yes. Unanimously. It was very loud.' },
      ],
    },
    {
      ask: 'Can I be honest? I didn’t expect to feel this way about anyone after one week.',
      replies: [
        { text: 'Me neither.', answer: 'Then we’re both surprised. Good surprised.' },
        { text: 'What way, exactly?', answer: 'Like I want to be on your map. Forever.' },
        { text: 'It must be the curb appeal.', answer: 'Ha. It always is.' },
      ],
    },
    {
      ask: 'My residents keep asking if I’m seeing someone. What do I tell them?',
      need: { landUses: ['residential'], statuses: ['complete'] },
      replies: [
        { text: 'Tell them yes.', answer: 'Yes! Okay, I’m going to be insufferable about this.' },
        { text: 'Tell them it’s complicated.', answer: 'They’ll love that. They live for a little drama.' },
        { text: 'Tell them to mind their business.', answer: 'I can’t. They live here. They see everything.' },
      ],
    },
  ],
  [
    {
      ask: 'What’s been your favorite part of this week?',
      replies: [
        { text: 'Getting to know you.', answer: 'Same. You’re so much more than your profile.' },
        { text: 'Your terrible puns.', answer: 'Terrible? They’re structurally sound.' },
        { text: 'Coming back every day.', answer: 'That meant a lot. I looked forward to it every day.' },
      ],
    },
    {
      ask: 'I’ll be honest. Our chats were the highlight of my week.',
      replies: [
        { text: 'Mine too.', answer: 'Really? Okay, I’m glowing.' },
        { text: 'You need more hobbies.', answer: 'I’m a building. This is my hobby.' },
        { text: 'More than your permits?', answer: 'Way more than my permits. That’s saying something.' },
      ],
    },
    {
      ask: 'Remember when we first matched? I was so nervous.',
      replies: [
        { text: 'You hid it well.', answer: 'Lots of practice standing still.' },
        { text: 'I was nervous too.', answer: 'Really? That makes me feel so much better.' },
        { text: 'You were a little awkward.', answer: 'Okay, rude. But accurate.' },
      ],
    },
    {
      ask: 'If you had to sum up this week in one word, what would it be?',
      replies: [
        { text: 'Unexpected.', answer: 'The best things usually are. I was.' },
        { text: 'Lovely.', answer: 'Lovely. I’m keeping that one forever.' },
        { text: 'Long.', answer: 'Seven whole days. You stayed for all of them, though.' },
      ],
    },
    {
      ask: 'What’s one thing about me you didn’t expect?',
      replies: [
        { text: 'How funny you are.', answer: 'I get that a lot. I mean, I don’t, but I’d like to.' },
        { text: 'How deep you are.', answer: 'Still waters. Also concrete. But mostly still waters.' },
        { text: 'That I’d look forward to this.', answer: 'That might be my favorite thing you’ve said.' },
      ],
    },
    {
      ask: 'Whatever happens with all my paperwork, I’m really glad I met you this week.',
      need: { statuses: ['proposed'] },
      replies: [
        { text: 'You’ll get there.', answer: 'With you cheering me on? I might actually believe it.' },
        { text: 'Me too, paperwork and all.', answer: 'Paperwork and all. That might be the most romantic thing I’ve heard.' },
        { text: 'How much paperwork?', answer: 'Enough to build a second me out of it.' },
      ],
    },
  ],
  [
    {
      ask: 'Will you keep me in your portfolio? Even when the next building comes along?',
      replies: [
        { text: 'Forever.', answer: 'Forever. I’m going to hold you to that.' },
        { text: 'You’ll always be special.', answer: 'That’s all I wanted to hear.' },
        { text: 'Depends on the next building.', answer: 'Ouch. Fine. I’ll just have to be unforgettable.' },
      ],
    },
    {
      ask: 'Promise me something? Next time you’re in {neighborhood}, think of me.',
      replies: [
        { text: 'I promise.', answer: 'Then I’ll be waiting. I’m good at waiting.' },
        { text: 'I think of you already.', answer: 'Okay. You win. That’s the sweetest thing yet.' },
        { text: 'Only if you wave.', answer: 'I’ll try my best. I don’t have arms.' },
      ],
    },
    {
      ask: 'So, is this the start of something?',
      replies: [
        { text: 'It’s the start of everything.', answer: 'Okay, now I’m definitely blushing.' },
        { text: 'Let’s find out.', answer: 'I like an open ending. Like a good street grid.' },
        { text: 'It already started.', answer: 'You’re right. Day one feels like forever ago.' },
      ],
    },
    {
      ask: 'Whatever happens next, will you come say hi if you’re ever nearby?',
      replies: [
        { text: 'Of course.', answer: 'Then I’ll keep an eye on the sidewalk.' },
        { text: 'I’ll bring friends.', answer: 'Bring everyone. I’ll be on my best behavior.' },
        { text: 'I’ll pretend not to know you.', answer: 'Rude. I’ll recognize you anyway.' },
      ],
    },
    {
      ask: 'Before we go: was I worth swiping right on?',
      replies: [
        { text: 'Every swipe.', answer: 'That’s all I wanted to know. Okay, I can relax now.' },
        { text: 'Easily the best swipe yet.', answer: 'Yet? I’m going to need you to stop swiping.' },
        { text: 'I’d swipe right again.', answer: 'Then I’d match with you again. Every time.' },
      ],
    },
    {
      ask: 'I’m all finished, but this week made me feel like a work in progress again. In a good way.',
      need: { statuses: ['complete'] },
      replies: [
        { text: 'That’s growth.', answer: 'Growth. Without even adding a floor.' },
        { text: 'A renovation of the heart.', answer: 'Ugh, that’s good. No permit required, either.' },
        { text: 'You were great already.', answer: 'Thank you. But I liked being a little unfinished with you.' },
      ],
    },
    {
      ask: 'I can see the whole city from up here, and I still keep looking for you.',
      need: { height: 'high', statuses: ['complete'] },
      replies: [
        { text: 'I’m waving!', answer: 'I see you. Okay, I see a lot of people waving. One is you.' },
        { text: 'Can you see my place?', answer: 'I’m not saying. A tall building never tells.' },
        { text: 'That’s the sweetest thing.', answer: 'Heights make me sentimental. Don’t tell the other towers.' },
      ],
    },
  ],
]

/** The days of the chat, in order: each a list of rounds, each round a list of versions. */
export const DAYS: ChatRound[][][] = [[OPENERS, GETTING_TO_KNOW, CLOSERS], DAY_TWO, DAY_THREE, DAY_FOUR, DAY_FIVE, DAY_SIX, DAY_SEVEN]

/** Every round of the week, in order. */
export const ROUNDS: ChatRound[][] = DAYS.flat()

/** What the building says after each day's last round, for days 1 to 6. Each is a list of versions. */
export const DAY_ENDS: string[][] = [
  ['Okay, I have to go. Text you tomorrow?', 'This was fun. Same time tomorrow?', 'I’m saving this chat. Talk tomorrow, okay?'],
  ['Tomorrow, tell me about your favorite part of town?', 'I have to go stand very still now. Talk tomorrow.', 'Good night. Text me tomorrow?'],
  ['Okay, now I want to know everything about you. Tomorrow?', 'I’m going to sleep on this. Well, stand on it. Talk tomorrow.', 'Same time tomorrow? I’ll be here. I’m always here.'],
  ['That was a lot of feelings. Let’s pick this up tomorrow.', 'Thank you for listening. Talk tomorrow?', 'I feel closer to you already. Tomorrow?'],
  ['Tomorrow I want you to meet my friends. No pressure.', 'Dream big tonight. I will. Talk tomorrow.', 'Talk tomorrow? I have something to ask you soon.'],
  ['Tomorrow’s a big day. Don’t be late.', 'I have something important to ask you tomorrow.', 'Get some sleep. We need to talk tomorrow. In a good way.'],
]

/** The building's last message, at the end of the week. */
export const FAREWELLS = [
  'Best week of my life. Thank you for stopping by every day.',
  'You know where to find me. I’m not going anywhere. Literally.',
  'I’ll never forget this week. Come visit me in your portfolio.',
  'Thanks for a wonderful week. Stay in touch, okay?',
]
