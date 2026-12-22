import { describe, expect, it } from 'vitest';
import { MASCOTS as NAMES } from '../src/data/names';
import { assignUniqueMascots, MASCOTS, mascotChoices, mascotFor } from '../src/ui/components/common';
import { newLeague } from '../src/gen/league';

const EXPECT: Record<string, string> = {"Eagles": "eagle", "Hawks": "hawk", "Falcons": "falcon", "Owls": "owl", "Ravens": "raven", "Cardinals": "cardinal", "Roosters": "rooster", "Pelicans": "pelican", "Bulldogs": "bulldog", "Wolves": "wolf", "Huskies": "husky", "Foxes": "fox", "Tigers": "tiger", "Lions": "lion", "Panthers": "panther", "Bobcats": "bobcat", "Bears": "bear", "Bison": "bison", "Bulls": "bull", "Rams": "ram", "Mustangs": "mustang", "Longhorns": "longhorn", "Boars": "boar", "Gators": "gator", "Sharks": "shark", "Rattlers": "snake", "Hornets": "hornet", "Badgers": "badger", "Wolverines": "wolverine", "Beavers": "beaver", "Moose": "moose", "Dragons": "dragon", "Knights": "knight", "Vikings": "viking", "Pirates": "pirate", "Spartans": "spartan", "Cowboys": "cowboy", "Miners": "miner", "Lumberjacks": "lumberjack", "Wizards": "wizard", "Cyclones": "cyclone", "Chargers": "lightning", "Rockets": "rocket", "Griffins": "griffin", "Phoenix": "phoenix", "Buffaloes": "buffalo", "Thunderbirds": "thunderbird", "Coyotes": "coyote", "Jaguars": "jaguar", "Cougars": "cougar", "Sabercats": "sabercat", "Mammoths": "mammoth", "Javelinas": "javelina", "Bandits": "raccoon", "Mountain Goats": "goat", "Mules": "mule", "Gorillas": "gorilla", "Polar Bears": "polarbear", "Orcas": "orca", "Barracudas": "barracuda", "Scorpions": "scorpion", "Spiders": "spider", "Raptors": "raptor", "Patriots": "minuteman", "Pioneers": "pioneer", "Cavaliers": "cavalier", "Generals": "general", "Gladiators": "gladiator", "Titans": "titan", "Monarchs": "king", "Outlaws": "outlaw", "Navigators": "captain", "Explorers": "explorer", "Pilots": "pilot", "Voyagers": "astronaut", "Samurai": "samurai", "Ninjas": "ninja", "Highlanders": "highlander", "Rangers": "sheriff", "Condors": "condor", "Ospreys": "osprey", "Roadrunners": "roadrunner", "Krakens": "kraken", "Yetis": "yeti", "Sea Serpents": "serpent", "Devils": "devil", "Cyclops": "cyclops", "Ghosts": "ghost", "Comets": "comet", "Blaze": "fireball", "Storm": "storm", "Suns": "sun", "Volcanoes": "volcano", "Armadillos": "armadillo", "Bats": "bat", "Catfish": "catfish", "Elk": "elk", "Hammerheads": "hammerhead", "Jackrabbits": "jackrabbit", "Mongooses": "mongoose", "Otters": "otter", "Piranhas": "piranha", "Porcupines": "porcupine", "Rhinos": "rhino", "Stingrays": "stingray", "Swordfish": "swordfish", "Warthogs": "warthog", "Walruses": "walrus", "Turkeys": "turkey", "Blue Jays": "bluejay", "Herons": "heron", "Vultures": "vulture", "Parrots": "parrot", "Seagulls": "seagull", "Dragonflies": "dragonfly", "Beetles": "beetle", "Mantis": "mantis", "Fire Ants": "fireant", "Komodos": "komodo", "Cobras": "cobra", "Snappers": "turtle", "Bullfrogs": "bullfrog", "Gilas": "gila", "Chameleons": "chameleon", "Tarantulas": "tarantula", "Centurions": "centurion", "Musketeers": "musketeer", "Barbarians": "barbarian", "Valkyries": "valkyrie", "Firefighters": "firefighter", "Blacksmiths": "blacksmith", "Railroaders": "engineer", "Mountaineers": "mountainman", "Werewolves": "werewolf", "Trolls": "troll", "Ogres": "ogre", "Centaurs": "centaur", "Pegasus": "pegasus", "Hydras": "hydra", "Golems": "golem", "Gargoyles": "gargoyle", "Corgis": "corgi", "Geese": "goose", "Squirrels": "squirrel", "Hedgehogs": "hedgehog", "Express": "locomotive", "Rebels": "rebel", "Grizzlies": "grizzly", "Wildcats": "wildcat", "Thunder": "thunderfist", "Crusaders": "crusader", "Defenders": "defender", "Guardians": "guardian", "Lancers": "lancer", "Sentinels": "sentinel", "Tornadoes": "tornado", "Red Foxes": "redfox", "Golden Hawks": "goldenhawk", "Redhawks": "redhawk", "Warhawks": "warhawk", "Marauders": "marauder", "Royals": "royallion", "Stallions": "stallion", "Night Owls": "nightowl", "Trailblazers": "trailblazer", "Timberwolves": "timberwolf", "Penguins": "penguin", "Kangaroos": "kangaroo", "Elephants": "elephant", "Hippos": "hippo", "Peacocks": "peacock", "Lobsters": "lobster", "Robots": "robot", "Musk Oxen": "muskox", "Snow Leopards": "snowleopard", "Cranes": "crane", "Sea Lions": "sealion", "Minotaurs": "minotaur"};

describe('mascot drawings', () => {
  it('every mascot name maps to its own drawing family, with at least two drawings', () => {
    for (const n of NAMES) {
      const i = mascotFor(n);
      expect(i, n).not.toBeUndefined();
      expect(MASCOTS[i!].file, n).toBe(EXPECT[n]);
      expect(mascotChoices(n).length, n).toBeGreaterThanOrEqual(2);
    }
    expect(new Set(MASCOTS.map(m => m.file)).size).toBe(MASCOTS.length);
  });
  it('every school in a new league gets a different drawing of its own mascot', () => {
    for (const seed of [1, 2, 3]) {
      const lg = newLeague({ seed, coach: { first: 'A', last: 'B', age: 40, hometown: 'X', background: 'Recruiter' }, careerMode: 'coach', start: 'pick' } as never);
      assignUniqueMascots(lg.teams);
      const ids = lg.teams.map(t => t.logo.mascot);
      expect(new Set(ids).size).toBe(lg.teams.length);
      const own = lg.teams.filter(t => mascotChoices(t.mascot).includes(t.logo.mascot!)).length;
      expect(own).toBe(lg.teams.length);
    }
  });
  it('old saves with shared drawings are fixed, uploads kept', () => {
    const teams = Array.from({ length: 6 }, () => ({ mascot: 'Eagles', logo: { shape: 1, mark: 0, mascot: 0 } as { shape: number; mark: number; mascot?: number; customDataUrl?: string } }));
    teams[5].logo = { shape: 0, mark: 0, customDataUrl: 'data:x' };
    assignUniqueMascots(teams);
    expect(new Set(teams.slice(0, 5).map(t => t.logo.mascot)).size).toBe(5);
    expect(teams[0].logo.mascot).toBe(0);
    expect(teams[5].logo.customDataUrl).toBe('data:x');
  });
});
