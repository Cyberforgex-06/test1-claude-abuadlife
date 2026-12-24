// ABUAD LIFE – game data shared by the client and the server.
// Everything here is fictional game content. Names of real businesses are replaced
// with invented ones. Values are defaults; later milestones move them into the
// database so the CyberForgeX admin dashboard can edit them.

export type Gender = 'male' | 'female';
export type BackgroundId = 'nepo' | 'middle' | 'lapo';

// ---------------------------------------------------------------- departments
export interface Department {
  id: string;
  name: string;
  years: number;
  /** Map place where this department's lectures happen (provisional where noted). */
  college: string;
}

export const DEPARTMENTS: Department[] = [
  { id: 'csc', name: 'Computer Science', years: 4, college: 'col-sci' },
  { id: 'bus', name: 'Business Administration', years: 4, college: 'col-sms' },
  { id: 'arts', name: 'Arts & Sciences', years: 4, college: 'col-sci' },
  { id: 'eng', name: 'Engineering', years: 5, college: 'col-eng' },
  { id: 'law', name: 'Law', years: 5, college: 'col-law' },
  { id: 'agr', name: 'Agriculture', years: 5, college: 'col-sci' },
  { id: 'nur', name: 'Nursing', years: 5, college: 'col-mhs' },
  { id: 'pha', name: 'Pharmacy', years: 5, college: 'col-pha' },
  { id: 'med', name: 'Medicine', years: 6, college: 'col-mhs' },
];

export const STUDY_HISTORY = [
  { id: 'struggling', label: 'Struggling (2.0–2.9)', cgpa: [2.0, 2.9] },
  { id: 'okay', label: 'Okay (3.0–3.9)', cgpa: [3.0, 3.9] },
  { id: 'strong', label: 'Strong (4.0–4.49)', cgpa: [4.0, 4.49] },
  { id: 'first', label: 'First Class (4.5+)', cgpa: [4.5, 4.9] },
] as const;

// ---------------------------------------------------------------- rooms & hostels
export interface RoomType {
  id: string;
  name: string;
  occupants: number;
  fee: number; // session fee in virtual naira, paid by parents
  bathroom: 'shared' | 'private';
  tier: 'basic' | 'standard' | 'upgraded' | 'superdeluxe' | 'reward';
  /** Energy restore multiplier while sleeping. */
  comfort: number;
  enabled: boolean;
}

export const ROOM_TYPES: RoomType[] = [
  { id: 'p4', name: '4-Person Room', occupants: 4, fee: 310000, bathroom: 'shared', tier: 'basic', comfort: 1.0, enabled: true },
  { id: 'p2', name: '2-Person Room', occupants: 2, fee: 510000, bathroom: 'shared', tier: 'standard', comfort: 1.1, enabled: true },
  { id: 'p1', name: '1-Person Room', occupants: 1, fee: 610000, bathroom: 'shared', tier: 'standard', comfort: 1.1, enabled: true },
  { id: 'en3', name: 'Ensuite 3-Person Upgraded Room', occupants: 3, fee: 610000, bathroom: 'private', tier: 'upgraded', comfort: 1.2, enabled: true },
  { id: 'en2', name: 'Ensuite 2-Person Upgraded Room', occupants: 2, fee: 560000, bathroom: 'private', tier: 'upgraded', comfort: 1.2, enabled: true },
  { id: 'en1', name: 'Ensuite 1-Person Upgraded Room', occupants: 1, fee: 810000, bathroom: 'private', tier: 'upgraded', comfort: 1.2, enabled: true },
  { id: 'sd4', name: 'Super Deluxe 4-Person Room', occupants: 4, fee: 610000, bathroom: 'private', tier: 'superdeluxe', comfort: 1.3, enabled: true },
  { id: 'sd3', name: 'Super Deluxe 3-Person Room', occupants: 3, fee: 710000, bathroom: 'private', tier: 'superdeluxe', comfort: 1.3, enabled: true },
  { id: 'sd2', name: 'Super Deluxe 2-Person Room', occupants: 2, fee: 810000, bathroom: 'private', tier: 'superdeluxe', comfort: 1.3, enabled: true },
  { id: 'sd1', name: 'Super Deluxe 1-Person Room', occupants: 1, fee: 1010000, bathroom: 'private', tier: 'superdeluxe', comfort: 1.3, enabled: false },
  { id: 'special', name: 'Special Accommodation', occupants: 1, fee: 0, bathroom: 'private', tier: 'reward', comfort: 1.3, enabled: false },
];

