export interface ReactionGif {
  id: string;
  title: string;
  url: string;
  previewUrl: string;
  category: "trending" | "shock" | "sad" | "funny" | "hype" | "romance" | "reading" | "anime" | "facepalm";
  tags: string[];
}

export const GIF_CATEGORIES = [
  { id: "trending", label: "🔥 Trending", desc: "Top community reactions" },
  { id: "shock", label: "😲 Shocked", desc: "Plot twists & cliffhangers" },
  { id: "romance", label: "💖 Romance & Ship", desc: "OTP, hugs, heart eyes" },
  { id: "reading", label: "📚 Reading Mode", desc: "Binge reading & tea" },
  { id: "sad", label: "😭 Crying & Pain", desc: "Angst & heartbreak" },
  { id: "funny", label: "😂 Funny / LOL", desc: "Comedy & banter" },
  { id: "hype", label: "👏 Hype & Cheers", desc: "Epic moments & applause" },
  { id: "anime", label: "✨ Anime & Memes", desc: "Iconic anime expressions" },
  { id: "facepalm", label: "🤦 Facepalm", desc: "Disbelief & smh" },
];

export const CURATED_GIFS: ReactionGif[] = [
  // --- TRENDING ---
  {
    id: "tr-1",
    title: "Popcorn Watching The Drama",
    url: "https://media.giphy.com/media/gl0mkIZOW6Nwc/giphy.gif",
    previewUrl: "https://media.giphy.com/media/gl0mkIZOW6Nwc/giphy.gif",
    category: "trending",
    tags: ["popcorn", "drama", "watching", "waiting", "intrigue"],
  },
  {
    id: "tr-2",
    title: "Excited Leonardo DiCaprio Cheers",
    url: "https://media.giphy.com/media/GCLlQnV7dXY2KGmpRc/giphy.gif",
    previewUrl: "https://media.giphy.com/media/GCLlQnV7dXY2KGmpRc/giphy.gif",
    category: "trending",
    tags: ["cheers", "excited", "happy", "toast", "gatsby"],
  },
  {
    id: "tr-3",
    title: "Nodding In Respect",
    url: "https://media.giphy.com/media/10Jpr9KSaXLchW/giphy.gif",
    previewUrl: "https://media.giphy.com/media/10Jpr9KSaXLchW/giphy.gif",
    category: "trending",
    tags: ["nod", "respect", "agree", "jack nicholson", "creepy smile"],
  },
  {
    id: "tr-4",
    title: "Mic Drop",
    url: "https://media.giphy.com/media/3o7qDSOvfaCO9b3MlO/giphy.gif",
    previewUrl: "https://media.giphy.com/media/3o7qDSOvfaCO9b3MlO/giphy.gif",
    category: "trending",
    tags: ["mic drop", "boom", "savage", "obama", "end"],
  },

  // --- SHOCK / PLOT TWIST ---
  {
    id: "sh-1",
    title: "Mind Blown Galaxy",
    url: "https://media.giphy.com/media/26ufdipQqU2lhNA4g/giphy.gif",
    previewUrl: "https://media.giphy.com/media/26ufdipQqU2lhNA4g/giphy.gif",
    category: "shock",
    tags: ["mind blown", "shocked", "explosion", "plot twist", "universe"],
  },
  {
    id: "sh-2",
    title: "Gasping Drama",
    url: "https://media.giphy.com/media/5GoVLqeAOo6PK/giphy.gif",
    previewUrl: "https://media.giphy.com/media/5GoVLqeAOo6PK/giphy.gif",
    category: "shock",
    tags: ["gasp", "shocked", "excited", "jonah hill", "screaming"],
  },
  {
    id: "sh-3",
    title: "Cat Jaw Drop",
    url: "https://media.giphy.com/media/mlvseq9yvZhba/giphy.gif",
    previewUrl: "https://media.giphy.com/media/mlvseq9yvZhba/giphy.gif",
    category: "shock",
    tags: ["cat", "jaw drop", "stunned", "what", "omg"],
  },
  {
    id: "sh-4",
    title: "Disbelief Confused Math",
    url: "https://media.giphy.com/media/3owzW5c1tPq63MPmWk/giphy.gif",
    previewUrl: "https://media.giphy.com/media/3owzW5c1tPq63MPmWk/giphy.gif",
    category: "shock",
    tags: ["math", "calculating", "confused", "theory", "thinking"],
  },

  // --- ROMANCE & SHIP ---
  {
    id: "ro-1",
    title: "Heart Eyes In Love",
    url: "https://media.giphy.com/media/26BRv0ThflsDTjDUs/giphy.gif",
    previewUrl: "https://media.giphy.com/media/26BRv0ThflsDTjDUs/giphy.gif",
    category: "romance",
    tags: ["love", "heart eyes", "ship", "otp", "cute"],
  },
  {
    id: "ro-2",
    title: "Swooning & Blushing",
    url: "https://media.giphy.com/media/l41lI4bYmcsPJX9Go/giphy.gif",
    previewUrl: "https://media.giphy.com/media/l41lI4bYmcsPJX9Go/giphy.gif",
    category: "romance",
    tags: ["blush", "swoon", "romantic", "flustered", "adorable"],
  },
  {
    id: "ro-3",
    title: "Big Warm Hug",
    url: "https://media.giphy.com/media/l8ooT552bsfba/giphy.gif",
    previewUrl: "https://media.giphy.com/media/l8ooT552bsfba/giphy.gif",
    category: "romance",
    tags: ["hug", "cuddle", "comfort", "wholesome", "sweet"],
  },
  {
    id: "ro-4",
    title: "Happy Squeal Shipping",
    url: "https://media.giphy.com/media/artj92V8o75VPL7AeQ/giphy.gif",
    previewUrl: "https://media.giphy.com/media/artj92V8o75VPL7AeQ/giphy.gif",
    category: "romance",
    tags: ["shipping", "screaming", "fangirl", "excited", "they kissed"],
  },

  // --- READING MODE ---
  {
    id: "rd-1",
    title: "Late Night Page Turner",
    url: "https://media.giphy.com/media/13HgwGsXF0aiGY/giphy.gif",
    previewUrl: "https://media.giphy.com/media/13HgwGsXF0aiGY/giphy.gif",
    category: "reading",
    tags: ["reading", "book", "turning pages", "binge", "novel"],
  },
  {
    id: "rd-2",
    title: "Reading With Hot Tea / Coffee",
    url: "https://media.giphy.com/media/JIX9t2j0ZTN9S/giphy.gif",
    previewUrl: "https://media.giphy.com/media/JIX9t2j0ZTN9S/giphy.gif",
    category: "reading",
    tags: ["cat typing", "writing", "coffee", "cozy", "reading"],
  },
  {
    id: "rd-3",
    title: "Just One More Chapter",
    url: "https://media.giphy.com/media/26AHPxxnSw1L9T1rW/giphy.gif",
    previewUrl: "https://media.giphy.com/media/26AHPxxnSw1L9T1rW/giphy.gif",
    category: "reading",
    tags: ["one more chapter", "tired", "sleep", "addicted", "3am"],
  },
  {
    id: "rd-4",
    title: "Speed Reading Reaction",
    url: "https://media.giphy.com/media/o0vwzuFwCGAFO/giphy.gif",
    previewUrl: "https://media.giphy.com/media/o0vwzuFwCGAFO/giphy.gif",
    category: "reading",
    tags: ["fast", "reading", "page turner", "intense", "focused"],
  },

  // --- CRYING & PAIN ---
  {
    id: "sd-1",
    title: "Tears Streaming Down",
    url: "https://media.giphy.com/media/L95W4wv8nnb9K/giphy.gif",
    previewUrl: "https://media.giphy.com/media/L95W4wv8nnb9K/giphy.gif",
    category: "sad",
    tags: ["crying", "tears", "sad", "pain", "sob"],
  },
  {
    id: "sd-2",
    title: "Heartbroken In The Rain",
    url: "https://media.giphy.com/media/d2lcHJTG5Tscg/giphy.gif",
    previewUrl: "https://media.giphy.com/media/d2lcHJTG5Tscg/giphy.gif",
    category: "sad",
    tags: ["rain", "crying", "angst", "heartbreak", "emotional"],
  },
  {
    id: "sd-3",
    title: "Why Would You Do This To Me",
    url: "https://media.giphy.com/media/BEob50R0O797O/giphy.gif",
    previewUrl: "https://media.giphy.com/media/BEob50R0O797O/giphy.gif",
    category: "sad",
    tags: ["sponge bob", "sad", "why", "author how could you", "trauma"],
  },
  {
    id: "sd-4",
    title: "Tissue Box Sobbing",
    url: "https://media.giphy.com/media/OPU6wzx8JrHna/giphy.gif",
    previewUrl: "https://media.giphy.com/media/OPU6wzx8JrHna/giphy.gif",
    category: "sad",
    tags: ["tissues", "sobbing", "tears", "wholesome tears", "crying"],
  },

  // --- FUNNY / LOL ---
  {
    id: "fn-1",
    title: "Wheezing Laugh",
    url: "https://media.giphy.com/media/10JhviFuU2gWD6/giphy.gif",
    previewUrl: "https://media.giphy.com/media/10JhviFuU2gWD6/giphy.gif",
    category: "funny",
    tags: ["laugh", "crying laughing", "lol", "wheeze", "funny"],
  },
  {
    id: "fn-2",
    title: "Smirking Side Eye",
    url: "https://media.giphy.com/media/H5C8CevNMbpBqNvFjl/giphy.gif",
    previewUrl: "https://media.giphy.com/media/H5C8CevNMbpBqNvFjl/giphy.gif",
    category: "funny",
    tags: ["side eye", "sus", "suspicious", "puppet", "awkward"],
  },
  {
    id: "fn-3",
    title: "Spit Take Laugh",
    url: "https://media.giphy.com/media/CoDp6NnSmItoY/giphy.gif",
    previewUrl: "https://media.giphy.com/media/CoDp6NnSmItoY/giphy.gif",
    category: "funny",
    tags: ["haha", "hilarious", "joke", "chuckle", "dead"],
  },
  {
    id: "fn-4",
    title: "Wink And Finger Guns",
    url: "https://media.giphy.com/media/6ra84Uso2hoir3YCgb/giphy.gif",
    previewUrl: "https://media.giphy.com/media/6ra84Uso2hoir3YCgb/giphy.gif",
    category: "funny",
    tags: ["wink", "finger guns", "smooth", "flirt", "sassy"],
  },

  // --- HYPE & CHEERS ---
  {
    id: "hp-1",
    title: "Standing Ovation Applause",
    url: "https://media.giphy.com/media/ytTYwIlbD1FBu/giphy.gif",
    previewUrl: "https://media.giphy.com/media/ytTYwIlbD1FBu/giphy.gif",
    category: "hype",
    tags: ["applause", "clapping", "bravo", "masterpiece", "chef kiss"],
  },
  {
    id: "hp-2",
    title: "Let's Go Hype Dance",
    url: "https://media.giphy.com/media/blSTtZehjAZ8I/giphy.gif",
    previewUrl: "https://media.giphy.com/media/blSTtZehjAZ8I/giphy.gif",
    category: "hype",
    tags: ["dance", "hype", "celebrate", "party", "lets go"],
  },
  {
    id: "hp-3",
    title: "Absolute Cinema Reaction",
    url: "https://media.giphy.com/media/VIPfTy8y1Lc5iREYDS/giphy.gif",
    previewUrl: "https://media.giphy.com/media/VIPfTy8y1Lc5iREYDS/giphy.gif",
    category: "hype",
    tags: ["absolute cinema", "writing on fire", "fire", "peak fiction", "author cooked"],
  },
  {
    id: "hp-4",
    title: "Victory Fist Pump",
    url: "https://media.giphy.com/media/nXxOjZrbnbRxS/giphy.gif",
    previewUrl: "https://media.giphy.com/media/nXxOjZrbnbRxS/giphy.gif",
    category: "hype",
    tags: ["yes", "success", "fist pump", "kid", "win"],
  },

  // --- ANIME & MEMES ---
  {
    id: "an-1",
    title: "Anya Shocked Heh",
    url: "https://media.giphy.com/media/FWAcpJsFT9mVRv0eJm/giphy.gif",
    previewUrl: "https://media.giphy.com/media/FWAcpJsFT9mVRv0eJm/giphy.gif",
    category: "anime",
    tags: ["anya", "spy x family", "smug", "heh", "anime"],
  },
  {
    id: "an-2",
    title: "Gojo Satoru Smirk",
    url: "https://media.giphy.com/media/UgV8Y7bDxsZDCP01eo/giphy.gif",
    previewUrl: "https://media.giphy.com/media/UgV8Y7bDxsZDCP01eo/giphy.gif",
    category: "anime",
    tags: ["gojo", "jjk", "smirk", "cool", "anime"],
  },
  {
    id: "an-3",
    title: "Dramatic Turn Anime",
    url: "https://media.giphy.com/media/krewXUB6LBja/giphy.gif",
    previewUrl: "https://media.giphy.com/media/krewXUB6LBja/giphy.gif",
    category: "anime",
    tags: ["dramatic", "anime", "intense", "stare", "naruto"],
  },
  {
    id: "an-4",
    title: "Anime Sparkle Eyes",
    url: "https://media.giphy.com/media/B37cYPCruqjK/giphy.gif",
    previewUrl: "https://media.giphy.com/media/B37cYPCruqjK/giphy.gif",
    category: "anime",
    tags: ["sparkle", "stars", "anime eyes", "amazed", "wow"],
  },

  // --- FACEPALM ---
  {
    id: "fp-1",
    title: "Captain Picard Epic Facepalm",
    url: "https://media.giphy.com/media/XsUtdIeJ0MWMo/giphy.gif",
    previewUrl: "https://media.giphy.com/media/XsUtdIeJ0MWMo/giphy.gif",
    category: "facepalm",
    tags: ["facepalm", "picard", "sigh", "smh", "disappointment"],
  },
  {
    id: "fp-2",
    title: "Head In Hands Sigh",
    url: "https://media.giphy.com/media/l3q2K5jinAlChoCLS/giphy.gif",
    previewUrl: "https://media.giphy.com/media/l3q2K5jinAlChoCLS/giphy.gif",
    category: "facepalm",
    tags: ["blinking", "white guy blinking", "dumbfounded", "unbelievable"],
  },
];
