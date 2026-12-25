// The prize pool - single source of truth, shared by the scattered loot in the
// Prizes section (Prizes.svelte) and the plain list page (/prizes). Per item:
//   src   image basename (/assets/prize_{src}.png)
//   alt   accessible label / what it actually is
//   name  short lowercase name used in the hover caption + the list page
//   c     accent colour (the muted-rainbow palette) used for the hover caption
//   s, r  scatter-only: bounding-box size (comp px, ×--scale) + tilt; ignored by /prizes
//   game  true if it's an indie game (you can pick GAME_PICK_COUNT games instead of one item)
//   frame bracket only: which picture frame it hangs in (see frames.js)
//   bracket  true if it lives in the winners bracket - the third "instead of" branch,
//         only orderable by people marked top 10 for the jam (see PRIZE_BRACKET)
//   img   image basename override, when an item borrows another item's art
//         (placeholders do this). Everything else keys off `src`, so `src` stays unique.
//   href  where the prize links to (store page / product), if any
//   lead  overrides the "that's a"/"that's an" caption lead for names with an article
//   note  optional deemphasized trailing note (e.g. a condition)
//   shopOnly  in the /shop pool but kept out of the landing page scatter
//   opts  choices that must be made before this one can be ordered: an array of
//         { key, label, choices[, note] } groups rendered as button rows in the
//         /prizes modal. Picks land on the order row as one `variant` string
//         ("size: L, color: navy"); see variantText in shop.js. SIZE_OPTION
//         below is the shared apparel size group.
//   shipsFrom  where it ships from when that isn't the person's own country, as
//         the customs box says it. Set = anyone outside the US has to tick that
//         box before ordering (needsCustomsOk in shop.js)
//   madeIn  other countries it ships inside of, so no box there. printful picks
//         the factory per order: hack club shirts to the uk came from the uk, all
//         other countries' from the us; a long sleeve to canada came from latvia
//   blockCountries  countries it can't be ordered to (names from COUNTRY_ALIASES in
//         shop.js, a new country needs an entry there)
//   countryNotes  { country: what's different there }, shown in the popup to people
//         shipping to that country (a substitute, or a grant instead of a parcel)
//   fresh  added this cycle: /prizes shows a little "new!" tag (clear these when the next batch lands)
//   blurb one-sentence description shown in the /shop item modal
import { TSHIRT_SIZES } from './shop.js';

// the shared apparel size group - reuse it on anything that ships in sizes so
// the wording (and the us-sizing note) stays identical across items
export const SIZE_OPTION = { key: 'size', label: 'size', choices: TSHIRT_SIZES, note: 'us sizing!' };
// the printful shirts (hack club tee, jame gam long sleeve) also come in 2XL + 3XL
export const SIZE_OPTION_XL = { ...SIZE_OPTION, choices: [...TSHIRT_SIZES, '2XL', '3XL'] };

