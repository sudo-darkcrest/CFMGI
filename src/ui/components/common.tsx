import { useMemo, useState, type ReactNode } from 'react';
import type { Team } from '../../engine/types';
import { prestigeStars } from '../../engine/team';

/* ---------- team logo: generated from the team's colors, or a custom upload ---------- */

export const SHAPES = [
  // shield, circle, diamond, hexagon, pennant, rounded square, octagon, star badge, oval, banner
  'M50 4 L92 18 L88 62 Q80 86 50 98 Q20 86 12 62 L8 18 Z',
  'M50 4 A46 46 0 1 1 49.9 4 Z',
  'M50 2 L98 50 L50 98 L2 50 Z',
  'M27 6 L73 6 L96 50 L73 94 L27 94 L4 50 Z',
  'M6 10 L94 10 L94 62 L50 96 L6 62 Z',
  'M20 6 H80 Q94 6 94 20 V80 Q94 94 80 94 H20 Q6 94 6 80 V20 Q6 6 20 6 Z',
  'M32 4 H68 L96 32 V68 L68 96 H32 L4 68 V32 Z',
  'M50 2 L62 30 L94 32 L70 54 L78 92 L50 74 L22 92 L30 54 L6 32 L38 30 Z',
  'M50 8 C82 8 96 30 96 50 C96 70 82 92 50 92 C18 92 4 70 4 50 C4 30 18 8 50 8 Z',
  'M4 14 H96 L84 50 L96 86 H4 L16 50 Z',
];

/** Picture marks for the logo sheet (drawn in the second color). */
export const ICONS = [
  'M50 18 L58 40 L82 40 L63 54 L70 77 L50 63 L30 77 L37 54 L18 40 L42 40 Z', // star
  'M56 14 L30 54 L48 54 L42 86 L70 44 L52 44 Z', // bolt
  'M22 68 L22 34 L36 50 L50 28 L64 50 L78 34 L78 68 Z', // crown
  'M14 74 L40 34 L52 52 L62 40 L86 74 Z', // mountain
  'M50 14 C62 34 74 42 70 62 C67 78 56 84 50 84 C40 84 30 76 30 62 C30 50 40 44 42 32 C48 40 50 46 50 52 C56 44 54 30 50 14 Z', // flame
  'M50 52 C64 52 72 66 68 74 C64 82 36 82 32 74 C28 66 36 52 50 52 Z M23 44 a7 9 0 1 0 14 0 a7 9 0 1 0 -14 0 Z M36 32 a7 9 0 1 0 14 0 a7 9 0 1 0 -14 0 Z M50 32 a7 9 0 1 0 14 0 a7 9 0 1 0 -14 0 Z M63 44 a7 9 0 1 0 14 0 a7 9 0 1 0 -14 0 Z', // paw
  'M18 28 C22 52 38 58 50 58 C62 58 78 52 82 28 C72 44 62 48 50 48 C38 48 28 44 18 28 Z M40 58 L42 80 L58 80 L60 58 Z', // horns
  'M50 14 L72 40 L58 40 L58 86 L42 86 L42 40 L28 40 Z', // arrow
  'M14 56 C24 40 36 40 44 54 C52 68 64 68 72 54 C78 44 84 44 88 48 L88 72 L14 72 Z', // wave
  'M44 18 H56 V44 H82 V56 H56 V84 H44 V56 H18 V44 H44 Z', // cross
  'M30 36 L42 22 H58 L70 36 L50 80 Z', // gem
  'M50 14 L74 48 H60 L76 70 H54 V84 H46 V70 H24 L40 48 H26 Z', // tree
  'M60 16 A34 34 0 1 0 84 64 A28 28 0 1 1 60 16 Z', // moon
  'M24 26 H70 V44 H24 Z M42 44 H52 V86 H42 Z', // hammer
  'M18 30 L50 54 L82 30 L82 48 L50 72 L18 48 Z', // chevron
  'M14 40 C40 30 64 30 88 22 C82 40 70 48 56 50 C66 52 72 56 74 62 C60 64 48 62 40 58 C44 64 44 70 40 76 C30 66 20 54 14 40 Z', // wing
  'M50 22 C72 30 80 46 80 50 C80 54 72 70 50 78 C28 70 20 54 20 50 C20 46 28 30 50 22 Z', // football
];

export interface LogoSpec { abbr: string; colors: [string, string]; logo: { shape: number; mark: number; icon?: number; mascot?: number } }

