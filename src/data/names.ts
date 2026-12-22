// Name pools for generated players, coaches and fictional schools.

export const FIRST_NAMES = `Aaron Adrian Aiden Alex Andre Andrew Anthony Antonio Austin Avery Bennett Blake Brady Brandon Brayden Brent Brock Bryce Caleb Calvin Camden Carson Carter Cedric Chase Chris Clay Cole Colton Connor Cooper Corey Dakota Damon Daniel Dante Darius Darnell David Davis Deion DeMarcus Derek Desmond Devin Dexter Dominic Donovan Drew Dylan Eli Elijah Emmanuel Eric Ethan Evan Ezra Felix Gabe Garrett Gavin Grady Graham Grant Hayden Hunter Isaac Isaiah Jace Jackson Jacob Jaden Jalen Jamal James Jamison Jared Jarvis Jase Javon Jaylen Jeremiah Jerome Jesse Jordan Josh Josiah Julian Justin Kaden Kai Kamari Keenan Keith Kendall Kendrick Kenny Keon Kevin Khalil Kobe Kyle Lamar Landon Lance Leon Levi Logan Luca Lucas Luke Malik Marcus Mario Mason Matt Maurice Max Micah Miles Mitchell Nate Nathan Nico Noah Nolan Omar Owen Parker Patrick Paul Peyton Preston Quentin Quincy Reed Reggie Rhett Ricky Riley Robert Roman Ryan Ryder Sam Sean Seth Shane Shawn Spencer Stephen Sterling Tanner Tate Terrell Terrence Thomas Tobias Travis Trent Trevor Tristan Troy Tucker Ty Tyler Tyrell Tyson Victor Vince Wade Warren Wesley Will Wyatt Xavier Zach Zane Zion`.split(' ');

export const LAST_NAMES = `Adams Alexander Allen Anderson Armstrong Bailey Baker Banks Barnes Bell Bennett Blackwell Booker Bowman Boyd Bradley Brooks Brown Bryant Burke Burns Butler Caldwell Campbell Carter Chambers Clark Cole Coleman Collins Cooper Crawford Cross Cunningham Daniels Davis Dawson Dean Dixon Douglas Duncan Edwards Ellis Evans Fields Fisher Fleming Ford Foster Franklin Freeman Fuller Gaines Garner Garrett Gibson Gordon Graham Grant Graves Gray Green Griffin Hall Hamilton Hardy Harper Harris Hart Hawkins Hayes Henderson Hicks Hill Holland Holmes Howard Hudson Hughes Hunt Jackson James Jenkins Johnson Jones Jordan Kelley Kennedy King Knight Lane Lawson Lee Lewis Little Lockhart Long Lucas Marshall Martin Mason Matthews McCoy McDaniel Meyer Miles Miller Mitchell Moore Morgan Morris Murphy Myers Nash Nelson Newman Norris Owens Palmer Parker Patterson Payne Perry Peters Phillips Pierce Porter Powell Price Quinn Ramsey Reed Reese Reynolds Rhodes Rice Richardson Riley Roberts Robinson Rogers Ross Russell Sanders Saunders Scott Shaw Simmons Sims Smith Spencer Stanley Stephens Stewart Stone Sullivan Taylor Terry Thomas Thompson Tucker Turner Vaughn Walker Wallace Walton Ward Warren Washington Watkins Watson Webb Wells West Wheeler White Wilkins Williams Willis Wilson Woods Wright Young`.split(' ');