export interface Hostel {
  id: string;
  name: string;
  gender: Gender;
  rooms: string[];
  /** Map place id. "provisional" = the CyberForgeX team still has to confirm which map pin this hostel is. */
  place: string;
  provisional?: boolean;
}

const STANDARD_ROOMS = ['p4', 'p2', 'p1', 'en1', 'en2', 'en3'];

export const HOSTELS: Hostel[] = [
  { id: 'jamaica', name: 'Jamaica', gender: 'male', rooms: STANDARD_ROOMS, place: 'h-male1' },
  { id: 'kuvuki', name: 'Kuvuki', gender: 'male', rooms: STANDARD_ROOMS, place: 'h-male2' },
  { id: 'deluxe4', name: '4-Man Deluxe', gender: 'male', rooms: ['sd4'], place: 'h-male3', provisional: true },
  { id: 'deluxe2', name: '2-Man Deluxe', gender: 'male', rooms: ['sd2'], place: 'h-male4', provisional: true },
  { id: 'mh7', name: 'Male Hall 7', gender: 'male', rooms: ['sd4', 'sd3'], place: 'h-male7' },
  { id: 'abuad', name: 'Abuad Hostel', gender: 'female', rooms: STANDARD_ROOMS, place: 'h-nfh2', provisional: true },
  { id: 'wema', name: 'Wema Hostel', gender: 'female', rooms: STANDARD_ROOMS, place: 'h-nfh1', provisional: true },
  { id: 'fh1', name: 'Female Hall 1', gender: 'female', rooms: ['sd4', 'sd2'], place: 'h-female1' },
  { id: 'fh2', name: 'Female Hall 2', gender: 'female', rooms: ['sd4', 'sd2'], place: 'h-female2' },
];

/** Test-phase capacity per hostel room type (beds). Admin-editable later. */
export const BEDS_PER_ROOM_TYPE = 240;

// ---------------------------------------------------------------- family backgrounds
export interface Background {
  id: BackgroundId;
  name: string;
  weekly: number;
  start: number;
  xp: number;
  rooms: string[];
  loan: number;
  loanWeekly: number;
  loanStartsWeek: number;
  blurb: string;
  perks: string[];
  catch: string[];
  letterMessage: string;
}

export const BACKGROUNDS: Record<BackgroundId, Background> = {
  nepo: {
    id: 'nepo', name: 'Nepo Baby', weekly: 60000, start: 150000, xp: 0.8,
    rooms: ['sd2', 'en1'], loan: 0, loanWeekly: 0, loanStartsWeek: 0,
    blurb: 'Your family is comfortable. Daddy pays for everything – as long as the grades come.',
    perks: ['₦60,000 every Monday', 'A Super Deluxe or Ensuite room', 'More starting clothes'],
    catch: ['Skills grow 20% slower', 'CGPA below 3.5 cuts your allowance by 25%', 'CGPA below 3.0 means a room downgrade'],
    letterMessage: 'Dad sent ₦60,000. "Face your books o."',
  },
  middle: {
    id: 'middle', name: 'Steady Middle', weekly: 30000, start: 40000, xp: 1.0,
    rooms: ['p2', 'p1', 'en2', 'en3'], loan: 0, loanWeekly: 0, loanStartsWeek: 0,
    blurb: 'Your family is doing okay. Your allowance covers the basics if you plan well.',
    perks: ['₦30,000 every Monday', 'A 1-Person, 2-Person or Ensuite room', 'Balanced skill growth'],
    catch: ['Little room for luxuries', 'Extra money has to come from work'],
    letterMessage: 'Mummy sent ₦30,000. "Spend it wisely."',
  },
  lapo: {
    id: 'lapo', name: 'LAPO Baby', weekly: 12000, start: 15000, xp: 1.25,
    rooms: ['p4'], loan: 50000, loanWeekly: 5000, loanStartsWeek: 3,
    blurb: 'Money is tight at home. You came to school on faith, a family loan and plenty of grit.',
    perks: ['Skills grow 25% faster', 'Campus jobs unlock earlier', 'The Grit trait: low needs hurt your mood less'],
    catch: ['Only ₦12,000 every Monday', 'A 4-Person room', 'You owe a ₦50,000 family loan (₦5,000 a week from week 3)'],
    letterMessage: 'Mummy sent ₦12,000. "Manage it, my child. E no easy."',
  },
};