/** Drawn mascot pictures (public/mascots/<file>.webp). Add new ones at the END so saved logos keep their picture. */
export const MASCOTS: { file: string; label: string; family?: string }[] = [
  'Eagle', 'Hawk', 'Falcon', 'Owl', 'Raven', 'Cardinal', 'Rooster', 'Pelican', 'Bulldog', 'Wolf', 'Husky', 'Fox', 'Tiger', 'Lion', 'Panther', 'Bobcat',
  'Bear', 'Bison', 'Bull', 'Ram', 'Mustang', 'Longhorn', 'Boar', 'Gator', 'Shark', 'Snake', 'Hornet', 'Badger', 'Wolverine', 'Beaver', 'Moose', 'Dragon',
  'Knight', 'Viking', 'Pirate', 'Spartan', 'Cowboy', 'Miner', 'Lumberjack', 'Wizard', 'Cyclone', 'Lightning', 'Anchor', 'Rocket', 'Griffin', 'Phoenix', 'Buffalo', 'Thunderbird',
].map(label => ({ label, file: label.toLowerCase() })).concat(([
  ['Coyote', 'coyote'], ['Jaguar', 'jaguar'], ['Cougar', 'cougar'], ['Sabercat', 'sabercat'], ['Mammoth', 'mammoth'], ['Javelina', 'javelina'], ['Raccoon', 'raccoon'], ['Mountain goat', 'goat'],
  ['Mule', 'mule'], ['Gorilla', 'gorilla'], ['Polar bear', 'polarbear'], ['Orca', 'orca'], ['Barracuda', 'barracuda'], ['Scorpion', 'scorpion'], ['Spider', 'spider'], ['Raptor', 'raptor'],
  ['Minuteman', 'minuteman'], ['Pioneer', 'pioneer'], ['Cavalier', 'cavalier'], ['General', 'general'], ['Gladiator', 'gladiator'], ['Titan', 'titan'], ['King', 'king'], ['Outlaw', 'outlaw'],
  ['Sea captain', 'captain'], ['Explorer', 'explorer'], ['Pilot', 'pilot'], ['Astronaut', 'astronaut'], ['Samurai', 'samurai'], ['Ninja', 'ninja'], ['Highlander', 'highlander'], ['Sheriff', 'sheriff'],
  ['Condor', 'condor'], ['Osprey', 'osprey'], ['Roadrunner', 'roadrunner'], ['Kraken', 'kraken'], ['Yeti', 'yeti'], ['Sea serpent', 'serpent'], ['Devil', 'devil'], ['Cyclops', 'cyclops'],
  ['Ghost', 'ghost'], ['Comet', 'comet'], ['Fireball', 'fireball'], ['Storm cloud', 'storm'], ['Sun', 'sun'], ['Volcano', 'volcano'], ['Mountain', 'mountain'], ['Ship wheel', 'wheel'],
  ['Armadillo', 'armadillo'], ['Bat', 'bat'], ['Catfish', 'catfish'], ['Elk', 'elk'], ['Hammerhead', 'hammerhead'], ['Jackrabbit', 'jackrabbit'], ['Mongoose', 'mongoose'], ['Otter', 'otter'],
  ['Piranha', 'piranha'], ['Porcupine', 'porcupine'], ['Rhino', 'rhino'], ['Stingray', 'stingray'], ['Swordfish', 'swordfish'], ['Warthog', 'warthog'], ['Walrus', 'walrus'], ['Wild turkey', 'turkey'],
  ['Blue jay', 'bluejay'], ['Heron', 'heron'], ['Vulture', 'vulture'], ['Parrot', 'parrot'], ['Seagull', 'seagull'], ['Dragonfly', 'dragonfly'], ['Stag beetle', 'beetle'], ['Mantis', 'mantis'],
  ['Fire ant', 'fireant'], ['Komodo', 'komodo'], ['Cobra', 'cobra'], ['Snapping turtle', 'turtle'], ['Bullfrog', 'bullfrog'], ['Gila monster', 'gila'], ['Chameleon', 'chameleon'], ['Tarantula', 'tarantula'],
  ['Centurion', 'centurion'], ['Musketeer', 'musketeer'], ['Barbarian', 'barbarian'], ['Valkyrie', 'valkyrie'], ['Firefighter', 'firefighter'], ['Blacksmith', 'blacksmith'], ['Railroader', 'engineer'], ['Mountain man', 'mountainman'],
  ['Werewolf', 'werewolf'], ['Troll', 'troll'], ['Ogre', 'ogre'], ['Centaur', 'centaur'], ['Pegasus', 'pegasus'], ['Hydra', 'hydra'], ['Golem', 'golem'], ['Gargoyle', 'gargoyle'],
  ['Corgi', 'corgi'], ['Howling coyote', 'coyote2'], ['Goose', 'goose'], ['Squirrel', 'squirrel'], ['Arrowhead', 'arrowhead'], ['Eagle feathers', 'feathers'], ['Warrior', 'warrior'], ['Feathered shield', 'shield'],
  ['Eagle warrior', 'eaglewarrior'], ['Jaguar warrior', 'jaguarwarrior'], ['Sun stone', 'sunstone'], ['Feathered serpent', 'quetzal'], ['Hedgehog', 'hedgehog'], ['Locomotive', 'locomotive'], ['Lighthouse', 'lighthouse'], ['Flaming football', 'flamingball'],
  ['Rebel', 'rebel'], ['Grizzly', 'grizzly'], ['Wildcat', 'wildcat'], ['Thunder fist', 'thunderfist'], ['Crusader', 'crusader'], ['Defender', 'defender'], ['Guardian', 'guardian'], ['Lancer', 'lancer'],
  ['Sentinel', 'sentinel'], ['Tornado', 'tornado'], ['Red fox', 'redfox'], ['Golden hawk', 'goldenhawk'], ['Redhawk', 'redhawk'], ['Warhawk', 'warhawk'], ['Marauder', 'marauder'], ['Royal lion', 'royallion'],
  ['Stallion', 'stallion'], ['Night owl', 'nightowl'], ['Trailblazer', 'trailblazer'], ['Timber wolf', 'timberwolf'], ['Penguin', 'penguin'], ['Kangaroo', 'kangaroo'], ['Elephant', 'elephant'], ['Hippo', 'hippo'],
  ['Peacock', 'peacock'], ['Lobster', 'lobster'], ['Robot', 'robot'], ['Musk ox', 'muskox'], ['Snow leopard', 'snowleopard'], ['Crane', 'crane'], ['Sea lion', 'sealion'], ['Minotaur', 'minotaur'],
] as const).map(([label, file]) => ({ label, file })), ([
  // second and third versions, so every school can have its own drawing (family = the first version's file)
  ['Bald eagle (2)', 'eagle-2', 'eagle'], ['Hawk (2)', 'hawk-2', 'hawk'], ['Falcon (2)', 'falcon-2', 'falcon'], ['Owl (2)', 'owl-2', 'owl'], ['Raven (2)', 'raven-2', 'raven'], ['Red cardinal bird (2)', 'cardinal-2', 'cardinal'],
  ['Rooster (2)', 'rooster-2', 'rooster'], ['Pelican (2)', 'pelican-2', 'pelican'], ['Bulldog (2)', 'bulldog-2', 'bulldog'], ['Gray wolf (2)', 'wolf-2', 'wolf'], ['Husky dog (2)', 'husky-2', 'husky'], ['Fox (2)', 'fox-2', 'fox'],
  ['Tiger (2)', 'tiger-2', 'tiger'], ['Lion (2)', 'lion-2', 'lion'], ['Black panther (2)', 'panther-2', 'panther'], ['Bobcat (2)', 'bobcat-2', 'bobcat'], ['Black bear (2)', 'bear-2', 'bear'], ['Bison (2)', 'bison-2', 'bison'],
  ['Bull (2)', 'bull-2', 'bull'], ['Bighorn ram (2)', 'ram-2', 'ram'], ['Mustang horse (2)', 'mustang-2', 'mustang'], ['Longhorn steer (2)', 'longhorn-2', 'longhorn'], ['Wild boar (2)', 'boar-2', 'boar'], ['Alligator (2)', 'gator-2', 'gator'],
  ['Great white shark (2)', 'shark-2', 'shark'], ['Rattlesnake (2)', 'snake-2', 'snake'], ['Hornet (2)', 'hornet-2', 'hornet'], ['Badger (2)', 'badger-2', 'badger'], ['Wolverine (2)', 'wolverine-2', 'wolverine'], ['Beaver (2)', 'beaver-2', 'beaver'],
  ['Moose (2)', 'moose-2', 'moose'], ['Dragon (2)', 'dragon-2', 'dragon'], ['Armored knight (2)', 'knight-2', 'knight'], ['Viking warrior (2)', 'viking-2', 'viking'], ['Pirate (2)', 'pirate-2', 'pirate'], ['Spartan warrior (2)', 'spartan-2', 'spartan'],
  ['Cowboy (2)', 'cowboy-2', 'cowboy'], ['Gold miner (2)', 'miner-2', 'miner'], ['Lumberjack (2)', 'lumberjack-2', 'lumberjack'], ['Wizard (2)', 'wizard-2', 'wizard'], ['Cyclone (2)', 'cyclone-2', 'cyclone'], ['Lightning bolt (2)', 'lightning-2', 'lightning'],
  ['Rocket (2)', 'rocket-2', 'rocket'], ['Griffin (2)', 'griffin-2', 'griffin'], ['Phoenix firebird (2)', 'phoenix-2', 'phoenix'], ['Buffalo (2)', 'buffalo-2', 'buffalo'], ['Thunderbird (2)', 'thunderbird-2', 'thunderbird'], ['Jaguar (2)', 'jaguar-2', 'jaguar'],
  ['Cougar (2)', 'cougar-2', 'cougar'], ['Saber-toothed cat (2)', 'sabercat-2', 'sabercat'], ['Woolly mammoth (2)', 'mammoth-2', 'mammoth'], ['Javelina (2)', 'javelina-2', 'javelina'], ['Masked raccoon bandit (2)', 'raccoon-2', 'raccoon'], ['Mountain goat (2)', 'goat-2', 'goat'],
  ['Mule (2)', 'mule-2', 'mule'], ['Gorilla (2)', 'gorilla-2', 'gorilla'], ['Polar bear (2)', 'polarbear-2', 'polarbear'], ['Orca whale (2)', 'orca-2', 'orca'], ['Barracuda (2)', 'barracuda-2', 'barracuda'], ['Scorpion (2)', 'scorpion-2', 'scorpion'],
  ['Spider (2)', 'spider-2', 'spider'], ['Velociraptor (2)', 'raptor-2', 'raptor'], ['Colonial minuteman (2)', 'minuteman-2', 'minuteman'], ['Frontier pioneer (2)', 'pioneer-2', 'pioneer'], ['Cavalier swordsman (2)', 'cavalier-2', 'cavalier'], ['Army general (2)', 'general-2', 'general'],
  ['Gladiator (2)', 'gladiator-2', 'gladiator'], ['Giant titan (2)', 'titan-2', 'titan'], ['Bearded king (2)', 'king-2', 'king'], ['Masked outlaw (2)', 'outlaw-2', 'outlaw'], ['Sea captain (2)', 'captain-2', 'captain'], ['Jungle explorer (2)', 'explorer-2', 'explorer'],
  ['Fighter pilot (2)', 'pilot-2', 'pilot'], ['Astronaut (2)', 'astronaut-2', 'astronaut'], ['Samurai (2)', 'samurai-2', 'samurai'], ['Ninja (2)', 'ninja-2', 'ninja'], ['Scottish highlander (2)', 'highlander-2', 'highlander'], ['Frontier sheriff (2)', 'sheriff-2', 'sheriff'],
  ['Condor (2)', 'condor-2', 'condor'], ['Osprey (2)', 'osprey-2', 'osprey'], ['Roadrunner (2)', 'roadrunner-2', 'roadrunner'], ['Kraken (2)', 'kraken-2', 'kraken'], ['Yeti (2)', 'yeti-2', 'yeti'], ['Sea serpent (2)', 'serpent-2', 'serpent'],
  ['Red devil (2)', 'devil-2', 'devil'], ['Cyclops (2)', 'cyclops-2', 'cyclops'], ['Ghost (2)', 'ghost-2', 'ghost'], ['Comet (2)', 'comet-2', 'comet'], ['Blazing fireball (2)', 'fireball-2', 'fireball'], ['Angry storm cloud (2)', 'storm-2', 'storm'],
  ['Blazing sun (2)', 'sun-2', 'sun'], ['Erupting volcano (2)', 'volcano-2', 'volcano'], ['Armadillo (2)', 'armadillo-2', 'armadillo'], ['Bat (2)', 'bat-2', 'bat'], ['Catfish (2)', 'catfish-2', 'catfish'], ['Bull elk (2)', 'elk-2', 'elk'],
  ['Hammerhead shark (2)', 'hammerhead-2', 'hammerhead'], ['Jackrabbit (2)', 'jackrabbit-2', 'jackrabbit'], ['Mongoose (2)', 'mongoose-2', 'mongoose'], ['River otter (2)', 'otter-2', 'otter'], ['Piranha (2)', 'piranha-2', 'piranha'], ['Porcupine (2)', 'porcupine-2', 'porcupine'],
  ['Rhino (2)', 'rhino-2', 'rhino'], ['Stingray (2)', 'stingray-2', 'stingray'], ['Swordfish (2)', 'swordfish-2', 'swordfish'], ['Warthog (2)', 'warthog-2', 'warthog'], ['Walrus (2)', 'walrus-2', 'walrus'], ['Wild turkey (2)', 'turkey-2', 'turkey'],
  ['Blue jay (2)', 'bluejay-2', 'bluejay'], ['Heron (2)', 'heron-2', 'heron'], ['Vulture (2)', 'vulture-2', 'vulture'], ['Parrot (2)', 'parrot-2', 'parrot'], ['Seagull (2)', 'seagull-2', 'seagull'], ['Dragonfly (2)', 'dragonfly-2', 'dragonfly'],
  ['Stag beetle (2)', 'beetle-2', 'beetle'], ['Praying mantis (2)', 'mantis-2', 'mantis'], ['Fire ant (2)', 'fireant-2', 'fireant'], ['Komodo dragon (2)', 'komodo-2', 'komodo'], ['Cobra (2)', 'cobra-2', 'cobra'], ['Snapping turtle (2)', 'turtle-2', 'turtle'],
  ['Bullfrog (2)', 'bullfrog-2', 'bullfrog'], ['Gila monster (2)', 'gila-2', 'gila'], ['Chameleon (2)', 'chameleon-2', 'chameleon'], ['Tarantula (2)', 'tarantula-2', 'tarantula'], ['Roman centurion (2)', 'centurion-2', 'centurion'], ['Musketeer (2)', 'musketeer-2', 'musketeer'],
  ['Barbarian (2)', 'barbarian-2', 'barbarian'], ['Valkyrie (2)', 'valkyrie-2', 'valkyrie'], ['Firefighter (2)', 'firefighter-2', 'firefighter'], ['Blacksmith (2)', 'blacksmith-2', 'blacksmith'], ['Train engineer (2)', 'engineer-2', 'engineer'], ['Mountain man (2)', 'mountainman-2', 'mountainman'],
  ['Werewolf (2)', 'werewolf-2', 'werewolf'], ['Troll (2)', 'troll-2', 'troll'], ['Ogre (2)', 'ogre-2', 'ogre'], ['Centaur (2)', 'centaur-2', 'centaur'], ['Pegasus (2)', 'pegasus-2', 'pegasus'], ['Hydra (2)', 'hydra-2', 'hydra'],
  ['Stone golem (2)', 'golem-2', 'golem'], ['Gargoyle (2)', 'gargoyle-2', 'gargoyle'], ['Corgi (2)', 'corgi-2', 'corgi'], ['Goose (2)', 'goose-2', 'goose'], ['Squirrel (2)', 'squirrel-2', 'squirrel'], ['Hedgehog (2)', 'hedgehog-2', 'hedgehog'],
  ['Steam locomotive (2)', 'locomotive-2', 'locomotive'], ['Revolutionary rebel (2)', 'rebel-2', 'rebel'], ['Grizzly bear (2)', 'grizzly-2', 'grizzly'], ['Wildcat (2)', 'wildcat-2', 'wildcat'], ['Fist holding a thunderbolt (2)', 'thunderfist-2', 'thunderfist'], ['Crusader knight (2)', 'crusader-2', 'crusader'],
  ['Hoplite defender with shield (2)', 'defender-2', 'defender'], ['Armored guardian (2)', 'guardian-2', 'guardian'], ['Lancer on horseback (2)', 'lancer-2', 'lancer'], ['Sentinel guard with spear (2)', 'sentinel-2', 'sentinel'], ['Tornado (2)', 'tornado-2', 'tornado'], ['Red fox (2)', 'redfox-2', 'redfox'],
  ['Golden hawk (2)', 'goldenhawk-2', 'goldenhawk'], ['Red-tailed hawk (2)', 'redhawk-2', 'redhawk'], ['War hawk (2)', 'warhawk-2', 'warhawk'], ['Desert marauder (2)', 'marauder-2', 'marauder'], ['Crowned lion (2)', 'royallion-2', 'royallion'], ['Black stallion (2)', 'stallion-2', 'stallion'],
  ['Purple night owl (2)', 'nightowl-2', 'nightowl'], ['Trailblazer with a torch (2)', 'trailblazer-2', 'trailblazer'], ['Timber wolf (2)', 'timberwolf-2', 'timberwolf'], ['Penguin (2)', 'penguin-2', 'penguin'], ['Boxing kangaroo (2)', 'kangaroo-2', 'kangaroo'], ['Elephant (2)', 'elephant-2', 'elephant'],
  ['Hippo (2)', 'hippo-2', 'hippo'], ['Peacock (2)', 'peacock-2', 'peacock'], ['Lobster (2)', 'lobster-2', 'lobster'], ['Robot (2)', 'robot-2', 'robot'], ['Musk ox (2)', 'muskox-2', 'muskox'], ['Snow leopard (2)', 'snowleopard-2', 'snowleopard'],
  ['Red-crowned crane (2)', 'crane-2', 'crane'], ['Sea lion (2)', 'sealion-2', 'sealion'], ['Minotaur (2)', 'minotaur-2', 'minotaur'], ['Bald eagle (3)', 'eagle-3', 'eagle'], ['Hawk (3)', 'hawk-3', 'hawk'], ['Falcon (3)', 'falcon-3', 'falcon'],
  ['Owl (3)', 'owl-3', 'owl'], ['Tiger (3)', 'tiger-3', 'tiger'], ['Lion (3)', 'lion-3', 'lion'], ['Black panther (3)', 'panther-3', 'panther'], ['Black bear (3)', 'bear-3', 'bear'], ['Gray wolf (3)', 'wolf-3', 'wolf'],
  ['Bulldog (3)', 'bulldog-3', 'bulldog'], ['Husky dog (3)', 'husky-3', 'husky'], ['Fox (3)', 'fox-3', 'fox'], ['Bobcat (3)', 'bobcat-3', 'bobcat'], ['Wildcat (3)', 'wildcat-3', 'wildcat'], ['Cougar (3)', 'cougar-3', 'cougar'],
  ['Jaguar (3)', 'jaguar-3', 'jaguar'], ['Bull (3)', 'bull-3', 'bull'], ['Bighorn ram (3)', 'ram-3', 'ram'], ['Mustang horse (3)', 'mustang-3', 'mustang'], ['Black stallion (3)', 'stallion-3', 'stallion'], ['Longhorn steer (3)', 'longhorn-3', 'longhorn'],
  ['Alligator (3)', 'gator-3', 'gator'], ['Great white shark (3)', 'shark-3', 'shark'], ['Hornet (3)', 'hornet-3', 'hornet'], ['Armored knight (3)', 'knight-3', 'knight'], ['Viking warrior (3)', 'viking-3', 'viking'], ['Pirate (3)', 'pirate-3', 'pirate'],
  ['Spartan warrior (3)', 'spartan-3', 'spartan'], ['Cowboy (3)', 'cowboy-3', 'cowboy'], ['Dragon (3)', 'dragon-3', 'dragon'], ['Griffin (3)', 'griffin-3', 'griffin'], ['Phoenix firebird (3)', 'phoenix-3', 'phoenix'], ['Buffalo (3)', 'buffalo-3', 'buffalo'],
  ['Bison (3)', 'bison-3', 'bison'], ['Coyote (3)', 'coyote-3', 'coyote'], ['Raven (3)', 'raven-3', 'raven'], ['Red cardinal bird (3)', 'cardinal-3', 'cardinal'], ['Grizzly bear (3)', 'grizzly-3', 'grizzly'], ['Badger (3)', 'badger-3', 'badger'],
  ['Wolverine (3)', 'wolverine-3', 'wolverine'], ['Giant titan (3)', 'titan-3', 'titan'], ['Bearded king (3)', 'king-3', 'king'], ['Gladiator (3)', 'gladiator-3', 'gladiator'], ['War hawk (3)', 'warhawk-3', 'warhawk'], ['Red-tailed hawk (3)', 'redhawk-3', 'redhawk'],
  ['Timber wolf (3)', 'timberwolf-3', 'timberwolf'], ['Crusader knight (3)', 'crusader-3', 'crusader'],
] as [string, string, string][]).map(([label, file, family]) => ({ label, file, family })));
// an earlier drawing that is another version of a first one (indexes never change: saves store them)
MASCOTS.find(m => m.file === 'coyote2')!.family = 'coyote';