export const PRIZES = [
  { src: 'shark',           alt: 'blahaj shark plush',    name: 'blahaj plushie',         c: '#db9591', s: 118, r: -9,  href: 'https://www.ikea.com/us/en/p/blahaj-soft-toy-shark-90373590/', shipsFrom: 'the US', blurb: 'a full meter of friend (the large version) <span style="opacity:.5">may take up to 30 days after ordering to ship</span>' },
  { src: 'hollowknight',    alt: 'Hollow Knight',         name: 'hollow knight',          c: '#dbaf91', s: 94,  r: 7,   game: true, href: 'https://store.steampowered.com/app/367520/Hollow_Knight/' },
  { src: 'silksong',        alt: 'Hollow Knight: Silksong', name: 'hollow knight: silksong', c: '#b991db', s: 92, r: -8,  game: true, shopOnly: true, href: 'https://store.steampowered.com/app/1030300/Hollow_Knight_Silksong/' },
  { src: 'controller',      alt: '8BitDo controller',      name: '8bitdo controller',      c: '#97db91', s: 102, r: 12,  lead: 'that’s an', opts: [{ key: 'color', label: 'color', choices: ['green', 'mint', 'peach', 'purple', 'transparent black'] }], blockCountries: ['brazil', 'colombia', 'qatar'], countryNotes: { uae: "you'll get a card grant to buy it yourself", pakistan: "you'll buy it yourself, and we'll pay you back", latvia: "you'll buy it yourself, and we'll pay you back" }, href: 'https://www.8bitdo.com/ultimate-2c-wireless-controller/', blurb: 'a nice wireless controller for pc and android, with hall effect sticks and triggers' },
  { src: 'steam',           alt: 'Steam gift card',        name: 'steam gift card',        c: '#91a4db', s: 74,  r: -15, href: 'https://store.steampowered.com/digitalgiftcards/', blurb: '$25 of steam wallet money to spend on whatever you like' },
  { src: 'lpd8',            alt: 'Akai LPD8 mk2',          name: 'akai lpd8 mk2',          c: '#91a4db', s: 114, r: -6,  fresh: true, shopOnly: true, blockCountries: ['new zealand'], countryNotes: { mexico: "you'll get a similar midi controller instead" }, href: 'https://www.akaipro.com/lpd8-mk2/', blurb: 'a usb midi controller with 8 velocity-sensitive pads and 8 knobs. works with any daw' },
  { src: 'fangamer',        alt: 'Fangamer gift card',     name: 'fangamer gift card',     c: '#db9591', s: 90,  r: -7,  shopOnly: true, href: 'https://www.fangamer.com/', blurb: '$25 for merch from your favorite games' },
  { src: 'humblebundle',    alt: 'Humble Choice subscription', name: 'humble choice',      c: '#db9591', s: 82,  r: 8,   fresh: true, shopOnly: true, href: 'https://www.humblebundle.com/membership', blurb: 'a month of humble choice: a curated bundle of pc games, yours to keep on steam' },
  { src: 'babaisyou',       alt: 'Baba Is You',            name: 'baba is you',            c: '#97db91', s: 92,  r: -8,  game: true, href: 'https://store.steampowered.com/app/736260/Baba_Is_You/', blurb: '(one of my favorite games)' },
  { src: 'celeste',         alt: 'Celeste',                name: 'celeste',                c: '#91a4db', s: 108, r: 9,   game: true, href: 'https://store.steampowered.com/app/504230/Celeste/', blurb: '(one of my favorite games)' },
  { src: 'deadcells',       alt: 'Dead Cells',             name: 'dead cells',             c: '#91a4db', s: 90,  r: 7,   fresh: true, game: true, shopOnly: true, href: 'https://store.steampowered.com/app/588650/Dead_Cells/' },
  { src: 'terraria',        alt: 'Terraria',               name: 'terraria',               c: '#97db91', s: 90,  r: 7,   game: true, shopOnly: true, href: 'https://store.steampowered.com/app/105600/Terraria/', blurb: '(one of my favorite games)' },
  { src: 'duck',            alt: '150 rubber ducks',       name: '150 rubber ducks',       c: '#b991db', s: 98,  r: -6,  lead: 'that’s', blockCountries: ['italy', 'canada', 'malaysia'], countryNotes: { 'new zealand': "you'll get mini ducks instead of the normal ones" }, blurb: 'one hundred and fifty rubber ducks. yes, really' },
  { src: 'pico8',           alt: 'PICO-8 license',         name: 'pico-8 license',         c: '#db9591', s: 120, r: 4,   href: 'https://www.lexaloffle.com/pico-8.php', blurb: 'a virtual fantasy console for making and playing tiny games, with built-in code, sprite, map, and music editors' },
  { src: 'picotron',        alt: 'Picotron license',       name: 'picotron',               c: '#91a4db', s: 120, r: -4,  fresh: true, shopOnly: true, href: 'https://www.lexaloffle.com/picotron.php', blurb: 'pico-8’s big sibling: a fantasy workstation for making little games, with a code editor, sprite, map and sfx tools' },
  { src: 'minecraft',       alt: 'Minecraft: Java & Bedrock Edition', name: 'minecraft',   c: '#dbaf91', s: 86,  r: 8,   shopOnly: true, href: 'https://www.minecraft.net/en-us/store/minecraft-java-bedrock-edition-pc', blurb: 'java + bedrock for pc. in case you somehow do not have it yet' },
  { src: 'levelup',         alt: 'Level Up! The Guide to Great Video Game Design (3rd ed.)', name: 'level up!', c: '#dbaf91', s: 92, r: 11, lead: 'that’s', fresh: true, shopOnly: true, href: 'https://www.wiley.com/en-us/shop/general-end-user-computing/level-up!-the-guide-to-great-video-game-design-3rd-edition-p-9781394298761', blurb: 'scott rogers on game design: level design, controls, cameras, enemies, bosses, and ui' },
  { src: 'balatro',         alt: 'Balatro',                name: 'balatro',                c: '#b991db', s: 90,  r: 8,   game: true, href: 'https://store.steampowered.com/app/2379780/Balatro/', blurb: '(one of my favorite games)'},
  { src: 'stardew',         alt: 'Stardew Valley',         name: 'stardew valley',         c: '#97db91', s: 92,  r: -10, game: true, shopOnly: true, href: 'https://store.steampowered.com/app/413150/Stardew_Valley/' },
  { src: 'undertale',       alt: 'Undertale',              name: 'undertale',              c: '#db9591', s: 88,  r: 6,   game: true, href: 'https://store.steampowered.com/app/391540/Undertale/', blurb: '(my favorite game)' },
  { src: 'cultofthelamb',   alt: 'Cult of the Lamb',       name: 'cult of the lamb',       c: '#db9591', s: 90,  r: -8,  fresh: true, game: true, shopOnly: true, href: 'https://store.steampowered.com/app/1313140/Cult_of_the_Lamb/' },
  { src: 'ultrakill',       alt: 'ULTRAKILL',              name: 'ultrakill',              c: '#dbaf91', s: 90,  r: 9,   fresh: true, game: true, shopOnly: true, href: 'https://store.steampowered.com/app/1229490/ULTRAKILL/' },
  { src: 'deltarune',       alt: 'DELTARUNE',              name: 'deltarune',              c: '#91a4db', s: 90,  r: -7,  game: true, shopOnly: true, href: 'https://store.steampowered.com/app/1671210/DELTARUNE/', blurb: '(chapters 1+2 are free! this gets you the whole thing)' },
  { src: 'camera',          alt: 'Kodak Charmera',         name: 'kodak charmera',         c: '#db9591', s: 106, r: 6,   blockCountries: ['pakistan', 'saudi arabia'], countryNotes: { uae: "you'll get a card grant to buy it yourself", china: "you'll buy it yourself, and we'll pay you back" }, href: 'https://www.kodak.retopro.co/products/kodak-charmera-br-keychain-digital-camera-blind-box', blurb: 'a keychain-sized digital camera from kodak! takes real photos' },
  { src: 'artofgamedesign', alt: 'The Art of Game Design', name: 'the art of game design', c: '#dbaf91', s: 92,  r: 13,  lead: 'that’s', blockCountries: ['greece', 'croatia'], href: 'https://schellgames.com/art-of-game-design', blurb: 'a classic game design textbook, built around 100+ "lenses" for examining your gameplay' },
  { src: 'magazine',        alt: 'Hack Club magazine',     name: 'hack club magazine',     c: '#dbaf91', s: 92,  r: 9,   shopOnly: true, href: 'https://magazine.hackclub.com/', shipsFrom: 'the US', blurb: 'the official hack club magazine! 150+ of the coolest projects hack clubbers made in 2025' },
  { src: 'vampiresurvivors',alt: 'Vampire Survivors',      name: 'vampire survivors',      c: '#dbaf91', s: 90,  r: -7,  game: true, href: 'https://store.steampowered.com/app/1794680/Vampire_Survivors/' },
  { src: 'megabonk',        alt: 'Megabonk',               name: 'megabonk',               c: '#97db91', s: 90,  r: 8,   game: true, shopOnly: true, href: 'https://store.steampowered.com/app/3405340/Megabonk/', blurb: '(bonk)' },
  { src: 'bindingofisaac',  alt: 'The Binding of Isaac: Rebirth', name: 'the binding of isaac', c: '#97db91', s: 90, r: -6, lead: 'that’s', fresh: true, game: true, shopOnly: true, href: 'https://store.steampowered.com/app/250900/The_Binding_of_Isaac_Rebirth/' },
  { src: 'thumby',          alt: 'Thumby handheld',        name: 'thumby',                 c: '#97db91', s: 96,  r: -13, opts: [{ key: 'color', label: 'color', choices: ['gray', 'clear', 'pink', 'teal'] }], blockCountries: ['india', 'pakistan'], href: 'https://thumby.us/', shipsFrom: 'the US', blurb: 'a playable game console the size of your thumbnail, programmable in python' },
  { src: 'aseprite',        alt: 'Aseprite license',       name: 'aseprite license',       c: '#91a4db', s: 86,  r: -5,  lead: 'that’s an', href: 'https://www.aseprite.org/', blurb: 'the industry-standard pixel art and animation editor (i used it to draw this website)' },
  { src: 'tilesetter',      alt: 'Tilesetter',             name: 'tilesetter',             c: '#97db91', s: 86,  r: -9,  fresh: true, shopOnly: true, href: 'https://www.tilesetter.org/', blurb: 'a tileset editor that generates a full autotile set, corners and all, from a few base tiles' },
  { src: 'outerwilds',      alt: 'Outer Wilds',            name: 'outer wilds',            c: '#91a4db', s: 94,  r: 11,  game: true, href: 'https://store.steampowered.com/app/753640/Outer_Wilds/' },
  { src: 'papersplease',    alt: 'Papers, Please',         name: 'papers, please',         c: '#b991db', s: 88,  r: -12, game: true, href: 'https://store.steampowered.com/app/239030/Papers_Please/' },
  { src: 'pizzatower',      alt: 'Pizza Tower',            name: 'pizza tower',            c: '#97db91', s: 90,  r: 9,   game: true, href: 'https://store.steampowered.com/app/2231450/Pizza_Tower/' },
  { src: 'omori',           alt: 'OMORI',                  name: 'omori',                  c: '#db9591', s: 90,  r: -6,  game: true, shopOnly: true, href: 'https://store.steampowered.com/app/1150690/OMORI/' },
  { src: 'geometrydash',    alt: 'Geometry Dash',          name: 'geometry dash',          c: '#dbaf91', s: 90,  r: -10, fresh: true, game: true, shopOnly: true, href: 'https://store.steampowered.com/app/322170/Geometry_Dash/' },
  { src: 'pixelcomposer',   alt: 'Pixel Composer',         name: 'pixel composer',         c: '#dbaf91', s: 88,  r: -8,  lead: 'that’s', href: 'https://pixel-composer.com/', blurb: 'a node-based tool for pixel art effects and animation' },
  { src: 'otamatone',       alt: 'Otamatone',              name: 'otamatone',              c: '#b991db', s: 96,  r: -12, lead: 'that’s an', opts: [{ key: 'color', label: 'color', choices: ['black', 'blue', 'white'] }], blockCountries: ['india', 'pakistan'], href: 'https://hamee.com/collections/otamatone', blurb: 'the famous singing synth' },
  { src: 'po12',            alt: 'Teenage Engineering PO-12', name: 'teenage engineering po-12', c: '#91a4db', s: 90, r: -12, href: 'https://teenage.engineering/store/po-12', blurb: 'a calculator-sized drum machine: 16 sounds, a 16-step sequencer, and a built-in speaker' },
  { src: 'assetforge',      alt: 'Asset Forge + Kenney Shape', name: 'asset forge + kenney shape', c: '#b991db', s: 96, r: 7, lead: 'that’s', fresh: true, shopOnly: true, href: 'https://kenney.nl/tools/asset-forge', blurb: 'two of kenney’s tools: asset forge builds 3d models by snapping premade blocks together, kenney shape makes sprites out of voxels' },
  { src: 'lethalcompany',   alt: 'Lethal Company',         name: 'lethal company',         c: '#97db91', s: 92,  r: 9,   game: true, href: 'https://store.steampowered.com/app/1966720/Lethal_Company/', blurb: '(one of my favorite games)' },
  { src: 'ashorthike',      alt: 'A Short Hike',           name: 'a short hike',           c: '#dbaf91', s: 90,  r: -8,  game: true, shopOnly: true, href: 'https://store.steampowered.com/app/1055540/A_Short_Hike/' },
  { src: 'downwell',        alt: 'Downwell',               name: 'downwell',               c: '#91a4db', s: 88,  r: 10,  game: true, shopOnly: true, href: 'https://store.steampowered.com/app/360740/Downwell/' },
  { src: 'denshattack',     alt: 'Denshattack!',           name: 'denshattack!',           c: '#db9591', s: 90,  r: -7,  fresh: true, game: true, shopOnly: true, href: 'https://store.steampowered.com/app/2524850/Denshattack/' },
  { src: 'oneshot',         alt: 'OneShot',                name: 'oneshot',                c: '#dbaf91', s: 90,  r: 9,   game: true, shopOnly: true, href: 'https://store.steampowered.com/app/420530/OneShot/' },
  { src: 'inscryption',     alt: 'Inscryption',            name: 'inscryption',            c: '#b991db', s: 92,  r: -11, game: true, shopOnly: true, href: 'https://store.steampowered.com/app/1092790/Inscryption/' },
  { src: 'animalwell',      alt: 'ANIMAL WELL',            name: 'animal well',            c: '#97db91', s: 90,  r: 7,   game: true, shopOnly: true, href: 'https://store.steampowered.com/app/813230/ANIMAL_WELL/', blurb: '(one of my favorite games of all time)' },
  { src: 'obradinn',        alt: 'Return of the Obra Dinn', name: 'return of the obra dinn', c: '#db9591', s: 92, r: -5,  game: true, shopOnly: true, href: 'https://store.steampowered.com/app/653530/Return_of_the_Obra_Dinn/' },
  { src: 'xppen',           alt: 'XPPen Deco 640 drawing tablet', name: 'xppen deco 640',   c: '#b991db', s: 110, r: 6,  fresh: true, blockCountries: ['costa rica', 'egypt'], href: 'https://www.xp-pen.com/product/deco-640.html', blurb: 'an entry-level drawing tablet with a battery-free pressure-sensitive pen, usb-c, and 8 shortcut keys' },
  { src: 'kenney',          alt: 'Kenney Game Assets All-in-1', name: 'kenney game asset bundle', c: '#db9591', s: 100, r: -7, lead: 'that’s the', shopOnly: true, href: 'https://kenney.itch.io/kenney-game-assets', blurb: 'an all-in-1 game asset bundle: tens of thousands of 2d, 3d, audio, and ui game assets' },
  { src: 'nektar',          alt: 'Nektar SE25 midi keyboard', name: 'nektar se25',          c: '#91a4db', s: 118, r: -6,  blockCountries: ['india', 'brazil', 'south korea', 'argentina', 'venezuela', 'indonesia', 'south africa', 'new zealand', 'malaysia'], countryNotes: { philippines: "you'll get a similar keyboard instead (the donner n-32)" }, href: 'https://nektartech.com/se25-midi-controller/', blurb: 'a slim 25-key usb midi keyboard, for making your game some music' },
  { src: 'stylophone',      alt: 'Stylophone S-1',         name: 'stylophone s-1',         c: '#dbaf91', s: 96,  r: 9,   blockCountries: ['new zealand', 'singapore'], href: 'https://stylophone.com/product/stylophone-s-1/', blurb: 'the pocket synth you play with a stylus. an icon since 1968' },
  { src: 'pixelover',       alt: 'PixelOver',              name: 'pixelover',              c: '#91a4db', s: 86,  r: 10,  fresh: true, shopOnly: true, href: 'https://pixelover.io/', blurb: 'converts images and 3d renders into pixel art, and rigs it with bones to animate' },
  { src: 'bandcamp',        alt: 'Bandcamp gift card',     name: 'bandcamp gift card',     c: '#91a4db', s: 90,  r: 6,   shopOnly: true, href: 'https://bandcamp.com/gift_cards', blurb: '$20 for music from independent artists' },
  { src: 'superhexagon',    alt: 'Super Hexagon',          name: 'super hexagon',          c: '#91a4db', s: 88,  r: -9,  game: true, shopOnly: true, href: 'https://store.steampowered.com/app/221640/Super_Hexagon/' },
  { src: 'hotlinemiami',    alt: 'Hotline Miami',          name: 'hotline miami',          c: '#b991db', s: 92,  r: 8,   game: true, shopOnly: true, href: 'https://store.steampowered.com/app/219150/Hotline_Miami/' },
  { src: 'mecchachameleon', alt: 'MECCHA CHAMELEON',       name: 'meccha chameleon',       c: '#97db91', s: 90,  r: 8,   fresh: true, game: true, shopOnly: true, href: 'https://store.steampowered.com/app/4704690/MECCHA_CHAMELEON/' },
  { src: 'supermeatboy',    alt: 'Super Meat Boy',         name: 'super meat boy',         c: '#db9591', s: 90,  r: -7,  game: true, shopOnly: true, href: 'https://store.steampowered.com/app/40800/Super_Meat_Boy/' },
  { src: 'crueltysquad',    alt: 'Cruelty Squad',          name: 'cruelty squad',          c: '#97db91', s: 92,  r: 11,  game: true, shopOnly: true, href: 'https://store.steampowered.com/app/1388770/Cruelty_Squad/' },
  { src: 'tinytraffic',     alt: 'Tiny Traffic',           name: 'tiny traffic',           c: '#91a4db', s: 90,  r: -8,  fresh: true, game: true, shopOnly: true, href: 'https://store.steampowered.com/app/1445980/Tiny_Traffic/' },
  { src: 'endacopia',       alt: 'Endacopia',              name: 'endacopia',              c: '#b991db', s: 90,  r: 7,   fresh: true, game: true, shopOnly: true, href: 'https://store.steampowered.com/app/2684630/Endacopia/' },
  { src: 'whiteknuckle',    alt: 'White Knuckle',          name: 'white knuckle',          c: '#97db91', s: 90,  r: -9,  fresh: true, game: true, shopOnly: true, href: 'https://store.steampowered.com/app/3195790/White_Knuckle/' },
  { src: 'tshirt',          alt: 'Jame Gam t-shirt',        name: 'jame gam t-shirt',       c: '#97db91', s: 96,  r: 8,   opts: [SIZE_OPTION], shipsFrom: 'the US', blurb: 'official jame gam shirt! <a href="https://cdn.hackclub.com/01a03f1a-92dc-7fa3-a8c6-a15cd20afbf9/1.png" target="_blank" rel="noopener">size chart</a>' },
  { src: 'hcshirt',         alt: 'Hack Club t-shirt',       name: 'hack club t-shirt',      c: '#db9591', s: 96,  r: -7,  fresh: true, opts: [SIZE_OPTION_XL], shipsFrom: 'the US', madeIn: ['uk'], blurb: 'a hack club shirt! "hack club" on the front, "hacker kit" on the back. <a href="https://cdn.hackclub.com/01a242e6-1008-76ba-8fe4-6254459cb990/hc-tshirt-size-chart-s3xl.png" target="_blank" rel="noopener">size chart</a>' },
  { src: 'sweatshirt',      alt: 'Jame Gam long sleeve',    name: 'jame gam long sleeve',   c: '#b991db', s: 96,  r: 6,   fresh: true, opts: [SIZE_OPTION_XL], shipsFrom: 'the US or EU', blurb: 'a cozy jame gam long sleeve! <a href="https://cdn.hackclub.com/01a242de-20aa-75e7-85b1-3e79d6932093/jg-sweatshirt-size-chart.png" target="_blank" rel="noopener">size chart</a>' },

  // ---- winners bracket ----
  // The top-10 tier. Upgraded versions of pool prizes reuse the pool's art via
  // `img`; the rest have their own sprites. No blurbs here on purpose.
  { src: 'b_steam', frame: 'round',      alt: '$100 Steam gift card',          name: '$100 steam gift card',        img: 'steam',     c: '#91a4db', bracket: true, href: 'https://store.steampowered.com/digitalgiftcards/', blurb: '$100 of steam wallet money' },
  { src: 'b_fangamer', frame: 'ornate',   alt: '$100 Fangamer gift card',   name: '$100 fangamer gift card', img: 'fangamer',  c: '#db9591', bracket: true, href: 'https://www.fangamer.com/', blurb: '$100 for merch from your favorite games' },
  { src: 'b_flstudio', frame: 'oval',   alt: 'FL Studio License',                 name: 'fl studio license',               c: '#dbaf91', bracket: true, href: 'https://www.image-line.com/fl-studio/', blurb: 'a lifetime license for the fl studio audio workstation' },
  { src: 'b_retroidclassic', frame: 'acanthus', alt: 'Retroid Pocket Classic', name: 'retroid pocket classic', c: '#97db91', bracket: true, href: 'https://www.goretroid.com/collections/retro-game-system/products/retroid-pocket-classic', blurb: 'a pocket gaming handheld for emulators' },
  { src: 'b_retroid4pro', frame: 'gilt', alt: 'Retroid Pocket 4 Pro',     name: 'retroid pocket 4 pro',    c: '#97db91', bracket: true, href: 'https://www.goretroid.com/collections/retro-game-system/products/retroid-pocket-4-handheld', blurb: 'a pocket gaming handheld for emulators' },
  { src: 'b_gtavi', frame: 'beaded',      alt: 'Grand Theft Auto VI (Ultimate Edition preorder)', name: 'gta vi ultimate preorder', c: '#b991db', bracket: true, href: 'https://www.rockstargames.com/VI', blurb: 'gta 6! ultimate edition' },
  { src: 'b_steamworks', frame: 'salon', alt: 'Steam publishing license',  name: 'steam publishing license', c: '#91a4db', bracket: true, href: 'https://partner.steamgames.com/', blurb: 'a license to publish your game on steam for real' },
  { src: 'b_mxmaster4', frame: 'plain',  alt: 'Logitech MX Master 4',      name: 'logitech mx master 4',    c: '#dbaf91', bracket: true, href: 'https://www.logitech.com/en-us/shop/p/mx-master-4', blurb: 'logitech\'s flagship mouse' },
  { src: 'b_whch720n', frame: 'slim',   alt: 'Sony WH-CH720N headphones', name: 'sony wh-ch720n headphones',          c: '#91a4db', bracket: true, href: 'https://electronics.sony.com/audio/headphones/headband/p/whch720n-b', blurb: 'high-quality wireless headphones' },
  { src: 'b_8bitdokb',   frame: 'scroll', alt: '8BitDo Retro Mechanical Keyboard', name: '8bitdo retro mechanical keyboard', c: '#b991db', bracket: true, blockCountries: ['india'], href: 'https://www.8bitdo.com/retro-mechanical-keyboard/', blurb: 'an nes mechanical keyboard' },
  { src: 'b_polaroidgo', frame: 'gilt',  alt: 'Polaroid Go Starter Set',    name: 'polaroid go', c: '#97db91', bracket: true, href: 'https://www.polaroid.com/en_us/products/polaroid-go-starter-set/white', blurb: 'the tiniest instant camera. the starter set, so film included' },
  { src: 'b_humble', frame: 'shadowed',     alt: 'Humble Choice for one year',   name: 'humble choice (1 year)',  img: 'humblebundle', c: '#db9591', bracket: true, href: 'https://www.humblebundle.com/membership', blurb: 'twelve months of free pc games' }
];