/** Invented place names for fictional schools and hometowns. */
export const PLACES = `Ashford,Ashmere,Aubrey,Avalon,Bayport,Beaumont,Bellmont,Benton,Birchwood,Blackridge,Blue Ridge,Bramley,Briarwood,Bridgewater,Brookhaven,Burlingame,Calder,Camden,Canyon,Cedar Falls,Cedarvale,Centerville,Chandler,Clearwater,Cliffside,Coldwater,Copper Creek,Coral Bay,Crescent,Crestview,Cypress,Dalton,Deer Valley,Dover,Dunmore,Eagle Rock,East Lake,Eastbrook,Edgewater,Elk River,Elmhurst,Emerald Coast,Fairhaven,Fairmont,Falcon Ridge,Fallbrook,Fernwood,Fort Garland,Foxborough,Franklin,Glen Arbor,Glenwood,Golden Valley,Grand Prairie,Granite Falls,Greenfield,Greystone,Hamilton,Harbor City,Harper,Hartwell,Hawthorne,Highland,Hillcrest,Holloway,Hollow Creek,Iron Hills,Ivy Bend,Jasper,Juniper,Kensington,Keystone,Kingsport,Lake Ridge,Lakeshore,Landon,Laurel,Ledgewood,Liberty,Lincoln Valley,Lone Pine,Mapleton,Marlow,Meadowbrook,Mesa Verde,Midland,Mill Creek,Mission Hills,Montclair,Moss Point,New Albion,Northfield,Northgate,Oak Harbor,Oakridge,Old Mill,Orchard Park,Palisade,Pine Bluff,Pinecrest,Pioneer,Plainview,Port Royal,Prairie View,Quarry Hill,Queensbury,Ravenwood,Red Cedar,Redstone,Ridgeway,River Bend,Riverton,Rock Harbor,Rockport,Rolling Hills,Rosewood,Saddle Creek,Salem,Sandstone,Shadow Lake,Shelby,Silver Lake,Silverton,Southport,Spring Valley,Stonebridge,Stonewall,Summit,Sun Valley,Sutton,Tall Pines,Thornbury,Timberline,Trinity,Twin Rivers,Union,Valley Forge,Vista,Walnut Grove,Waterford,West Haven,Westbrook,Westfield,Whitewater,Wildwood,Willow Creek,Windham,Winslow,Woodbury`.split(',');

export const MASCOTS = `Badgers,Bandits,Bears,Bison,Blaze,Bobcats,Bulldogs,Cardinals,Cavaliers,Chargers,Comets,Condors,Cougars,Coyotes,Crusaders,Cyclones,Defenders,Dragons,Eagles,Explorers,Falcons,Foxes,Gators,Generals,Gladiators,Golden Hawks,Grizzlies,Guardians,Hawks,Hornets,Huskies,Jaguars,Javelinas,Knights,Lancers,Lions,Lumberjacks,Mammoths,Marauders,Mavericks,Miners,Monarchs,Mustangs,Navigators,Night Owls,Outlaws,Owls,Panthers,Patriots,Pilots,Pioneers,Raiders,Rams,Rangers,Raptors,Ravens,Rebels,Red Foxes,Redhawks,Rockets,Royals,Sabercats,Sentinels,Sharks,Spartans,Stallions,Storm,Thunder,Timberwolves,Titans,Tornadoes,Trailblazers,Vikings,Voyagers,Warhawks,Wildcats,Wolverines,Wolves`.split(',');

export const STATES = `AL AZ AR CA CO CT DE FL GA ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY`.split(' ');

/** School name patterns; {p} is a place name. */
export const SCHOOL_PATTERNS_BIG = ['{p} State', 'University of {p}', '{p} Tech', '{p}', '{p} A&M'];
export const SCHOOL_PATTERNS_SMALL = ['{p} College', '{p} State', '{p} University', 'Central {p}', '{p} Christian', 'North {p}', 'South {p}', '{p} Poly', '{p} Methodist', 'West {p}'];