// ---------------------------------------------------------------- Resumption Day questionnaire
export interface Question { q: string; options: string[] }

/** Questions 1–6: option 0 = wealthiest answer (2 points), 1 = 1 point, 2 = 0 points. Question 7 sets a trait. */
export const QUESTIONS: Question[] = [
  { q: 'How did you arrive on resumption day?', options: ['Family driver in an SUV', 'My parents drove me', 'I took a bus alone from Lagos'] },
  { q: "What's in your suitcase?", options: ['Designer clothes and a PS5', 'Clothes, a bucket and provisions', 'Two Ghana-must-go bags of garri and provisions'] },
  { q: 'Where did you go to secondary school?', options: ['An international school', 'A private school', 'A public school'] },
  { q: 'What does your family do?', options: ['They run big companies', 'Civil service or a small business', 'Market trading, farming or a struggling business'] },
  { q: 'Have you ever worked?', options: ['Never', 'A holiday job', "I've been hustling since JSS"] },
  { q: 'What phone do you have?', options: ['The latest iPhone', 'A mid-range Android', "A hand-me-down with a cracked screen"] },
  { q: 'On a free evening you would rather…', options: ['Read ahead for class', 'Gist with friends', 'Draw, sing or create something', 'Play ball at the sports centre', 'Plan a small business'] },
];

export const TRAITS = ['Bookworm', 'Social butterfly', 'Creative', 'Sporty', 'Entrepreneur'];

// ---------------------------------------------------------------- campus places (from the 53-pin campus map)
// x = metres east, y = metres north of the PTCF Amphitheatre. Real businesses are renamed.
export type PlaceKind = 'academic' | 'hostel' | 'food' | 'worship' | 'sport' | 'medical' | 'shop' | 'service' | 'landmark';

export interface Place { id: string; name: string; kind: PlaceKind; x: number; y: number; zone: number }

