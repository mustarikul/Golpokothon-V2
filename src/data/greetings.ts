/** Friendly one-liners for the home header, picked by time of day (and sometimes day of week). */
const lateNight = [
  'Hello, Night Owl',
  'Still up? Story time',
  'Midnight tales await',
  'The quiet hours',
  'Shh... stories are awake',
  'Moonlight and a tale',
  "Can't sleep? Listen",
  'Owls approve of this',
  'Night shift: stories',
  'The city sleeps, we listen',
];

const dawn = [
  'Early bird, hello!',
  'Sunrise and stories',
  'শুভ সকাল!',
  'Fresh dawn, fresh tale',
  'Tea and a tale?',
  'Birdsong, then a story',
  'The day is still new',
  'Up with the sun',
];

const morning = [
  'Good morning!',
  'A tale with your chai?',
  'Morning commute stories?',
  'Rise, shine, listen',
  'Start the day with a story',
  'Breakfast and a book?',
  'শুভ সকাল, গল্পপ্রেমী',
  'Hello, bright and early',
];

const midday = [
  'Lunch break tale?',
  'Good afternoon!',
  'A story for the midday lull',
  'শুভ দুপুর',
  'Take five, take a story',
  "Sun's high, stories higher",
  'Rice, rest, and a tale',
];

const afternoon = [
  'Golden hour listening',
  'Tea time, tale time',
  'Snack time, story time',
  'Lazy afternoon, perfect',
  'Soft light, soft stories',
  'The afternoon is yours',
];

const evening = [
  'Good evening!',
  'Unwind with a tale',
  'শুভ সন্ধ্যা',
  'Dusk and a good story',
  'Welcome home, listener',
  'Lights on, story on',
  'The day deserves a story',
];

const night = [
  'Hello, Night Owl',
  'Time to wind down',
  'Lights low, story on',
  'শুভ রাত্রি, গল্প শুনবে?',
  'Cosy up, press play',
  'A story before bed?',
  'The night is young',
  'Blanket, tea, tale',
];

// JS Date.getDay(): 0 = Sunday, ..., 5 = Friday, 6 = Saturday
const byDay: Record<number, string[]> = {
  5: ['Happy Friday, slow day', 'Friday: a long story day', 'জুমার দিন, শান্ত দিন'],
  6: ['Lazy Saturday story?', 'Saturday, stretch out', 'Weekend mode: on'],
  0: ['Sunday and a good story', 'New week soon, one more tale', 'Easy Sunday, easy tale'],
  1: ['Monday needs a story', 'Monday? Story first', 'Fresh week, fresh tale'],
  2: ['Tuesday tales', 'Mid-week-ish, story time'],
  3: ['Halfway there. Story?', 'Wednesday wind-down'],
  4: ['Almost weekend, almost', 'Thursday: the good stuff'],
};

function randomOf<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function pickGreeting(): string {
  const now = new Date();
  const hour = now.getHours();
  let pool: string[];
  if (hour >= 0 && hour <= 3) pool = lateNight;
  else if (hour >= 4 && hour <= 6) pool = dawn;
  else if (hour >= 7 && hour <= 10) pool = morning;
  else if (hour >= 11 && hour <= 14) pool = midday;
  else if (hour >= 15 && hour <= 17) pool = afternoon;
  else if (hour >= 18 && hour <= 20) pool = evening;
  else pool = night;

  const dayPool = byDay[now.getDay()] || [];
  if (dayPool.length > 0 && Math.floor(Math.random() * 3) === 0) {
    return randomOf(dayPool);
  }
  return randomOf(pool);
}