/** Made-up conference names, chosen so none matches a real conference. */
export const CONFERENCE_NAMES = [
  'Ironclad', 'Silverline', 'Thunder Valley', 'Redstone', 'Bluewater', 'Timberline', 'Sunridge', 'Goldcrest', 'Highplains', 'Copperhead',
  'Riverbend', 'Eaglecrest', 'Granite Peaks', 'Twin Rivers', 'Wildwood', 'Ember Coast', 'Cobalt', 'Crimson Prairie', 'Starfall', 'Harbor Lights',
  'Windswept', 'Hollow Oak', 'Northwind', 'Saltmarsh', 'Pinecrest', 'Brightwater', 'Iron Range', 'Canyonlands', 'Driftwood', 'Summit Ridge', 'Lantern Bay', 'Foxglove',
];
/** Conference names used before version 9 (some matched real conferences). Same order as CONFERENCE_NAMES. */
export const OLD_CONFERENCE_NAMES = ['Atlantic Premier', 'Big Prairie', 'Coastal', 'Frontier', 'Great Lakes', 'Heartland', 'Mountain West', 'Pacific Crest', 'Southern', 'Sun Belt Alliance', 'Capital', 'Central Plains', 'Colonial', 'Gulf South', 'Lone Star', 'Mid-Valley', 'Northern', 'Ozark', 'Piedmont', 'Rocky Mountain', 'Appalachian', 'Bluegrass', 'Cascade', 'Delta', 'Empire', 'Granite', 'Keystone', 'Liberty', 'Midwest', 'Old Dominion', 'Prairie', 'Tidewater'];

/** A short conference code that no other conference in the list uses: "Thunder Valley" -> TVC, "Ironclad" -> IRC. */
export function confAbbr(name: string, taken: Set<string>): string {
  const words = name.split(/[\s-]+/);
  let base = words.length > 1 ? words.map(w => w[0]).join('') : name.slice(0, 2);
  base = base.toUpperCase();
  let abbr = base + 'C', i = 2;
  while (taken.has(abbr)) abbr = (words.length > 1 ? base + name.replace(/[^a-z]/gi, '')[i++] : name.slice(0, ++i)).toUpperCase() + 'C';
  taken.add(abbr);
  return abbr;
}

/** Team color pairs: primary, secondary. */
export const COLOR_PAIRS: [string, string][] = [
  ['#9b1c1c', '#f5f5f4'], ['#1e3a8a', '#f59e0b'], ['#14532d', '#facc15'], ['#581c87', '#f5f5f4'], ['#c2410c', '#1f2937'],
  ['#0f766e', '#f5f5f4'], ['#7f1d1d', '#d4af37'], ['#1d4ed8', '#e5e7eb'], ['#111827', '#f59e0b'], ['#b91c1c', '#111827'],
  ['#065f46', '#e5e7eb'], ['#3730a3', '#fbbf24'], ['#be123c', '#1e293b'], ['#0369a1', '#facc15'], ['#4d7c0f', '#f5f5f4'],
  ['#92400e', '#fef3c7'], ['#1e40af', '#dc2626'], ['#0c4a6e', '#e5e7eb'], ['#6b21a8', '#facc15'], ['#334155', '#f97316'],
  ['#a16207', '#111827'], ['#155e75', '#f97316'], ['#9f1239', '#e5e7eb'], ['#166534', '#f5f5f4'], ['#1e1b4b', '#a3e635'],
];

export const ARCHETYPES: Record<string, string[]> = {
  QB: ['Pocket passer', 'Dual threat', 'Field general', 'Gunslinger'],
  RB: ['Power back', 'Elusive back', 'Receiving back'],
  FB: ['Blocking FB', 'Utility FB'],
  WR: ['Deep threat', 'Possession', 'Slot', 'Route technician'],
  TE: ['Blocking TE', 'Receiving TE', 'Vertical threat'],
  LT: ['Pass protector', 'Run blocker', 'Agile'], LG: ['Power', 'Agile'], C: ['Anchor', 'Agile'], RG: ['Power', 'Agile'], RT: ['Pass protector', 'Run blocker'],
  DE: ['Speed rusher', 'Power rusher', 'Run stopper'], DT: ['Nose tackle', 'Gap shooter', 'Run stopper'],
  OLB: ['Pass rusher', 'Coverage', 'Run stopper'], MLB: ['Field general', 'Run stopper', 'Coverage'],
  CB: ['Man to man', 'Zone', 'Slot corner'], FS: ['Center fielder', 'Hybrid'], SS: ['Box safety', 'Hybrid', 'Zone'],
  K: ['Accurate', 'Power'], P: ['Accurate', 'Power'],
};