export const PLACES: Place[] = [
  // academic
  { id: 'ptcf', name: 'PTCF Amphitheatre', kind: 'academic', x: 1, y: -8, zone: 1 },
  { id: 'ict', name: 'ICT Building', kind: 'academic', x: -42, y: 59, zone: 1 },
  { id: 'col-pha', name: 'College of Pharmacy', kind: 'academic', x: -84, y: 107, zone: 1 },
  { id: 'col-sms', name: 'College of Social & Mgmt Sciences', kind: 'academic', x: 27, y: 151, zone: 1 },
  { id: 'col-eng', name: 'College of Engineering', kind: 'academic', x: 97, y: 65, zone: 2 },
  { id: 'col-law', name: 'College of Law', kind: 'academic', x: 145, y: -49, zone: 2 },
  { id: 'col-mhs', name: 'College of Medicine & Health Sciences', kind: 'academic', x: 83, y: -91, zone: 2 },
  { id: 'col-sci', name: 'College of Sciences', kind: 'academic', x: -2, y: -146, zone: 3 },
  { id: 'whiterock', name: 'White Rock (Admin)', kind: 'landmark', x: -162, y: -121, zone: 3 },
  { id: 'pg', name: 'Postgraduate College', kind: 'academic', x: 32, y: -589, zone: 6 },
  { id: 'planetarium', name: 'Planetarium', kind: 'landmark', x: -64, y: -600, zone: 6 },
  { id: 'hangar', name: 'Plane Hangar', kind: 'landmark', x: -183, y: -213, zone: 4 },
  // hostels
  { id: 'h-female1', name: 'Female Hall 1', kind: 'hostel', x: 80, y: 215, zone: 1 },
  { id: 'h-female2', name: 'Female Hall 2', kind: 'hostel', x: -101, y: 234, zone: 1 },
  { id: 'h-nfh1', name: 'Wema Hostel', kind: 'hostel', x: -243, y: 138, zone: 1 },
  { id: 'h-nfh2', name: 'Abuad Hostel', kind: 'hostel', x: 122, y: 264, zone: 1 },
  { id: 'h-male1', name: 'Jamaica', kind: 'hostel', x: 42, y: -268, zone: 3 },
  { id: 'h-male2', name: 'Kuvuki', kind: 'hostel', x: 174, y: -169, zone: 3 },
  { id: 'h-male3', name: '4-Man Deluxe', kind: 'hostel', x: 4, y: -336, zone: 3 },
  { id: 'h-male4', name: '2-Man Deluxe', kind: 'hostel', x: 74, y: -313, zone: 3 },
  { id: 'h-male5', name: 'Male Hall 5', kind: 'hostel', x: 114, y: -305, zone: 3 },
  { id: 'h-male7', name: 'Male Hall 7', kind: 'hostel', x: 202, y: -202, zone: 3 },
  // food & shops (renamed where they are private businesses)
  { id: 'caf1', name: 'Caf 1', kind: 'food', x: 230, y: -55, zone: 2 },
  { id: 'caf2', name: 'Caf 2', kind: 'food', x: -12, y: 252, zone: 1 },
  { id: 'caf3', name: 'Caf 3', kind: 'food', x: 296, y: -10, zone: 2 },
  { id: 'ccmall', name: 'CC Mall', kind: 'shop', x: 283, y: -4, zone: 2 },
  { id: 'skipper', name: "Skipper's Kitchen", kind: 'food', x: 274, y: -18, zone: 2 },
  { id: 'blendhut', name: 'Blend Hut', kind: 'food', x: 286, y: -14, zone: 2 },
  { id: 'spice', name: 'Spice Corner', kind: 'food', x: -74, y: 182, zone: 1 },
  { id: 'medcaf', name: 'Med Caf', kind: 'food', x: 467, y: -272, zone: 5 },
  { id: 'medmall', name: 'Med Mall', kind: 'shop', x: 470, y: -530, zone: 5 },
  { id: 'deli', name: 'Corner Deli', kind: 'food', x: 468, y: -523, zone: 5 },
  { id: 'bank1', name: 'Campus Bank', kind: 'service', x: 495, y: -522, zone: 5 },
  { id: 'bank2', name: 'Gate Bank', kind: 'service', x: -433, y: -277, zone: 4 },
  // worship, sport, other
  { id: 'owolabi', name: 'Owolabi Hall (Mosque)', kind: 'worship', x: 257, y: 33, zone: 2 },
  { id: 'belgore', name: 'Alfa Belgore Hall (Church)', kind: 'worship', x: 239, y: 129, zone: 2 },
  { id: 'tdc', name: 'TDC Sports Centre', kind: 'sport', x: -111, y: -276, zone: 3 },
  { id: 'pavilion', name: 'Pavilion (Sports Field)', kind: 'sport', x: -390, y: -435, zone: 4 },
  { id: 'inn', name: 'Campus Inn', kind: 'landmark', x: -521, y: -432, zone: 4 },
  { id: 'gate', name: 'Main Gate', kind: 'landmark', x: -513, y: -487, zone: 4 },
  { id: 'fire', name: 'Fire Station', kind: 'service', x: 182, y: -311, zone: 3 },
  { id: 'monastery', name: 'Monastery', kind: 'worship', x: 158, y: -335, zone: 3 },
  { id: 'helipad', name: 'Helipad', kind: 'landmark', x: 105, y: -453, zone: 6 },
  // medical side
  { id: 'hospital', name: 'Health Centre (Teaching Hospital)', kind: 'medical', x: 317, y: -460, zone: 5 },
  { id: 'clinsci', name: 'Clinical Sciences Building', kind: 'academic', x: 455, y: -369, zone: 5 },
];

export const PLACE_BY_ID: Record<string, Place> = Object.fromEntries(PLACES.map((p) => [p.id, p]));