const BASE = import.meta.env.BASE_URL;
/** Full address, so the picture also shows in downloaded SVG logo sheets. */
export const mascotUrl = (i: number) => `${typeof location !== 'undefined' ? location.origin : ''}${BASE}mascots/${MASCOTS[i % MASCOTS.length].file}.webp`;
export const iconUrl = (name: string) => `${BASE}icons/${name}.webp`;
export const rivalryUrl = (art: string) => `${BASE}rivalry/${art}.webp`;
export const trophyUrl = (name: string) => `${BASE}trophies/${name}.webp`;
/** Picture of a coach's personal item (car-0..3, house-0..3, watch-0..2, wardrobe, club, charity, plane, library). */
export const lifeUrl = (cat: string, tier: number) => `${BASE}life/${cat}${['car', 'house', 'watch'].includes(cat) ? `-${tier}` : ''}.webp`;
export const sceneUrl = (name: 'day' | 'night' | 'snow') => `${BASE}scenes/${name}.webp`;

/** Facility pictures come in 4 looks: levels 1-3, 4-6, 7-9 and 10. */
export const facilityStage = (lvl: number) => (lvl >= 10 ? 4 : lvl >= 7 ? 3 : lvl >= 4 ? 2 : 1);
export const FACILITY_STAGE_START = [1, 4, 7, 10];
export const facilityUrl = (key: string, lvl: number) => `${BASE}facilities/${key}-${facilityStage(lvl)}.webp`;

