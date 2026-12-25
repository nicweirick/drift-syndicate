import type { MissionDefinition } from './MissionDefinitions';

/**
 * All 10 Stage 2 missions: **Dolomites & Venice**
 * - Mountain hairpin touges & high-altitude snow passes (Dolomites Pass, Cortina Alpine)
 * - Canal-side alleys, stone bridges & vault heists (Venice Grand Canal, Rialto Vaults)
 * - Centered on Piazza San Marco (0, 0)
 *
 * Every start point, checkpoint, and safehouse is placed on wide road arterials and
 * further validated via `ensureClearOfColliders(colliders)` when Stage 2 loads.
 */
export const STAGE_2_MISSIONS: MissionDefinition[] = [
  {
    id: 's2-san-marco-drift',
    title: 'San Marco Drift Gala',
    subtitle: 'Hold DRIFT + steer around Piazza San Marco! (Peach ring = 1.5×)',
    fixerName: 'ELENA',
    fixerQuote:
      'ELENA: Welcome to Venice! Light up Piazza San Marco — drift $1,600 before the gondolas dock!',
    winQuote:
      'ELENA: Bravissimo! Half of Venice just heard your tires echo off the campanile!',
    failQuote:
      'ELENA: Keep the slide wide on the peach ring — San Marco rewards big angles!',
    bustedQuote:
      'ELENA: Lagoon Polizia crashed the gala! Shake it off and slide back to the square.',
    chapter: 1,
    difficulty: 1,
    type: 'drift',
    district: 'sakura',
    districtLabel: 'Piazza San Marco',
    startPoint: { x: 0, z: 44 }, // South arc of center Piazza San Marco ring
    color: '#d9534f',
    reward: 1400,
    timeLimit: 55,
    driftTarget: 1600,
  },
  {
    id: 's2-canal-courier',
    title: 'Grand Canal Express',
    subtitle: 'Drive through all 6 glowing gold canal & bridge arches!',
    fixerName: 'VEX',
    fixerQuote:
      'VEX: Sealed Venetian glass crate. Six canal-side drops across the stone bridges. Stay dry!',
    winQuote:
      'VEX: Not a single cracked pane across six bridges — clean Venetian courier work.',
    failQuote:
      'VEX: Clock ran dry by the canal! Carry more speed off the stone bridge exits.',
    bustedQuote:
      'VEX: Polizia blocked the bridge toll! Weave the side alleys next run.',
    chapter: 1,
    difficulty: 1,
    type: 'courier',
    district: 'coastal',
    districtLabel: 'Venice Grand Canal',
    startPoint: { x: -180, z: 142 },
    color: '#2463a8',
    reward: 1600,
    timeLimit: 70,
    checkpoints: [
      { x: -180, z: 90, label: 'Accademia Bridge Drop', radius: 15 },
      { x: -90, z: 90, label: 'Canal Alley Turn', radius: 15 },
      { x: -90, z: 180, label: 'Gondola Quay Drop', radius: 15 },
      { x: 0, z: 180, label: 'Rialto Crossing', radius: 15 },
      { x: 90, z: 180, label: 'Arsenal Waterfront', radius: 15 },
      { x: 180, z: 264, label: 'Lagoon Pier Finish', radius: 17 },
    ],
  },
  {
    id: 's2-gondola-havoc',
    title: 'Venice Market Havoc',
    subtitle: 'Smash 18 canal crates, carnival stalls & barriers!',
    fixerName: 'RICKY',
    fixerQuote:
      'RICKY: Carnival setup left wooden crates and market barriers everywhere — time for an Italian Job!',
    winQuote:
      'RICKY: Confetti and splinters from Rialto to San Marco — pure Venetian chaos!',
    failQuote:
      'RICKY: Too polite around the market stalls! Aim for the dense quay clusters.',
    bustedQuote:
      'RICKY: Canal watch called the Polizia! Worth every flying crate though.',
    chapter: 1,
    difficulty: 1,
    type: 'smash',
    district: 'docks',
    districtLabel: 'Venice & Rialto',
    startPoint: { x: 180, z: 0 },
    color: '#e08a2e',
    reward: 1500,
    timeLimit: 55,
    smashTarget: 18,
  },
  {
    id: 's2-passo-stelvio-touge',
    title: 'Dolomites Hairpin Touge',
    subtitle: 'Hit all 7 gold mountain gates + drift $900 down the snow pass!',
    fixerName: 'DANTE',
    fixerQuote:
      'DANTE: Seven alpine hairpins above the clouds. Clip every gold gate and leave warm smoke on the snow!',
    winQuote:
      'DANTE: Pure mountain poetry! You carved the Dolomites like a rally champion.',
    failQuote:
      'DANTE: Hold the drift deeper through the snow switchbacks — the pass forgives no hesitation.',
    bustedQuote:
      'DANTE: Alpine Polizia pinned you at the summit! Fire Nitro out of the hairpins.',
    chapter: 2,
    difficulty: 2,
    type: 'touge',
    district: 'downtown',
    districtLabel: 'Dolomites Pass',
    startPoint: { x: -270, z: -270 },
    color: '#2ea3b2',
    reward: 2200,
    timeLimit: 70,
    driftTarget: 900,
    checkpoints: [
      { x: -180, z: -270, label: 'Stelvio Hairpin 1', radius: 15 },
      { x: -138, z: -180, label: 'Glacier Switchback', radius: 15 },
      { x: -90, z: -180, label: 'Snow Pine Apex', radius: 15 },
      { x: -90, z: -90, label: 'Timber Tunnel Gate', radius: 15 },
      { x: -180, z: -90, label: 'Chalet Overlook', radius: 15 },
      { x: -180, z: 0, label: 'Valley Descent', radius: 16 },
      { x: -90, z: 0, label: 'San Marco Foothills', radius: 17 },
    ],
  },
  {
    id: 's2-alpine-stunts',
    title: 'Alpine Ridge Sky-Jumps',
    subtitle: 'Hit 3 glowing gold ramps for 20m+ snow & canal air!',
    fixerName: 'DANTE',
    fixerQuote:
      'DANTE: Three massive alpine & bridge kickers, 20 meters minimum each. Launch over the Dolomites!',
    winQuote:
      'DANTE: Ski-jump distance on four wheels! The chalet crowd is losing its mind!',
    failQuote:
      'DANTE: Hit Nitro right before the ramp lip — 20 meters needs full boost!',
    bustedQuote:
      'DANTE: Polizia waited at the landing zone! Keep full throttle on touchdown.',
    chapter: 2,
    difficulty: 2,
    type: 'stunt',
    district: 'sakura',
    districtLabel: 'Cortina & Canals',
    startPoint: { x: 180, z: -134 },
    color: '#f0b429',
    reward: 2400,
    timeLimit: 85,
    stuntTargetCount: 3,
    stuntMinMeters: 20,
  },
  {
    id: 's2-cortina-duel',
    title: 'Cortina Snow Pass Duel',
    subtitle: 'Beat Elena through all 8 alpine & canal gold gates!',
    fixerName: 'ELENA',
    fixerQuote:
      'ELENA: From Cortina snow peaks down to the Venice Grand Canal — 8 gates, winner takes $3,200!',
    winQuote:
      'ELENA: Unbelievable line down the pass — you earned every lira of that purse.',
    failQuote:
      'ELENA: Caught my snow spray at the bridge! Tune up and rematch me anytime.',
    bustedQuote:
      'ELENA: Polizia broke up our alpine duel — dodge the interceptors next run!',
    chapter: 2,
    difficulty: 2,
    type: 'race',
    district: 'sakura',
    districtLabel: 'Cortina → Venice',
    startPoint: { x: 180, z: -270 },
    color: '#2463a8',
    reward: 3200,
    timeLimit: 95,
    podiumRewards: [3200],
    rivals: [
      {
        id: 'elena',
        name: 'ELENA',
        carId: 'valkyrie-outrun',
        color: '#c94c7c',
        skill: 0.98,
        laneOffset: 4.5,
      },
    ],
    checkpoints: [
      { x: 90, z: -270, label: 'Cortina Ridge Gate', radius: 16 },
      { x: 0, z: -270, label: 'Alpine Summit', radius: 16 },
      { x: 0, z: -180, label: 'Pine Valley Hairpin', radius: 16 },
      { x: -138, z: -180, label: 'Dolomites Spur', radius: 16 },
      { x: -180, z: 0, label: 'Lagoon Causeway', radius: 16 },
      { x: -180, z: 142, label: 'Grand Canal Entry', radius: 16 },
      { x: 0, z: 180, label: 'Rialto Bridge Sprint', radius: 16 },
      { x: 142, z: 180, label: 'Arsenal Finish', radius: 18 },
    ],
  },
  {
    id: 's2-rialto-heist',
    title: 'The Rialto Vault Heist',
    subtitle: 'Gold bars loaded by the canal! Shake Polizia, then hit ⌂ Chalet!',
    fixerName: 'MARCO',
    fixerQuote:
      'MARCO: Venetian vault is cracked! Ditch the 3★ Polizia through the alleys and climb to the Dolomites Chalet!',
    winQuote:
      'MARCO: Gold stacked beside the fireplace! Greatest Veneto heist in fifty years!',
    failQuote:
      'MARCO: Too slow escaping the lagoon — blast up the pass once the sirens fade!',
    bustedQuote:
      'MARCO: Polizia cornered you by Rialto! Ram a cruiser for a Takedown and run it back!',
    chapter: 3,
    difficulty: 2,
    type: 'getaway',
    district: 'docks',
    districtLabel: 'Rialto Vaults',
    startPoint: { x: 180, z: 142 },
    color: '#d4533b',
    reward: 2800,
    timeLimit: 120,
    initialHeatStars: 3,
    requireHeatClear: true,
    safehousePoint: {
      x: -180,
      z: -270,
      label: 'Dolomites Chalet Safehouse',
      radius: 18,
    },
  },
  {
    id: 's2-veneto-turf',
    title: 'Lagoon & Summit Run',
    subtitle: 'Hit all 5 gold drop arches from peaks to canals under pursuit!',
    fixerName: 'THE BOSS',
    fixerQuote:
      'THE BOSS: Five Veneto drops across snow passes and canal quays with Polizia hot on your bumper.',
    winQuote:
      'THE BOSS: Alps to lagoon — the entire Veneto belongs to the Syndicate now.',
    failQuote:
      'THE BOSS: Missed the window. Keep your Nitro charged for the uphill climbs.',
    bustedQuote:
      'THE BOSS: Never stop moving on a 2★ Veneto run. Shake them off and retry.',
    chapter: 3,
    difficulty: 3,
    type: 'turf',
    district: 'downtown',
    districtLabel: 'Alps & Venice',
    startPoint: { x: -90, z: 0 },
    color: '#c94c7c',
    reward: 3400,
    timeLimit: 100,
    initialHeatStars: 2,
    checkpoints: [
      { x: -180, z: -270, label: 'Dolomites Summit Drop', radius: 16 },
      { x: 180, z: -270, label: 'Cortina Chalet Drop', radius: 16 },
      { x: 180, z: 0, label: 'San Marco East Drop', radius: 16 },
      { x: 180, z: 264, label: 'Rialto Vault Drop', radius: 16 },
      { x: -180, z: 264, label: 'Grand Canal Quay Drop', radius: 18 },
    ],
  },
  {
    id: 's2-dolomites-rampage',
    title: 'Veneto Alpine Rampage',
    subtitle: 'Smash 10 snow barriers, market crates & cones!',
    fixerName: 'THE BOSS',
    fixerQuote:
      'THE BOSS: Wreck 10 barriers, blitz 4 mountain traps at 3★ heat, shake Polizia, and drift $650!',
    winQuote:
      'THE BOSS: Avalanches in the Dolomites, sirens in Venice — absolute mastery.',
    failQuote:
      'THE BOSS: Almost sealed the chain. Commit to all three stages without lifting!',
    bustedQuote:
      'THE BOSS: Three-star alpine Polizia boxed you in. Dish out Takedowns next run!',
    chapter: 4,
    difficulty: 3,
    type: 'chain',
    district: 'downtown',
    districtLabel: 'Cross-Veneto',
    startPoint: { x: 0, z: -180 },
    color: '#d9534f',
    reward: 4200,
    timeLimit: 135,
    chainConfig: {
      stage1SmashTarget: 10,
      stage1HeatStars: 2,
      stage2Checkpoints: [
        { x: -180, z: -138, label: 'Stelvio Hairpin Trap', radius: 16 },
        { x: 180, z: -134, label: 'Cortina Ridge Gate', radius: 16 },
        { x: 180, z: 142, label: 'Rialto Bridge Trap', radius: 16 },
        { x: -180, z: 142, label: 'Grand Canal Escape', radius: 17 },
      ],
      stage2HeatStars: 3,
      stage3DriftTarget: 650,
    },
  },
  {
    id: 's2-veneto-gp',
    title: 'Dolomites & Venice GP',
    subtitle: 'Finish top 3 across the 10-gate Alps-to-Lagoon championship!',
    fixerName: 'ELENA',
    fixerQuote:
      'ELENA: Four elite rides, ten gates spanning snowy Dolomites hairpins and Venice bridges. 1st wins $5,500!',
    winQuote:
      'ELENA: Champion of the Alps & Lagoon! Prosecco on the Grand Canal tonight!',
    failQuote:
      'ELENA: Fourth place on the lagoon! Max out your upgrades and take back the podium.',
    bustedQuote:
      'ELENA: Polizia red-flagged the Veneto GP! Line back up on the grid!',
    chapter: 4,
    difficulty: 3,
    type: 'race',
    district: 'sakura',
    districtLabel: 'Alps & Lagoon Circuit',
    startPoint: { x: 0, z: -295 },
    color: '#f0b429',
    reward: 5500,
    timeLimit: 145,
    podiumRewards: [5500, 2800, 1400],
    rivals: [
      {
        id: 'elena',
        name: 'ELENA',
        carId: 'kuro-gt',
        color: '#c94c7c',
        skill: 0.99,
        laneOffset: -4.6,
      },
      {
        id: 'dante',
        name: 'DANTE',
        carId: 'valkyrie-outrun',
        color: '#2ea3b2',
        skill: 0.96,
        laneOffset: 4.6,
      },
      {
        id: 'boss',
        name: 'THE BOSS',
        carId: 'phantom-v12',
        color: '#f0b429',
        skill: 1.05,
        laneOffset: 0,
      },
    ],
    checkpoints: [
      { x: -180, z: -360, label: 'Dolomites Summit Straight', radius: 16 },
      { x: -222, z: -180, label: 'Stelvio Hairpin', radius: 16 },
      { x: -180, z: 0, label: 'Alpine Valley Gate', radius: 16 },
      { x: -270, z: 180, label: 'West Lagoon Bridge', radius: 16 },
      { x: -180, z: 264, label: 'Grand Canal Promenade', radius: 16 },
      { x: 0, z: 264, label: 'Rialto Crossing', radius: 16 },
      { x: 180, z: 295, label: 'Venetian Arsenal Quay', radius: 16 },
      { x: 180, z: 0, label: 'San Marco Boulevard', radius: 16 },
      { x: 180, z: -270, label: 'Cortina Climb', radius: 16 },
      { x: 0, z: -44, label: 'Piazza San Marco Finish', radius: 18 },
    ],
  },
];
