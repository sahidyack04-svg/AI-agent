export type DailyQuote = { text: string; author: string | null };

// Original lines only — never attribute these to a real person.
const QUOTES: DailyQuote[] = [
  { text: "Small steps taken consistently can lead to remarkable progress.", author: null },
  { text: "Every question you ask is another opportunity to understand.", author: null },
  { text: "Your future is shaped by the effort you choose today.", author: null },
  { text: "Learning is not about knowing everything; it is about growing every day.", author: null },
  { text: "Progress begins when curiosity meets action.", author: null },
  { text: "A calm mind absorbs more than a rushed one ever will.", author: null },
  { text: "The subject that challenges you most is the one teaching you the most.", author: null },
  { text: "Discipline is choosing between what you want now and what you want most.", author: null },
  { text: "Mistakes are simply proof that you are attempting something worthwhile.", author: null },
  { text: "Clarity comes from revisiting the basics, not avoiding them.", author: null },
  { text: "You don't need a perfect plan — you need a next step.", author: null },
  { text: "Understanding beats memorizing every single time.", author: null },
  { text: "Rest is part of the work, not a break from it.", author: null },
  { text: "The page in front of you matters more than the one left to go.", author: null },
  { text: "Consistency quietly outperforms motivation.", author: null },
  { text: "Ask the question that feels too simple to ask — it rarely is.", author: null },
  { text: "Today's confusion is tomorrow's clarity, if you stay with it.", author: null },
  { text: "Good habits make good days easier to repeat.", author: null },
  { text: "Focus on the next twenty minutes, not the next twenty chapters.", author: null },
  { text: "What feels difficult now is what becomes effortless later.", author: null },
  { text: "Curiosity is the quiet engine behind every real breakthrough.", author: null },
  { text: "You are allowed to learn at your own pace and still get there.", author: null },
  { text: "A tidy plan turns a long week into a manageable one.", author: null },
  { text: "Every revision session is a conversation with your future self.", author: null },
  { text: "Patience with yourself is a study skill too.", author: null },
  { text: "The goal isn't to never struggle — it's to keep going anyway.", author: null },
  { text: "Small wins, repeated daily, become unmistakable progress.", author: null },
  { text: "Write it down; a plan in your head is just a wish.", author: null },
  { text: "Understanding why matters as much as knowing what.", author: null },
  { text: "Today is a fresh page — use it well.", author: null },
  { text: "Growth hides inside the parts that feel repetitive.", author: null },
  { text: "You already know more than you did yesterday.", author: null },
  { text: "Effort compounds quietly, then all at once.", author: null },
  { text: "A short focused session beats a long distracted one.", author: null },
  { text: "The best time to start was earlier — the next best time is now.", author: null },
  { text: "Showing up steadily is its own kind of talent.", author: null },
];

function seededShuffle<T>(items: T[], seed: number): T[] {
  const arr = [...items];
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  const next = () => {
    s = (s * 48271) % 2147483647;
    return (s - 1) / 2147483646;
  };
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Deterministic per calendar day (local date): same quote all day, cycles
 * through the whole collection once before repeating, reorders each year. */
export function getDailyQuote(date: Date = new Date()): DailyQuote {
  const year = date.getFullYear();
  const startOfYear = new Date(year, 0, 0).getTime();
  const dayOfYear = Math.floor((date.getTime() - startOfYear) / 86_400_000);
  const order = seededShuffle(QUOTES.map((_, i) => i), year);
  const index = order[dayOfYear % order.length];
  return QUOTES[index];
}