/** Drawn faces: picked from the person's id so they never change, or a face the player chose. */
export const PLAYER_FACES = 128, COACH_FACES = 64;
/** How many player faces there were before League.newFacesFrom: players older than that keep picking from these. */
const OLD_PLAYER_FACES = 96;
const faceHash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
export function faceIndex(kind: 'player' | 'coach', id: number | string, face?: number, newFrom = 0) {
  const n = kind === 'coach' ? COACH_FACES : Number(id) < newFrom ? OLD_PLAYER_FACES : PLAYER_FACES;
  return ((face ?? faceHash(`${kind}${id}`)) % n + n) % n;
}
/** Pass League.newFacesFrom as newFrom for players. */
export function Face({ kind, id, face, newFrom, size = 48, className = '' }: { kind: 'player' | 'coach'; id: number | string; face?: number; newFrom?: number; size?: number; className?: string }) {
  const i = faceIndex(kind, id, face, newFrom);
  return <img src={`${BASE}faces/${kind === 'player' ? 'players' : 'coaches'}/${String(i).padStart(2, '0')}.webp`} width={size} height={size} alt="" loading="lazy"
    className={`shrink-0 rounded-full bg-slate-800 object-cover ${className}`} style={{ width: size, height: size }} />;
}

/** The drawn mascot that matches a mascot name ("Iron Mountain Eagles" -> Eagle), if any. */
export function mascotFor(name: string): number | undefined {
  const n = name.toLowerCase();
  const alias: Record<string, string> = {
    gators: 'gator', alligators: 'gator', crocodiles: 'gator', rattlers: 'snake', vipers: 'snake', bees: 'hornet', yellowjackets: 'hornet',
    broncos: 'mustang', colts: 'mustang', horses: 'mustang', steers: 'longhorn', razorbacks: 'boar', hogs: 'boar', pumas: 'cougar', lynx: 'bobcat',
    wildcats: 'wildcat', bulldogs: 'bulldog', huskies: 'husky', grizzlies: 'grizzly', bruins: 'bear', buffaloes: 'buffalo', thunder: 'thunderfist', tornadoes: 'tornado',
    sailors: 'anchor', buccaneers: 'pirate', raiders: 'pirate', warriors: 'spartan', trojans: 'spartan', knights: 'knight', crusaders: 'crusader', miners: 'miner', prospectors: 'miner',
    wolves: 'wolf', timberwolves: 'timberwolf', redhawks: 'redhawk', warhawks: 'warhawk', blaze: 'fireball', chargers: 'lightning', bandits: 'raccoon', marauders: 'marauder', rebels: 'rebel', railroaders: 'engineer', cyclops: 'cyclops', pegasus: 'pegasus', mantis: 'mantis', snappers: 'turtle', dragonflies: 'dragonfly', werewolves: 'werewolf',  muskox: 'muskox', oxen: 'muskox',
    navigators: 'captain', mariners: 'captain', voyagers: 'astronaut', patriots: 'minuteman', trailblazers: 'trailblazer', rangers: 'sheriff', mavericks: 'cowboy', lancers: 'lancer',
    defenders: 'defender', guardians: 'guardian', sentinels: 'sentinel', monarchs: 'king', royals: 'royallion', stallions: 'stallion', devils: 'devil', storm: 'storm', mammoths: 'mammoth', mountaineers: 'mountainman', frogs: 'bullfrog', toads: 'bullfrog', turtles: 'turtle', terrapins: 'turtle', jays: 'bluejay', bluejays: 'bluejay', ants: 'fireant', firefighters: 'firefighter', engineers: 'engineer', rhinos: 'rhino', turkeys: 'turkey', beetles: 'beetle', corgis: 'corgi', geese: 'goose', squirrels: 'squirrel', aztecs: 'eaglewarrior', hedgehogs: 'hedgehog', locomotives: 'locomotive', express: 'locomotive', keepers: 'lighthouse' };
  // two-word mascots with their own drawing
  const pair: Record<string, string> = { 'polar bears': 'polarbear', 'mountain goats': 'goat', 'blue jays': 'bluejay', 'fire ants': 'fireant', 'sea serpents': 'serpent', 'red foxes': 'redfox', 'golden hawks': 'goldenhawk', 'night owls': 'nightowl', 'snow leopards': 'snowleopard', 'sea lions': 'sealion', 'musk oxen': 'muskox', 'timber wolves': 'timberwolf' };
  for (const [k, f] of Object.entries(pair)) if (n.endsWith(k)) { const i = MASCOTS.findIndex(m => m.file === f); if (i >= 0) return i; }
  for (const w of n.split(/\s+/).reverse()) {
    const key = alias[w] ?? w.replace(/(es|s)$/, '');
    const i = MASCOTS.findIndex(m => m.file === key || m.file === w.replace(/s$/, ''));
    if (i >= 0) return i;
  }
  return undefined;
}

