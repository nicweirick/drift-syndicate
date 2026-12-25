export type GuideCategoryId =
  | 'controls'
  | 'drifting'
  | 'economy'
  | 'missions'
  | 'postcards'
  | 'garage'
  | 'polizia';

export interface GuideCard {
  category: GuideCategoryId;
  title: string;
  badge?: string;
  bullets: string[];
  keywords: string;
}

export interface GuideTab {
  id: 'all' | GuideCategoryId;
  label: string;
}

export const GUIDE_TABS: GuideTab[] = [
  { id: 'all', label: 'All' },
  { id: 'controls', label: 'Controls' },
  { id: 'drifting', label: 'Drifting' },
  { id: 'economy', label: 'Cash & NOS' },
  { id: 'missions', label: 'Missions' },
  { id: 'postcards', label: 'Postcards' },
  { id: 'garage', label: 'Garage' },
  { id: 'polizia', label: 'Polizia' },
];

export const GUIDE_CARDS: GuideCard[] = [
  {
    category: 'controls',
    title: 'Mobile & Touch Controls',
    badge: 'TOUCH',
    keywords: 'stick thumbstick buttons steering auto gas brake reverse drift nos camera cam pause',
    bullets: [
      'Use the 360° Left Stick to point where you want to go, or toggle L / R Buttons in Pause → Settings.',
      'Auto-Gas is ON by default at 62% cruise speed. Adjust it from 35% to 100% (or turn it OFF) anytime.',
      'Hold DRIFT SLIDE to kick the tail out around corners; tap NOS BOOST for a burst of speed.',
      'Tap CAM (ISO / CHASE) to switch between classic isometric and follow-behind chase camera.',
      'Tap ⏸ in the top-right corner to pause, adjust settings, open the Missions Log, or restart a job.',
    ],
  },
  {
    category: 'controls',
    title: 'Desktop Keyboard Controls',
    badge: 'KEYS',
    keywords: 'wasd arrow keys space shift c q e g r m esc p keyboard',
    bullets: [
      'WASD / Arrow Keys — Drive, steer, and brake/reverse.',
      'SPACE — Handbrake Drift.   SHIFT — Nitro Boost (NOS).',
      'C — Toggle Isometric / Follow-Behind Camera.   Q / E — Switch Riviera FM station.',
      'G — Open Syndicate Garage & 3D Showroom.   R — Reset car back onto the road.',
      'M — Mute / Unmute audio.   ESC / P — Pause & Settings.',
    ],
  },
  {
    category: 'drifting',
    title: 'Drifting, Multipliers & Rings',
    badge: 'DRIFT',
    keywords: 'drift multiplier angle rings zone coral combo grace timer bank',
    bullets: [
      'Hold DRIFT while turning to slide. Wider angles and higher speed earn cash faster.',
      'The 4 gold rings next to your speedometer fill your live multiplier from 1× up to 5×.',
      'Drift inside coral-terracotta Drift Zone rings (like Piazza Trevi) for a 1.5× Zone Bonus.',
      'Straighten out cleanly to bank your live drift cash; a heavy wall crash cancels an unbanked slide.',
    ],
  },
  {
    category: 'drifting',
    title: 'Skill Combos & PRO 1.5× Mode',
    badge: 'PRO',
    keywords: 'transition wall tap pro 1.5x countersteer loose balanced tight handling',
    bullets: [
      'TRANSITION (+$150): Switch cleanly from a left drift to a right drift (or back) within 1.25s.',
      'WALL TAP (+$200): Slide your rear bumper close to a barrier without colliding while drifting.',
      'Choose TIGHT, BALANCED, LOOSE, or PRO 1.5× in Pause → Settings.',
      'PRO 1.5× cuts automatic drift assist by ~60% so you can countersteer for +50% drift cash!',
    ],
  },
  {
    category: 'economy',
    title: 'Cash, Bullion & Power-Ups',
    badge: 'CASH',
    keywords: 'money cash bullion gold bar magnet shield 2x double nitro refill powerup',
    bullets: [
      'Collect gleaming Gold Bullion stacks across all 4 districts for instant +$75 cash.',
      'Power-up orbs grant Magnet (pulls nearby bullion), Shield (absorbs crashes), or 2× Cash.',
      'Smashing hay bales, cones, crates, and landing stunt ramp jumps also pays bonus cash.',
      'Your Bank cash saves automatically in your browser / device storage.',
    ],
  },
  {
    category: 'economy',
    title: 'Nitro Boost (NOS)',
    badge: 'NOS',
    keywords: 'nitro nos boost tank speed flame upgrade',
    bullets: [
      'Hold NOS / SHIFT for rapid acceleration, higher top speed, and bigger stunt ramp launches.',
      'Drifting and landing clean jumps recharge your Nitro tank automatically.',
      'Upgrade NITRO TANK (Lv 0–3) in Garage → Tune & Style for more boost power and capacity.',
      'Ramming a Polizia cruiser while boosting triggers an instant Takedown!',
    ],
  },
  {
    category: 'missions',
    title: '4-Chapter Story Arc & Medals',
    badge: 'STORY',
    keywords: 'missions jobs chapters medals bronze silver gold ace ghost split delta',
    bullets: [
      '10 street jobs are organized into 4 Italian Job chapters: Ch. I Piazza Trevi Rookie through Ch. IV The Riviera Grand Prix.',
      'Drive into any glowing gold ★ ring on the map, or tap JOBS / MISSIONS LOG to start or replay any job.',
      'Finish faster to earn Bronze, Silver, Gold, or ★ Ace medals and beat each chapter for bonus cash ($800–$3,500).',
      'Timed jobs spawn a translucent gold Ghost Car (your PB or Gold pace) with live split deltas (-0.42s ahead / +0.31s behind).',
    ],
  },
  {
    category: 'missions',
    title: 'Story Time-of-Day Progression',
    badge: 'SKY',
    keywords: 'time of day sunset dusk night day progression lighting auto golden hour',
    bullets: [
      'As you complete missions, the Riviera sky advances automatically: 0–2 Day → 3–5 Golden Hour → 6–8 Dusk → 9+ Full Night.',
      'You can also override Time of Day anytime in Pause → Settings (Day / Sunset / Night / Auto).',
      'Headlights, villa windows, streetlamps, Trevi Fountain uplights, and Neon Underglow shine brightest at Dusk & Night.',
    ],
  },
  {
    category: 'postcards',
    title: 'Daily Riviera Postcards & Streak',
    badge: 'DAILY',
    keywords: 'daily postcard streak aperitivo bonus collection stamp ☀',
    bullets: [
      'Tap the ☀ badge on the HUD or open the DAILY tab to see today’s 3 bite-sized Riviera goals.',
      'Each completed goal pays an instant bonus ($250–$300) and fills your Daily Postcard.',
      'Complete all 3 goals to stamp the postcard, build your daily streak, and earn a +$1,000 Aperitivo Bonus!',
    ],
  },
  {
    category: 'postcards',
    title: 'Stunt Ramps & Golden Sky Rings',
    badge: 'STUNT',
    keywords: 'ramp jump big air sky rings jackpot 400 longest jump',
    bullets: [
      '8 striped Grand Prix stunt ramps are placed on wide boulevards across all 4 districts (marked ▲ on the minimap).',
      'Hit a ramp at speed or with NOS to launch big air and chase your Longest Jump record.',
      '3 glowing golden Sky Rings float in an arc above each ramp (+$75 each). Clear all 3 in one jump for a +$400 SKY JACKPOT!',
    ],
  },
  {
    category: 'garage',
    title: 'Garage, Tuning & 3D Showroom',
    badge: 'CARS',
    keywords: 'garage cars showroom upgrade engine drift kit nitro armor spoiler underglow smoke paint',
    bullets: [
      'Preview every car on the live 3D spinning showroom turntable — drag to spin and toggle Day/Night to inspect underglow.',
      'All 8 Riviera paint swatches are FREE on every unlocked car.',
      'Buy Lv 0–3 upgrades (Engine, Drift Kit, Nitro Tank, Armor Cage) plus Spoilers, Neon Underglow, and 6 Tire Smoke palettes.',
      'Armor Cage boosts crash resistance so you can keep huge drifts alive after minor bumps.',
    ],
  },
  {
    category: 'garage',
    title: 'Free 60s Test Drive & Cooldown',
    badge: 'TEST',
    keywords: 'test drive 60s cooldown locked car buy now',
    bullets: [
      'Tap TEST 60s on any locked car in the Garage to take it to the streets free for 60 seconds.',
      'A floating countdown bar lets you tap BUY NOW while driving; when time ends, your previous owned car returns automatically.',
      'Each car has a 60-minute cooldown after a test drive before you can test it again (persists across reloads).',
    ],
  },
  {
    category: 'polizia',
    title: 'Polizia: How Heat & Stars Work',
    badge: 'HEAT',
    keywords: 'polizia police heat stars wanted pursuit busted siren meter bail',
    bullets: [
      'Smashing street props (+0.2 heat), hard traffic bumps (+0.25 heat), and heist alarms build your Heat meter from 0 to 4★.',
      'Small misdemeanor heat (below 1★) cools down slowly on its own if you stay out of trouble.',
      'At 1★–4★, up to 1 Polizia cruiser per star joins the chase and flanks ahead.',
      'BUSTED: If an active cruiser pins you within 9m while you’re under 14 km/h for 3.2s, you’re busted (up to $150 bail & mission retry).',
    ],
  },
  {
    category: 'polizia',
    title: 'How to Shake the Polizia',
    badge: 'ESCAPE',
    keywords: 'escape evade lose cops safe distance 65m 6.5s takedown clean getaway safehouse heat clear',
    bullets: [
      'Keep moving and break away: once every active cruiser is more than 65m away (OUTRUN >65m), your meter flips to ESCAPE.',
      'Hold that distance for 6.5 continuous seconds to clear all stars and earn a +$250 per star Clean Getaway Bonus! If spotted inside 65m, the bar drains 2.5× faster.',
      'TAKEDOWN (+$250): Ram an operational cruiser at high speed, with NOS, or in a heavy car to spin it out for 3.8s — disabled cruisers cannot bust you or block your escape.',
      'Grabbing a Heat Clear power-up orb instantly drops 2 wanted stars.',
      'In heist jobs (The Riviera Bullion Job), the ⌂ Safehouse stays locked until you reach 0★, then turns pulsing turquoise on the minimap.',
    ],
  },
];