// bench (want, but too pricey for now): raspberry pi 5 (~$80 for the 8gb board,
// more like ~$100 landed with a psu + sd card)

// how many indie games you can take instead of one item from the pool
export const GAME_PICK_COUNT = 2;

// the indie games (you can pick GAME_PICK_COUNT of these instead of one physical
// prize) and everything else, split for the list page + shop. Order preserved.
export const PRIZE_GAMES = PRIZES.filter((p) => p.game && !p.bracket);
export const PRIZE_STUFF = PRIZES.filter((p) => !p.game && !p.bracket);

// the winners bracket: a third "instead of" branch, open only to people marked
// top 10 for the jam (`winners_bracket` on their submission row). Everyone else
// still sees the section - it is aspirational, and browsing it is the point -
// but the tiles lock once they're actually in picking mode.
// PLACEHOLDER CONTENT: these borrow existing art via `img` while the real
// bracket pool + sprites get drawn. Swap the names/blurbs and drop `img` once
// there's real art at /assets/prize_{src}.png.
export const PRIZE_BRACKET = PRIZES.filter((p) => p.bracket);

// the art basename for an item - `img` when it borrows someone else's art, else
// `src`. Takes an item or a bare src, because the order row only stores names
// and the your-pick card works back from srcs.
const IMG_BY_SRC = new Map(PRIZES.map((p) => [p.src, p.img ?? p.src]));
export const imgOf = (x) => {
  const src = typeof x === 'string' ? x : x?.src;
  return IMG_BY_SRC.get(src) ?? src;
};