/** Every drawing of the family this mascot name belongs to (first version first). */
export function mascotChoices(name: string): number[] {
  const base = mascotFor(name);
  if (base == null) return [];
  const fam = MASCOTS[base].family ?? MASCOTS[base].file;
  return MASCOTS.map((m, i) => ((m.family ?? m.file) === fam ? i : -1)).filter(i => i >= 0);
}

/** Give every school its own mascot drawing: its mascot's drawings first, then any drawing nobody's name calls for.
 *  Uploaded logos are left alone. A school that already has a drawing of its own mascot keeps it.
 *  Returns how many logos changed. */
export function assignUniqueMascots(teams: { mascot: string; logo: { shape: number; mark: number; mascot?: number; customDataUrl?: string } }[]): number {
  const used = new Set<number>();
  const need: typeof teams = [];
  for (const t of teams) {
    if (t.logo.customDataUrl) continue;
    const m = t.logo.mascot;
    if (m != null && !used.has(m) && mascotChoices(t.mascot).includes(m)) used.add(m);
    else need.push(t);
  }
  // drawings that no school's mascot name points to: good stand-ins for "another picture of the school"
  const wanted = new Set(teams.flatMap(t => mascotChoices(t.mascot)));
  const spare = MASCOTS.map((_, i) => i).filter(i => !wanted.has(i));
  let changed = 0;
  for (const t of need) {
    const pick = mascotChoices(t.mascot).find(i => !used.has(i)) ?? spare.find(i => !used.has(i)) ?? MASCOTS.findIndex((_, i) => !used.has(i));
    if (pick == null || pick < 0) continue;
    used.add(pick);
    t.logo = { shape: 1, mark: 0, mascot: pick };
    changed++;
  }
  return changed;
}