// ---------------------------------------------------------------- needs
export const NEEDS = ['hunger', 'energy', 'hygiene', 'bladder', 'fun', 'social', 'stress'] as const;
export type NeedId = (typeof NEEDS)[number];
export type Needs = Record<NeedId, number>;

export const NEED_LABELS: Record<NeedId, string> = {
  hunger: 'Hunger', energy: 'Energy', hygiene: 'Hygiene', bladder: 'Bladder', fun: 'Fun', social: 'Social', stress: 'Stress',
};

/** Change per real hour while awake. Stress rises (higher = worse); all others fall. */
export const AWAKE_RATES: Needs = { hunger: -14, energy: -5, hygiene: -4, bladder: -10, fun: -6, social: -5, stress: 1.5 };
/** Change per real hour while asleep (energy restores, scaled by room comfort). */
export const SLEEP_RATES: Needs = { hunger: -4, energy: 12.5, hygiene: -1, bladder: -3, fun: 0, social: 0, stress: -4 };

export const START_NEEDS: Needs = { hunger: 80, energy: 85, hygiene: 90, bladder: 85, fun: 70, social: 60, stress: 20 };

// ---------------------------------------------------------------- food
export interface FoodItem { id: string; name: string; price: number; effects: Partial<Needs> }

const MEALS: FoodItem[] = [
  { id: 'jollof', name: 'Jollof rice & chicken', price: 2200, effects: { hunger: 50, fun: 6 } },
  { id: 'friedrice', name: 'Fried rice & turkey', price: 2500, effects: { hunger: 52, fun: 6 } },
  { id: 'amala', name: 'Amala & ewedu with beef', price: 1800, effects: { hunger: 48, fun: 4 } },
  { id: 'poundo', name: 'Pounded yam & egusi', price: 2300, effects: { hunger: 55, energy: -3 } },
  { id: 'beans', name: 'Beans & dodo', price: 1200, effects: { hunger: 40 } },
  { id: 'spag', name: 'Spaghetti & egg', price: 1300, effects: { hunger: 38 } },
  { id: 'breadegg', name: 'Bread & egg', price: 800, effects: { hunger: 25 } },
  { id: 'moimoi', name: 'Moi moi & pap', price: 900, effects: { hunger: 28 } },
];
const SNACKS: FoodItem[] = [
  { id: 'meatpie', name: 'Meat pie', price: 700, effects: { hunger: 15, fun: 2 } },
  { id: 'puffpuff', name: 'Puff-puff (5)', price: 400, effects: { hunger: 10, fun: 3 } },
  { id: 'zobo', name: 'Zobo', price: 300, effects: { fun: 4, bladder: -8 } },
  { id: 'malt', name: 'Malt', price: 500, effects: { fun: 5, energy: 3, bladder: -8 } },
];
const SMOOTHIES: FoodItem[] = [
  { id: 'smoothie', name: 'Fruit smoothie', price: 1500, effects: { hunger: 12, fun: 8, energy: 4, bladder: -10 } },
  { id: 'parfait', name: 'Yoghurt parfait', price: 1800, effects: { hunger: 18, fun: 8 } },
];

const priced = (items: FoodItem[], factor: number) => items.map((i) => ({ ...i, price: Math.round((i.price * factor) / 50) * 50 }));

export const MENUS: Record<string, FoodItem[]> = {
  caf1: priced([...MEALS, ...SNACKS], 1.0),
  caf2: priced([...MEALS.slice(0, 6), ...SNACKS], 0.95),
  caf3: priced([...MEALS, ...SNACKS], 1.1),
  medcaf: priced([...MEALS.slice(0, 5), ...SNACKS], 1.05),
  spice: priced([MEALS[0], MEALS[1], MEALS[4], ...SNACKS.slice(0, 2)], 1.15),
  skipper: priced([MEALS[1], MEALS[0], MEALS[5], ...SNACKS], 1.25),
  blendhut: SMOOTHIES,
  deli: priced([MEALS[6], MEALS[5], ...SNACKS], 1.2),
  ccmall: priced(SNACKS, 1.1),
  medmall: priced(SNACKS, 1.1),
};

