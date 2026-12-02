import type { GeminiConversation } from './gemini/types';

export const SAMPLE_SHARE_URL = 'https://share.gemini.google/EFx6LwsVrGWZ';

export const SAMPLE_CONVERSATION: GeminiConversation = {
  shareId: '580fe48a6bf79403b473131301d570ae',
  sourceUrl: SAMPLE_SHARE_URL,
  title: 'Roman Bar Joke',
  modelBadge: 'Deeper analysis',
  sharedAt: 1796228619000,
  turns: [
    {
      id: 'r_f08a8bb6d14783b9',
      index: 0,
      prompt: 'Tell me a joke',
      responseMarkdown:
        'A Roman walks into a bar, holds up two fingers, and says, "Five beers, please."',
      thoughts: [
        {
          title: 'Selected witty database joke',
          summary:
            'Retrieved a classic programming joke featuring a structured query language walk into a bar scenario because it delivers a universally appreciated tech punchline without requiring external references or preamble.',
        },
      ],
      media: [],
      timestamp: 1796228530000,
    },
    {
      id: 'r_cd27759fbb8d3975',
      index: 1,
      prompt: 'funnier',
      responseMarkdown:
        'My grief counselor died. He was so good, I don’t even care.',
      thoughts: [
        {
          title: 'Brainstormed clever jokes',
          summary:
            'Evaluated several humorous premises, moving away from simple puns to find a witty option with a sharper narrative twist for the punchline.',
        },
      ],
      media: [],
      timestamp: 1796228547000,
    },
    {
      id: 'r_afde9c91a365fb48',
      index: 2,
      prompt: 'Damn that was funny, I need some more of that deadpan humor',
      responseMarkdown:
        '* My therapist told me I have a preoccupation with vengeance. We’ll see about that.\n* My grandfather has the heart of a lion and a lifetime ban from the zoo.\n* I threw a boomerang a few years ago. I now live in constant fear.\n* My boss told me to have a good day, so I went home.\n* When I die, I want to go peacefully in my sleep like my grandfather—not screaming in terror like the passengers in his car.',
      thoughts: [
        {
          title: 'Curated deadpan one-liners',
          summary:
            'Selected darkly absurd jokes with dry punchlines to match the requested deadpan tone without using conversational filler or introductory remarks.',
        },
      ],
      media: [],
      timestamp: 1796228587000,
    },
  ],
};