/** The inside of a generated logo's 100x100 SVG, as markup (also used for the downloadable logo sheet). */
export function logoMarkup(t: LogoSpec): string {
  const [c1, c2] = t.colors;
  let out = `<path d="${SHAPES[t.logo.shape % SHAPES.length]}" fill="${c1}" stroke="${c2}" stroke-width="6"/>`;
  if (t.logo.mascot != null && t.logo.mascot >= 0) {
    return out + `<image href="${mascotUrl(t.logo.mascot)}" x="14" y="14" width="72" height="72" preserveAspectRatio="xMidYMid meet"/>`;
  }
  if (t.logo.icon != null && t.logo.icon >= 0) {
    out += `<path d="${ICONS[t.logo.icon % ICONS.length]}" fill="${c2}" transform="translate(50 50) scale(0.78) translate(-50 -50)"/>`;
    return out;
  }
  const letters = t.abbr.replace(/\d/g, '').slice(0, t.logo.mark === 3 ? 1 : 3).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const n = t.abbr.replace(/\d/g, '').slice(0, t.logo.mark === 3 ? 1 : 3).length;
  const fs = n === 1 ? 52 : n === 2 ? 38 : 28;
  if (t.logo.mark === 1) out += `<path d="M18 70 L82 70" stroke="${c2}" stroke-width="5"/>`;
  if (t.logo.mark === 2) out += `<circle cx="50" cy="50" r="32" fill="none" stroke="${c2}" stroke-width="3"/>`;
  out += `<text x="50" y="${50 + fs * 0.36}" text-anchor="middle" font-size="${fs}" font-weight="700" fill="${c2}" font-family="Oswald, Arial Narrow, sans-serif">${letters}</text>`;
  return out;
}