// srcs that have a prizehd_{src}.png - a 2x-pixel-grid version for the big
// spots (/shop modal, the your-pick card). Generated from the figma originals
// + steam art by claude-workspace/prize-originals/make-prize.sh, which also
// documents the sprite recipe. Still missing:
// pico8, aseprite, pixelcomposer, po12, kenney.
export const PRIZE_HD = new Set([
  'artofgamedesign', 'babaisyou', 'camera', 'celeste', 'controller', 'duck',
  'hollowknight', 'mascot', 'shark', 'steam', 'thumby',
  'balatro', 'stardew', 'pizzatower', 'vampiresurvivors',
  'outerwilds', 'papersplease', 'lethalcompany', 'undertale',
  'ashorthike', 'downwell', 'inscryption', 'animalwell', 'obradinn',
  'superhexagon', 'hotlinemiami', 'supermeatboy', 'crueltysquad',
  'silksong',
  'deltarune', 'megabonk', 'otamatone', 'ceiling', 'minecraft',
  'fangamer', 'magazine',
  'terraria', 'omori', 'oneshot', 'bandcamp', 'tshirt', 'hcshirt', 'sweatshirt', 'nektar', 'stylophone',
  'cultofthelamb', 'deadcells', 'bindingofisaac', 'geometrydash', 'ultrakill',
  'mecchachameleon', 'denshattack', 'levelup', 'lpd8', 'assetforge', 'tinytraffic', 'endacopia', 'whiteknuckle',
  'tilesetter', 'pixelover', 'humblebundle', 'xppen',
  // winners bracket
  'b_flstudio', 'b_retroidclassic', 'b_retroid4pro', 'b_gtavi',
  'b_steamworks', 'b_mxmaster4', 'b_whch720n', 'b_8bitdokb', 'b_polaroidgo'
]);