// ---------------------------------------------------------------- actions
export interface ActionDef {
  id: string;
  label: string;
  seconds: number;
  effects: Partial<Needs>;
  xp?: number;
  /** Where it can be done. 'own-hostel' and 'own-college' depend on the character. */
  where: PlaceKind[] | 'own-hostel' | 'own-college' | 'any';
  /** Only during lecture hours (weekdays 8:00–17:00 WAT). */
  lectureHours?: boolean;
}

export const ACTIONS: ActionDef[] = [
  { id: 'nap', label: 'Take a nap', seconds: 20, effects: { energy: 10, stress: -4 }, where: 'own-hostel' },
  { id: 'shower', label: 'Have a bath', seconds: 20, effects: { hygiene: 60 }, where: 'own-hostel' },
  { id: 'toilet', label: 'Use the toilet', seconds: 8, effects: { bladder: 100 }, where: 'own-hostel' },
  { id: 'relax', label: 'Relax and gist with roommates', seconds: 15, effects: { fun: 12, social: 12, stress: -8 }, where: 'own-hostel' },
  { id: 'study-room', label: 'Read in your room', seconds: 30, effects: { stress: 4, energy: -3, fun: -3 }, xp: 5, where: 'own-hostel' },
  { id: 'class', label: 'Attend class', seconds: 45, effects: { stress: 6, energy: -6, social: 8 }, xp: 12, where: 'own-college', lectureHours: true },
  { id: 'study', label: 'Study', seconds: 30, effects: { stress: 4, energy: -4, fun: -2 }, xp: 6, where: ['academic'] },
  { id: 'restroom', label: 'Use the restroom', seconds: 8, effects: { bladder: 100 }, where: ['academic', 'food', 'shop', 'worship', 'sport', 'medical'] },
  { id: 'hangout', label: 'Hang out with people here', seconds: 20, effects: { social: 14, fun: 6 }, where: 'any' },
  { id: 'workout', label: 'Work out', seconds: 30, effects: { fun: 15, energy: -10, hygiene: -20, stress: -15 }, where: ['sport'] },
  { id: 'ball', label: 'Play basketball', seconds: 30, effects: { fun: 25, social: 15, energy: -12, hygiene: -20, stress: -10 }, where: ['sport'] },
  { id: 'worship', label: 'Quiet time / service', seconds: 30, effects: { stress: -20, social: 5 }, where: ['worship'] },
  { id: 'browse', label: 'Window shop', seconds: 15, effects: { fun: 8 }, where: ['shop'] },
  { id: 'checkup', label: 'Get a check-up', seconds: 20, effects: { stress: -6 }, where: ['medical'] },
];

export const ACTION_BY_ID: Record<string, ActionDef> = Object.fromEntries(ACTIONS.map((a) => [a.id, a]));

/** Seconds it takes to eat a meal bought at a food place. */
export const EAT_SECONDS = 15;

// ---------------------------------------------------------------- avatar
export const SKIN_TONES = ['#3B2219', '#4A2B1F', '#5C3624', '#6B3F2A', '#7A4A31', '#8A5639', '#996342', '#A8714C', '#B57F58', '#C28D66', '#CF9C76', '#DDAE89'];
export const HAIR_COLOURS = ['#14100E', '#2B1B12', '#4A2A17', '#7A3B1C', '#B0702E', '#8C1C2B', '#D9C3A0'];
export const HAIR_STYLES_MALE = ['lowcut', 'fade', 'waves', 'twists', 'afro', 'dreads'] as const;
export const HAIR_STYLES_FEMALE = ['afro', 'puff', 'braids', 'cornrows', 'bun', 'headwrap', 'bone', 'twists'] as const;
export const OUTFIT_COLOURS = ['#6E1F2A', '#B5482A', '#1C3346', '#4F7A3A', '#2A1A17', '#F6E4CC', '#8FB3CF', '#D9A441'];

export interface AvatarRecipe {
  v: 1;
  skin: number;
  hair: string;
  hairColour: number;
  outfit: number;
  glasses: boolean;
  facial: 'none' | 'moustache' | 'beard';
}

export const NAME_RULE = /^[A-Za-z][A-Za-z' -]{1,29}$/;
export const USERNAME_RULE = /^[A-Za-z0-9_]{3,24}$/;
export const MIN_AGE = 16;
export const ADULT_AGE = 18;