export function Logo({ team, size = 40 }: { team: Team; size?: number }) {
  if (team.logo.customDataUrl) {
    return <img src={team.logo.customDataUrl} width={size} height={size} alt={`${team.school} logo`} className="object-contain shrink-0" />;
  }
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} role="img" aria-label={`${team.school} logo`} className="shrink-0"
      dangerouslySetInnerHTML={{ __html: logoMarkup(team) }} />
  );
}

/** Same as Logo, for a design that isn't saved yet (the logo sheet). */
export function LogoPreview({ spec, size = 40 }: { spec: LogoSpec; size?: number }) {
  return <svg viewBox="0 0 100 100" width={size} height={size} className="shrink-0" dangerouslySetInnerHTML={{ __html: logoMarkup(spec) }} />;
}

/* ---------- small bits ---------- */

const STAR_PATH = 'M10 1.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.5 7.7l5.9-.9z';
/** Rating stars drawn as SVG (half-star text symbols are missing from some phone fonts and show as boxes). */
export function Stars({ value, max = 5 }: { value: number; max?: number }) {
  return (
    <span className="inline-flex items-center gap-px text-accent align-[-2px]" title={`${value} of ${max} stars`} role="img" aria-label={`${value} of ${max} stars`}>
      {Array.from({ length: max }, (_, i) => {
        const fill = value >= i + 1 ? 1 : value >= i + 0.5 ? 0.5 : 0;
        return (
          <svg key={i} width="1em" height="1em" viewBox="0 0 20 20" aria-hidden>
            <defs><clipPath id={`gd-half-${i}`}><rect x="0" y="0" width="10" height="20" /></clipPath></defs>
            <path d={STAR_PATH} fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
            {fill > 0 && <path d={STAR_PATH} fill="currentColor" clipPath={fill < 1 ? `url(#gd-half-${i})` : undefined} />}
          </svg>
        );
      })}
    </span>
  );
}

