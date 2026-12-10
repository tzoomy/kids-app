// Pinned media key sets (docs/specs/workshop-l2-l4.md, media merged through VO cc03df5 and art 000a5d0). A change to the shipped
// library or voice manifest must update these lists on purpose: the tests compare the real files to them key by key.
/** `src/content/workshopLibraryAssets.json`: 80 webp art ids (bg 31, char 21, prop 28), sorted. */
export const WORKSHOP_LIBRARY_IDS: readonly string[] = [
  'bg-bruno-back', 'bg-bruno-fg', 'bg-bruno-light-day', 'bg-bruno-mid', 'bg-bruno-sky', 'bg-cocopom-back', 'bg-cocopom-fg',
  'bg-cocopom-mid', 'bg-cocopom-sky', 'bg-grandpere-back', 'bg-grandpere-fg', 'bg-grandpere-mid', 'bg-grandpere-sky', 'bg-moustache-back',
  'bg-moustache-fg', 'bg-moustache-light-day', 'bg-moustache-mid', 'bg-moustache-sky', 'bg-pip-back', 'bg-pip-fg', 'bg-pip-mid',
  'bg-pip-sky', 'bg-plume-back', 'bg-plume-fg', 'bg-plume-mid', 'bg-plume-sky', 'bg-town-back', 'bg-town-fg', 'bg-town-light-day',
  'bg-town-mid', 'bg-town-sky', 'char-bruno-asleep', 'char-bruno-awake', 'char-bruno-stir', 'char-coco-asleep', 'char-coco-awake',
  'char-coco-stir', 'char-grandpere-asleep', 'char-grandpere-awake', 'char-grandpere-stir', 'char-moustache-asleep',
  'char-moustache-awake', 'char-moustache-stir', 'char-pip-asleep', 'char-pip-awake', 'char-pip-stir', 'char-plume-asleep',
  'char-plume-awake', 'char-plume-stir', 'char-pom-asleep', 'char-pom-awake', 'char-pom-stir', 'prop-ball-heavy', 'prop-ball-light',
  'prop-balloon-blue', 'prop-balloon-red', 'prop-basket', 'prop-bird', 'prop-birdhouse', 'prop-book', 'prop-boots', 'prop-bucket',
  'prop-catapult', 'prop-cup', 'prop-fence', 'prop-fish', 'prop-glasses', 'prop-hopper', 'prop-key', 'prop-mailbox', 'prop-mailbox-lid',
  'prop-paint-pot', 'prop-parcel', 'prop-peg', 'prop-plank', 'prop-pulley', 'prop-telescope', 'prop-tray-tip', 'prop-wheels', 'prop-whisk',
];
/** `src/content/workshopVoiceAssets.json`: 166 vo ids (he 60, fr 45, en 61), sorted. */
export const WORKSHOP_VOICE_IDS: readonly string[] = [
  'vo-en-fail-almost', 'vo-en-hint-bip-helps', 'vo-en-hint-breathe', 'vo-en-hint-look', 'vo-en-part-balloon', 'vo-en-part-basket',
  'vo-en-part-bird', 'vo-en-part-book', 'vo-en-part-catapult', 'vo-en-part-cup', 'vo-en-part-domino', 'vo-en-part-fish',
  'vo-en-part-lever', 'vo-en-part-plank', 'vo-en-part-pulley', 'vo-en-part-ramp', 'vo-en-part-sandbag', 'vo-en-part-scissors',
  'vo-en-part-seesaw', 'vo-en-part-spring', 'vo-en-win-bravo', 'vo-en-ws-l02-farine', 'vo-en-ws-l02-hint', 'vo-en-ws-l03-debout',
  'vo-en-ws-l03-hint', 'vo-en-ws-l04-colis', 'vo-en-ws-l04-hint', 'vo-en-ws-l05-cinq', 'vo-en-ws-l05-hint', 'vo-en-ws-l06-courrier',
  'vo-en-ws-l06-hint', 'vo-en-ws-l07-hint', 'vo-en-ws-l07-silence', 'vo-en-ws-l08-hint', 'vo-en-ws-l08-vagues', 'vo-en-ws-l09-classe',
  'vo-en-ws-l09-hint', 'vo-en-ws-l09-leger', 'vo-en-ws-l10-coin', 'vo-en-ws-l10-hint', 'vo-en-ws-l11-hint', 'vo-en-ws-l11-plouf',
  'vo-en-ws-l12-bonjour', 'vo-en-ws-l12-hint', 'vo-en-ws-l13-hint', 'vo-en-ws-l13-terre', 'vo-en-ws-l14-cloche', 'vo-en-ws-l14-hint',
  'vo-en-ws-l15-capitaine', 'vo-en-ws-l15-hint', 'vo-en-ws-l16-hint', 'vo-en-ws-l16-lettre', 'vo-en-ws-l16-pareil',
  'vo-en-ws-l17-coucou', 'vo-en-ws-l17-hint', 'vo-en-ws-l18-chut', 'vo-en-ws-l18-hint', 'vo-en-ws-l19-ding', 'vo-en-ws-l21-hint',
  'vo-en-ws-l22-hint', 'vo-en-ws-l23-hint', 'vo-fr-hint-breathe', 'vo-fr-part-balloon', 'vo-fr-part-basket', 'vo-fr-part-bird',
  'vo-fr-part-book', 'vo-fr-part-catapult', 'vo-fr-part-cup', 'vo-fr-part-domino', 'vo-fr-part-fish', 'vo-fr-part-lever',
  'vo-fr-part-plank', 'vo-fr-part-pulley', 'vo-fr-part-ramp', 'vo-fr-part-sandbag', 'vo-fr-part-scissors', 'vo-fr-part-seesaw',
  'vo-fr-part-spring', 'vo-fr-robot-help-goal', 'vo-fr-robot-help-slot', 'vo-fr-win-bravo', 'vo-fr-ws-l02-farine',
  'vo-fr-ws-l02-hint', 'vo-fr-ws-l03-debout', 'vo-fr-ws-l03-hint', 'vo-fr-ws-l03-hint2', 'vo-fr-ws-l04-colis', 'vo-fr-ws-l04-hint',
  'vo-fr-ws-l04-hint2', 'vo-fr-ws-l05-cinq', 'vo-fr-ws-l06-courrier', 'vo-fr-ws-l07-silence', 'vo-fr-ws-l08-vagues',
  'vo-fr-ws-l09-classe', 'vo-fr-ws-l09-leger', 'vo-fr-ws-l10-coin', 'vo-fr-ws-l10-hint', 'vo-fr-ws-l11-plouf', 'vo-fr-ws-l12-bonjour',
  'vo-fr-ws-l13-terre', 'vo-fr-ws-l14-cloche', 'vo-fr-ws-l15-capitaine', 'vo-fr-ws-l16-lettre', 'vo-fr-ws-l16-pareil',
  'vo-fr-ws-l17-coucou', 'vo-fr-ws-l18-chut', 'vo-fr-ws-l19-ding', 'vo-he-fail-almost', 'vo-he-game-balloon-hint',
  'vo-he-game-bubbles-hint', 'vo-he-game-colouring-hint', 'vo-he-game-habitat-hint', 'vo-he-game-hiding-hint',
  'vo-he-game-letter-monster-hint', 'vo-he-game-magic-magnet-hint', 'vo-he-game-number-bridge-hint', 'vo-he-game-orchestra-hint',
  'vo-he-game-picnic-hint', 'vo-he-game-potion-lab-hint', 'vo-he-game-restaurant-hint', 'vo-he-game-seed-flower-hint',
  'vo-he-game-shadow-match-hint', 'vo-he-game-sink-float-hint', 'vo-he-game-sorting-hint', 'vo-he-game-stickers-hint',
  'vo-he-game-travel-suitcase-hint', 'vo-he-game-wardrobe-hint', 'vo-he-game-word-train-hint', 'vo-he-hint-bip-helps',
  'vo-he-hint-look', 'vo-he-part-balloon', 'vo-he-part-basket', 'vo-he-part-bird', 'vo-he-part-book', 'vo-he-part-catapult',
  'vo-he-part-cup', 'vo-he-part-domino', 'vo-he-part-fish', 'vo-he-part-lever', 'vo-he-part-plank', 'vo-he-part-pulley',
  'vo-he-part-ramp', 'vo-he-part-sandbag', 'vo-he-part-scissors', 'vo-he-part-seesaw', 'vo-he-part-spring', 'vo-he-win-bravo',
  'vo-he-ws-l02-hint', 'vo-he-ws-l03-hint', 'vo-he-ws-l04-hint', 'vo-he-ws-l05-hint', 'vo-he-ws-l06-hint', 'vo-he-ws-l07-hint',
  'vo-he-ws-l08-hint', 'vo-he-ws-l09-hint', 'vo-he-ws-l10-hint', 'vo-he-ws-l11-hint', 'vo-he-ws-l12-hint', 'vo-he-ws-l13-hint',
  'vo-he-ws-l14-hint', 'vo-he-ws-l15-hint', 'vo-he-ws-l16-hint', 'vo-he-ws-l17-hint', 'vo-he-ws-l18-hint', 'vo-he-ws-l21-hint',
  'vo-he-ws-l22-hint', 'vo-he-ws-l23-hint',
];