export const PrestigeStars = ({ prestige }: { prestige: number }) => <Stars value={prestigeStars(prestige)} />;

export function ovrColor(v: number) {
  if (v >= 85) return 'text-emerald-300';
  if (v >= 75) return 'text-lime-300';
  if (v >= 65) return 'text-yellow-200';
  if (v >= 55) return 'text-orange-300';
  return 'text-red-300';
}

export function Ovr({ v, big }: { v: number; big?: boolean }) {
  return <span className={`font-display font-semibold ${ovrColor(v)} ${big ? 'text-3xl' : ''}`}>{v}</span>;
}

export function Bar({ v, max = 99 }: { v: number; max?: number }) {
  const pct = Math.max(2, (v / max) * 100);
  const col = v >= 85 ? 'bg-emerald-400' : v >= 75 ? 'bg-lime-400' : v >= 65 ? 'bg-yellow-300' : v >= 55 ? 'bg-orange-400' : 'bg-red-400';
  return <div className="h-1.5 w-full rounded bg-slate-800"><div className={`h-1.5 rounded ${col}`} style={{ width: `${pct}%` }} /></div>;
}

/** A label with an explanation on hover, as the spec asks for every number. */
export function Tip({ tip, children }: { tip: string; children: ReactNode }) {
  return <span title={tip} className="cursor-help underline decoration-dotted decoration-slate-500 underline-offset-4">{children}</span>;
}

export function Stat({ label, value, tip }: { label: string; value: ReactNode; tip?: string }) {
  return (
    <div className="panel px-4 py-3">
      <div className="text-xs uppercase tracking-wider text-slate-400">{tip ? <Tip tip={tip}>{label}</Tip> : label}</div>
      <div className="font-display text-2xl mt-1">{value}</div>
    </div>
  );
}

/** Red "hurt" tag with weeks out. */
export function InjuryTag({ p }: { p: { injury?: { type: string; weeks: number } } }) {
  if (!p.injury) return null;
  return <span className="ml-1.5 rounded bg-red-500/20 px-1 text-[11px] font-semibold text-red-300" title={`${p.injury.type}: ${p.injury.weeks >= 20 ? 'out for the season' : `out ${p.injury.weeks} more week${p.injury.weeks > 1 ? 's' : ''}`}`}>{p.injury.type === 'Suspended' ? 'SUSP' : 'INJ'} {p.injury.weeks >= 20 ? 'season' : `${p.injury.weeks}w`}</span>;
}

export function Section({ title, right, children, className = '' }: { title: string; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`panel p-3 md:p-4 min-w-0 ${className}`}>
      <div className="flex flex-wrap items-center justify-between mb-3 gap-2 md:gap-3">
        <h2 className="font-display text-lg uppercase tracking-wide text-slate-200">{title}</h2>
        {right}
      </div>
      {/* on phones, wide tables scroll sideways inside the card instead of being cut off */}
      <div className="max-md:overflow-x-auto max-md:-mx-1 max-md:px-1">{children}</div>
    </section>
  );
}

/* ---------- sortable table ---------- */

export interface Col<T> {
  key: string;
  label: string;
  tip?: string;
  value: (row: T) => string | number;
  render?: (row: T) => ReactNode;
  align?: 'right';
}

export function SortTable<T>({ rows, cols, initial, onRow, rowKey }: {
  rows: T[]; cols: Col<T>[]; initial?: { key: string; desc: boolean }; onRow?: (row: T) => void; rowKey: (row: T) => string | number;
}) {
  const [sort, setSort] = useState(initial ?? { key: cols[0].key, desc: false });
  const sorted = useMemo(() => {
    const col = cols.find(c => c.key === sort.key) ?? cols[0];
    const out = [...rows].sort((a, b) => {
      const x = col.value(a), y = col.value(b);
      return typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
    });
    return sort.desc ? out.reverse() : out;
  }, [rows, cols, sort]);
  return (
    <div className="overflow-x-auto">
      <table className="grid">
        <thead>
          <tr>
            {cols.map(c => (
              <th key={c.key} className={`cursor-pointer hover:text-slate-100 ${c.align === 'right' ? 'text-right' : ''}`} title={c.tip}
                onClick={() => setSort(s => ({ key: c.key, desc: s.key === c.key ? !s.desc : rows.length > 0 && typeof c.value(rows[0]) === 'number' }))}>
                {c.label}{sort.key === c.key ? (sort.desc ? ' ▾' : ' ▴') : ''}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map(r => (
            <tr key={rowKey(r)} className={onRow ? 'cursor-pointer' : ''} onClick={onRow ? () => onRow(r) : undefined}>
              {cols.map(c => <td key={c.key} className={c.align === 'right' ? 'text-right tabular-nums' : ''}>{c.render ? c.render(r) : c.value(r)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
