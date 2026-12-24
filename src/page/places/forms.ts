// What a word says of a piece of furniture: its measures and how it is made. Nobody has to be told how wide a bench is, or that a sofa has arms. The word is
// `kind`, or else the piece's own name; whatever was said beside it stands as it was said. A bench asked for by its name alone was a kitchen chair, and out of
// doors an armchair stood on the grass, because nothing here knew the word.
import { mended } from '../mend.ts';
import type { Say } from './words.ts';

/** Where it stands: under the sky, and in what room. */
export interface Where { outdoors: boolean; room: string }
type Form = [word: string, heard: RegExp, say: Say | ((n: string, w: Where, soft: boolean) => Say)];
const SOFT = /leather|velvet|wool|linen|cotton|vinyl|fabric|cloth|suede|upholst|plush|corduroy|silk|satin|tweed|denim/;

// ---------- seats: height is that of the seat, back.height what rises over it ----------
const SEATS: Form[] = [
  ['swings', /\b(play ?ground swings?|child'?s? swing|kids'? swing|tree swing|rope swing|tyre swing|tire swing|swings|swing set)\b/, n => ({ hangs: { seats: /\b(tree|rope|tyre|tire)\b/.test(n) ? 1 : 2, frame: !/\b(tree|rope|tyre|tire)\b/.test(n), by: /\b(rope|tree|tyre|tire)\b/.test(n) ? 'ropes' : 'chains' } })],
  ['swing seat', /\b(porch|garden|patio|love)? ?swing(ing)? ?(seat|bench|chair|sofa)?\b/, { hangs: true, width: 1.4 }],
  ['hammock', /\bhammock\b/, { sling: 'hammock', width: 3.3 }],
  ['deck chair', /\b(deck|beach|sling|canvas) ?chair\b/, { sling: 'deck', width: 0.6 }],
  ['sun lounger', /\b(sun ?(lounger|bed)|lounger|pool ?chair|chaise longue|steamer ?chair)\b/, { sling: 'lounger', width: 0.68 }],
  ['adirondack chair', /\b(adirondack|muskoka|cape cod)\b/, { back: { shape: 'fan', height: 0.62 }, width: 0.76, made: 'wood' }],
  ['chesterfield', /\bchesterfield\b/, { width: 2.05, depth: 0.92, made: 'leather', tufted: 'buttons', arms: 'rolled', back: { shape: 'square', height: 0.36 }, studs: true }],
  ['sofa', /\b(sofa|couch|settee|love ?seat|divan)\b/, (n, w) => ({ width: /love|two ?seat|small/.test(n) ? 1.5 : /corner|sectional|large|long/.test(n) ? 2.5 : 2, depth: 0.92, made: 'linen', arms: w.outdoors || /garden|patio|outdoor|scandi|teak/.test(n) ? 'wood' : 'rolled', ...(w.outdoors ? { color: '#ddd3bf', wood: '#9a7a52' } : {}) })],
  ['booth', /\b(booth|banquette)\b/, { width: 1.2, depth: 0.56, height: 0.46, made: 'leather', color: '#a3262a', back: { shape: 'square', height: 0.62 }, tufted: 'channels', arms: false, legs: 'none' }],
  ['throne', /\bthrone\b/, { width: 0.8, depth: 0.62, height: 0.5, made: 'velvet', color: '#8a1f2a', back: { shape: 'square', height: 1.05 }, arms: 'wood', wood: '#b08a3a', studs: true }],
  ['pew', /\b(pews?|(church|chapel) bench(es)?)\b/, { width: 2.4, depth: 0.42, height: 0.45, made: 'wood', back: { shape: 'solid', height: 0.48 }, legs: 'block' }],
  ['settle', /\bsettle\b/, { width: 1.35, depth: 0.42, made: 'wood', back: { shape: 'solid', height: 0.85 }, legs: 'block', arms: true }],
  ['piano stool', /\bpiano ?(stool|bench|seat)\b/, { width: 0.66, depth: 0.36, height: 0.49, made: 'leather', color: '#1f1d1e', back: 0, legs: 'square', wood: '#1a1718', tufted: 'biscuit' }],
  ['foot stool', /\b(foot ?stool|ottoman|pouff?e?|hassock|tuffet)\b/, { width: 0.56, depth: 0.46, height: 0.38, back: 0, made: 'velvet' }],
  ['milking stool', /\b(milking|three ?legged|cobbler'?s?) ?stool\b/, { width: 0.3, height: 0.28, back: 0, made: 'wood', shape: 'round', legs: { made: 'tapered', count: 3 } }],
  ['bar stool', /\b(bar|counter|kitchen|island|high|diner|saloon) ?stools?\b/, n => ({ back: 0, width: 0.36, height: /kitchen|counter|island/.test(n) ? 0.66 : 0.76, ...(/diner/.test(n) ? { made: 'leather', color: '#a3262a', legs: 'pedestal' } : {}) })],
  ['stool', /\bstools?\b/, { back: 0, width: 0.34, height: 0.46, shape: 'round' }],
  ['cushion', /\b(floor ?cushion|cushion|zabuton|bean ?bag)\b/, { width: 0.56, depth: 0.56, height: 0.1, back: 0, legs: 'none', made: 'linen' }],
  ['stone bench', /\b(stone|marble|granite|slate|sandstone|concrete) ?bench\b/, n => ({ width: 1.5, depth: 0.46, height: 0.45, made: 'stone', back: 0, ...(/concrete/.test(n) ? { color: '#a5a39b' } : {}) })],
  ['log bench', /\b(log|trunk|rustic|half ?log|tree) ?bench\b/, { width: 1.6, depth: 0.42, height: 0.44, made: 'logs', back: 0 }],
  ['garden bench', /\b(garden|teak|memorial|churchyard|cottage|patio|wooden|porch) ?bench\b/, { width: 1.5, depth: 0.5, height: 0.44, made: 'wood', legs: 'wood', back: { shape: 'ladder', height: 0.46 }, arms: true }],
  ['locker bench', /\b(gym|locker ?room|changing|school|trestle|hall|mess) ?bench\b/, { width: 1.8, depth: 0.3, height: 0.45, made: 'wood', back: 0 }],
  ['park bench', /\b(park|street|station|platform|promenade|city|bus ?stop|iron|public|seaside) ?(bench|seat)(es)?\b/, { width: 1.6, depth: 0.46, height: 0.44, made: 'wood', legs: 'iron', back: { shape: 'slats', height: 0.42 }, arms: true }],
  ['bench', /\bbench(es)?\b/, (_n, w, soft) => (soft ? { width: 1.3, depth: 0.42, back: 0 } : w.outdoors ? { width: 1.6, depth: 0.46, height: 0.44, made: 'wood', legs: 'iron', back: { shape: 'slats', height: 0.42 }, arms: true } : { width: 1.4, depth: 0.34, height: 0.45, made: 'wood', back: 0 })],
  ['wing chair', /\bwing ?(back|ed)? ?(arm ?)?chair\b|\bwing ?back\b/, { width: 0.8, depth: 0.84, made: 'velvet', arms: 'rolled', back: { shape: 'wing', height: 0.72 } }],
  ['club chair', /\b(club|cigar) ?chair\b/, { width: 0.88, depth: 0.88, made: 'leather', arms: 'rolled', back: { shape: 'square', height: 0.4 } }],
  ['tub chair', /\b(tub|bucket|barrel|shell) ?chair\b/, { width: 0.72, depth: 0.7, made: 'velvet', back: { shape: 'tub', height: 0.36 } }],
  ['cinema seat', /\b(cinema|theat(re|er)|auditorium|movie|opera) ?(seat|chair)?(s|ing)?\b/, { width: 0.56, depth: 0.56, height: 0.45, made: 'velvet', color: '#8a1f2a', arms: 'slim', legs: 'none', back: { shape: 'square', height: 0.56 } }],
  ['armchair', /\b(arm ?chair|easy ?chair|lounge ?chair|recliner|reading ?chair|fireside ?chair|nursing ?chair)\b/, n => ({ width: 0.86, depth: 0.88, made: 'velvet', arms: /lounge|nursing/.test(n) ? 'wood' : 'rolled', back: { shape: 'square', height: 0.5 } })],
  ['office chair', /\b(office|swivel|task|gaming|computer|executive|conference) ?chair\b/, { width: 0.62, depth: 0.58, height: 0.48, made: 'leather', color: '#22252a', legs: 'castors', arms: 'slim', back: { shape: 'square', height: 0.58 } }],
  ['rocking chair', /\brock(ing|er)\b/, { rocker: true, made: 'wood', width: 0.58, depth: 0.48, height: 0.42, arms: true, back: { shape: 'spindles', height: 0.68 } }],
  ['desk chair', /\b(desk|writing|captain'?s?) ?chair\b/, { width: 0.56, depth: 0.48, height: 0.45, made: 'wood', arms: true, back: { shape: 'spindles', height: 0.4 } }],
  ['school chair', /\b(school|class ?room|pupil'?s?|student'?s?|exam) ?chair\b/, { width: 0.4, depth: 0.38, height: 0.44, made: 'wood', legs: 'metal', back: { shape: 'solid', height: 0.34 } }],
  ['waiting chair', /\b(waiting|visitor'?s?|hospital|canteen|plastic|stacking) ?(room )?(chair|seat)s?\b/, { width: 0.48, depth: 0.46, height: 0.44, made: 'plastic', color: '#4f7f94', legs: 'metal', back: { shape: 'solid', height: 0.36 } }],
  ['folding chair', /\b(folding|card|camp|camping) ?chair\b/, { width: 0.45, depth: 0.42, height: 0.45, made: 'wood', legs: 'trestle', back: { shape: 'ladder', height: 0.36 } }],
  ['high chair', /\b(high|baby|infant) ?chair\b/, { width: 0.42, depth: 0.38, height: 0.56, made: 'wood', arms: true, back: { shape: 'spindles', height: 0.32 } }],
  ['bistro chair', /\b(bistro|caf[eé]|bentwood|thonet) ?chair\b/, (_n, w) => ({ width: 0.42, depth: 0.42, height: 0.46, made: w.outdoors ? 'metal' : 'wood', color: w.outdoors ? '#2f4a3f' : '#3f2a1e', shape: 'round', back: { shape: 'cross', height: 0.42 } })],
  ['wicker chair', /\b(wicker|rattan|cane|bamboo) ?(arm ?)?chair\b/, { width: 0.6, depth: 0.56, height: 0.42, made: 'cane', arms: true, back: { shape: 'spindles', height: 0.46 } }],
  ['garden chair', /\b(garden|patio|lawn|porch|terrace|balcony|outdoor) ?chair\b/, { width: 0.54, depth: 0.46, height: 0.44, made: 'wood', arms: true, back: { shape: 'ladder', height: 0.46 } }],
  ['windsor chair', /\bwindsor\b/, { width: 0.52, depth: 0.45, made: 'wood', arms: true, back: { shape: 'spindles', height: 0.56 } }],
  ['ladder-back chair', /\bladder ?back\b/, { width: 0.46, depth: 0.42, made: 'reed', back: { shape: 'ladder', height: 0.62 } }],
  ['dining chair', /\bdining ?(room )?chairs?\b/, (_n, _w, soft) => (soft ? { width: 0.5, depth: 0.56, height: 0.46, back: { shape: 'square', height: 0.5 }, arms: false } : { width: 0.46, depth: 0.44, height: 0.46, made: 'wood', back: { shape: 'splat', height: 0.52 } })],
  ['kitchen chair', /\bkitchen ?chairs?\b/, { width: 0.45, depth: 0.43, height: 0.45, made: 'wood', back: { shape: 'spindles', height: 0.44 } }],
];
/** What is soft by its own word: it is that out of doors as well. */
const STUFFED = /^(chesterfield|sofa|booth|throne|piano stool|foot stool|cushion|wing chair|club chair|tub chair|cinema seat|armchair|office chair)$/;

// ---------- what somebody is worked on (trade.ts): `stand` says what carries it; back.down is how far its back is let down, in degrees from upright ----------
const TRADES: Form[] = [
  ['dentist chair', /\b(dentists?'?s?|dental|orthodont\w*) ?(chair|seat|couch|unit)\b|^(dentist|dental)$/, { stand: 'lift', width: 0.56, height: 0.54, back: { down: 50 }, headrest: true, legrest: 20, arms: 'slim', lamp: true, tray: true, basin: true }],
  ['tattoo chair', /\b(tattoo\w*|piercing|podiatr\w*|chiropod\w*|pedicure|beauty|facial|treatment|reclining patient) ?(chair|seat)\b/, { stand: 'column', width: 0.58, height: 0.6, color: '#24272b', back: { down: 42 }, headrest: true, legrest: 25, arms: 'slim' }],
  ['barber chair', /\b(barber'?s?|shaving) ?(chair|seat)\b/, { stand: 'column', width: 0.56, height: 0.56, color: '#9c2a2c', back: { down: 14, height: 0.5 }, headrest: true, footrest: true, arms: true }],
  ['salon chair', /\b(hair ?dress(er'?s?|ing)|hair|stylist'?s?|salon|styling|hydraulic) ?(chair|seat)\b/, { stand: 'column', width: 0.54, height: 0.52, color: '#2b2c2f', back: { down: 10, height: 0.4 }, headrest: false, footrest: true, arms: 'slim' }],
  ['operating table', /\b(operating|surgical|surgery|surgeon'?s?|theatre|autopsy) ?(table|bench|bed|couch)\b/, { stand: 'block', width: 0.54, length: 2, height: 0.92, color: '#24282c' }],
  ['massage table', /\b(massage|physio\w*|therapy|chiropract\w*|osteopath\w*|spa|treatment) ?(table|couch|bed|bench)\b/, { stand: 'legs', width: 0.72, length: 1.9, height: 0.7, color: '#3f6f6a' }],
  ['examination couch', /\b(examin\w+|medical|doctor'?s?|clinic|patient'?s?) ?(table|couch|bench)\b|\bexam ?(couch|bed)\b/, { stand: 'frame', width: 0.62, length: 1.9, height: 0.74, back: { down: 58 }, paper: true, color: '#46708a' }],
  ['stretcher', /\b(stretchers?|gurneys?|hospital ?trolleys?|patient ?trolleys?|ambulance ?beds?)\b/, { stand: 'trolley', width: 0.6, length: 2, height: 0.82, back: { down: 62 }, color: '#2f4a5c' }],
  ['bench desk', /\b(old|old ?fashioned|victorian|antique|vintage|wooden|double|twin|two ?seat\w*) ?(school|pupil'?s?|class ?room) ?desks?\b|\b(bench ?desk|desk ?(and|with) ?(a )?bench|school ?bench)(es|s)?\b/, { stand: 'pupils', width: 1.1, depth: 1.05, height: 0.72 }],
];

// ---------- tables ----------
const TABLES: Form[] = [
  // What is sold there stands on it, under its canvas.
  ['market stall', /\b(market|fruit|vegetable|flower|bread|cheese|fish|food|spice|sweet|street|trading|farmers?'?s?|lemonade) ?(stalls?|stands?|booths?|tables?)\b|(?<!(horse|stable|shower|toilet|cow) ?)\bstalls?\b/, n => ({ width: 2.2, depth: 0.86, height: 0.8, made: 'planks', legs: 'trestle', awning: true, cloth: { color: '#e4dbc6', hang: 0.62 }, holds: /flower/.test(n) ? ['flowers', 'baskets', 'flowers'] : /bread|bak/.test(n) ? ['bread', 'baskets', 'bread', 'cake'] : /cheese/.test(n) ? ['cheese', 'jars', 'cheese'] : /spice|sweet|lemonade/.test(n) ? ['jars', 'bowls', 'bottles'] : ['crates', 'fruit', 'baskets', 'scales'] })],
  ['display case', /\b(display|glass|museum|show|exhibit\w*|specimen|jewel\w*|viewing) ?(case|counter|table|box)s?\b|\b(vitrine|show ?case)s?\b/, { vitrine: true }],
  ['picnic table', /\bpicnic\b/, { legs: 'picnic', made: 'planks', width: 1.8, depth: 0.76, height: 0.74, color: '#a9825a' }],
  ['kitchen island', /\b(kitchen )?island\b/, { width: 1.9, depth: 0.95, height: 0.92, made: 'marble', front: true }],
  ['high table', /\b(bar|high|poseur|standing) ?table\b/, { shape: 'round', width: 0.62, height: 1.08, legs: 'pedestal' }],
  ['bar', /\b(bar|cocktail ?bar|bar ?counter|saloon ?bar|pub ?counter)\b(?! ?(stool|table))/, { width: 2.8, depth: 0.6, height: 1.08, front: true }],
  ['reception desk', /\b(reception|front|concierge|check ?in|information|help|ticket) ?(desk|counter)\b|\breception\b/, { width: 2.2, depth: 0.7, height: 1.08, front: true }],
  ['counter', /\b(shop|sales|till|checkout|serving|service|cash)? ?counter\b|\btill\b/, { width: 2.4, depth: 0.62, height: 0.95, front: true }],
  ['butcher block', /\bbutcher'?s? ?(block|table)\b|\bchopping ?block\b/, { width: 0.8, depth: 0.62, height: 0.88, thick: 0.2, made: 'planks', legs: 'square' }],
  ['workbench', /\b(work|carpenter'?s?|joiner'?s?|tool) ?bench\b/, { made: 'planks', thick: 0.085, height: 0.88, width: 1.9, depth: 0.7, legs: 'square', shelf: { holds: ['boxes', 'tins', 'baskets'] } }],
  ['potting bench', /\b(potting|garden|greenhouse) ?(bench|table)\b/, (_n, w) => ({ made: 'planks', width: 1.4, depth: 0.6, height: w.outdoors ? 0.75 : 0.85, legs: 'square', shelf: { holds: ['baskets', 'tins', 'boxes'] }, color: '#9a8466' })],
  ['lab bench', /\b(lab|laboratory|science|chemistry) ?(bench|table|counter)\b/, { made: 'stone', color: '#3b4145', width: 2.6, depth: 0.8, height: 0.9, front: '#e4e8e6' }],
  ['steel table', /\b(prep|preparation|steel|stainless|instruments?) ?(table|bench)\b/, { made: 'metal', width: 1.8, depth: 0.7, height: 0.9, legs: 'metal', shelf: true, color: '#b9bec1' }],
  ['coffee table', /\b(coffee|low|tea|cocktail|lounge) ?table\b/, { height: 0.42, width: 1.1, depth: 0.6 }],
  ['bedside table', /\b(bed ?side|night)( ?(table|stand|cabinet))?\b/, { width: 0.45, depth: 0.38, height: 0.58, drawers: 1 }],
  ['side table', /\b(side|lamp|end|occasional|telephone|plant) ?table\b/, { width: 0.48, depth: 0.42, height: 0.56 }],
  ['console table', /\b(console|hall ?table|entry ?table|sofa ?table|pier ?table)\b/, { width: 1.1, depth: 0.34, height: 0.8, drawers: 2 }],
  ['dressing table', /\b(dressing ?table|vanity|make ?up ?table)\b/, { width: 1.1, depth: 0.45, height: 0.76, drawers: 2, legs: 'turned' }],
  ['school desk', /\b(school|pupil'?s?|student'?s?|class ?room|exam) ?(desk|table)s?\b/, { width: 0.7, depth: 0.5, height: 0.72, legs: 'metal' }],
  ['writing desk', /\b(writing ?(desk|table)|bureau|secretaire|escritoire)\b/, { width: 1.25, depth: 0.62, height: 0.76, drawers: 3, made: 'polished' }],
  ['desk', /\bdesk\b/, n => ({ width: 1.45, depth: 0.7, height: 0.74, drawers: 2, ...(/office|computer|standing/.test(n) ? { legs: 'metal' } : {}) })],
  ['conference table', /\b(conference|board ?room|meeting)\b/, { width: 3.4, depth: 1.15, height: 0.74, made: 'polished' }],
  ['altar', /\b(altar|communion ?table)\b/, { width: 1.8, depth: 0.75, height: 0.98, cloth: { color: '#f4f1e8', hang: 0.6 } }],
  ['trestle table', /\btrestle\b/, { width: 2, depth: 0.75, height: 0.75, made: 'planks', legs: 'trestle' }],
  ['bistro table', /\b(bistro|caf[eé]|pub|tavern|restaurant) ?table\b/, (_n, w) => ({ shape: 'round', width: 0.7, height: 0.74, legs: 'pedestal', ...(w.outdoors ? { made: 'metal', color: '#2f4a3f' } : {}) })],
  ['garden table', /\b(garden|patio|terrace|balcony|outdoor) ?table\b/, { shape: 'round', width: 1, height: 0.73, legs: 'metal', made: 'wood' }],
  ['card table', /\b(card|games?|poker|chess) ?table\b/, { width: 0.86, depth: 0.86, height: 0.73 }],
  ['kitchen table', /\b(kitchen|farm ?house|farm) ?table\b/, { width: 1.6, depth: 0.82, height: 0.75, made: 'planks', legs: 'square' }],
  ['round table', /\bround ?table\b/, { shape: 'round', width: 1.2, height: 0.75 }],
  ['dining table', /\b(dining|dinner|banquet|refectory) ?(room )?table\b/, n => ({ width: /banquet|refectory/.test(n) ? 3 : 1.8, depth: 0.92, height: 0.75 })],
];

// ---------- cupboards, shelves and what stands along a wall ----------
const SHELVES: Form[] = [
  ['range', /\b(range|stove|cooker|aga)\b(?! ?(top|pipe|hood))/, { oven: true, made: 'iron', width: 1.2 }],
  ['fridge', /\b(fridge|refrigerator|freezer|ice ?box|fridge ?freezer)\b/, n => ({ cold: true, width: /double|american|large|side by side/.test(n) ? 0.92 : 0.66, depth: 0.66, height: /mini|small|under/.test(n) ? 0.86 : 1.8 })],
  ['washing machine', /\b(washing ?machines?|washers?|tumble ?dryers?|dryers?)\b/, { drum: true, depth: 0.6 }],
  ['wall cupboard', /\b(wall|over ?head|upper|hanging|medicine) ?(cupboard|cabinet|unit|shelf|shelves)s?\b/, n => (/shel/.test(n) ? { y: 1.5, width: 1, depth: 0.24, height: 0.3, made: 'planks' } : { y: 1.75, width: /medicine/.test(n) ? 0.5 : 1.2, depth: /medicine/.test(n) ? 0.16 : 0.34, height: /medicine/.test(n) ? 0.6 : 0.7, doors: true, cornice: false })],
  ['wardrobe', /\b(wardrobe|armoire|closet)\b/, { width: 1.2, depth: 0.58, height: 2.05, doors: true, cornice: true }],
  ['chest of drawers', /\b(chest ?of ?drawers|drawers|tall ?boy|high ?boy|low ?boy|changing ?table)\b/, n => ({ width: 0.92, depth: 0.46, height: /tall|high/.test(n) ? 1.35 : 0.95, drawers: /tall|high/.test(n) ? 6 : 4 })],
  // In a kitchen a dresser holds the plates, in a bedroom the linen.
  ['dresser', /\b(welsh ?dresser|hutch|dresser)\b/, (n, w) => (/welsh|hutch|kitchen|plate/.test(n) || /kitchen|dining|scullery|cottage/.test(w.room) ? { width: 1.3, depth: 0.44, height: 2, doors: 0.42, drawers: 2, cornice: true, holds: ['plates', 'cups', 'jugs', 'bowls'] } : { width: 1.1, depth: 0.48, height: 0.88, drawers: 4 })],
  ['sideboard', /\b(side ?board|credenza|buffet|media ?(unit|console)|tv ?(unit|stand|cabinet)|record ?cabinet)\b/, n => (/media|tv|record/.test(n) ? { width: 1.6, depth: 0.42, height: 0.52, doors: true, legs: 'tapered', cornice: false } : { width: 1.6, depth: 0.46, height: 0.84, doors: true, drawers: 3, cornice: false })],
  ['display cabinet', /\b(display|china|glass|trophy|curio) ?(cabinet|case|cupboard)\b|\bvitrine\b/, { width: 0.98, depth: 0.38, height: 1.9, doors: 'glass', cornice: true }],
  ['filing cabinet', /\bfiling ?cabinets?\b/, { width: 0.47, depth: 0.62, height: 1.32, drawers: 4, made: 'painted', color: '#8d959a', cornice: false }],
  ['lockers', /\blockers?\b/, n => ({ width: /lockers/.test(n) ? 1.8 : 0.38, depth: 0.45, height: 1.8, bays: /lockers/.test(n) ? 5 : 1, doors: true, made: 'painted', color: '#5f7f92', cornice: false, holds: [] })],
  ['tool chest', /\btool ?(chest|cabinet|trolley|box)\b/, { width: 0.7, depth: 0.46, height: 0.95, drawers: 6, made: 'painted', color: '#a8262a', cornice: false }],
  ['shoe rack', /\bshoe ?(rack|shelf|shelves)\b/, { width: 0.9, depth: 0.32, height: 0.5, shelves: 2, made: 'planks', holds: ['boxes', 'baskets'] }],
  ['wine rack', /\b(wine|bottle) ?(rack|shelf|shelves|wall)\b/, { width: 1.2, depth: 0.32, height: 2, shelves: 6, holds: ['bottles'], full: 1 }],
  ['pantry', /\b(pantry|larder|preserve|spice) ?(shelf|shelves|rack|cupboard)?\b/, { width: 1.2, depth: 0.34, height: 2, holds: ['jars', 'tins', 'baskets', 'bottles', 'boxes'] }],
  ['counter', /\b(kitchen )?(counter|units?|base ?cabinets?|worktop|work ?surface)\b/, { counter: 'wood', height: 0.9, depth: 0.6 }],
  ['metal rack', /\b((metal|steel|industrial|storage|warehouse|stock) ?(rack|racks|racking|shelving|shelves|shelf)|racking|shelving)\b/, { made: 'metal', width: 1.4, depth: 0.45, height: 2, holds: ['boxes', 'tins', 'tools'] }],
  ['low bookcase', /\blow ?(book ?(case|shelf|shelves)|shelf|shelves)\b/, { width: 1.2, depth: 0.3, height: 0.9, holds: ['books', 'plants', 'vases'] }],
  ['bookcase', /\bbook ?(case|shelf|shelves|stack)s?\b/, { width: 1, depth: 0.3, height: 2.05, holds: ['books'] }],
  ['cupboard', /\b(cupboard|cabinet)s?\b/, { width: 0.95, depth: 0.44, height: 1.8, doors: true }],
];

// ---------- beds ----------
const BEDS: Form[] = [
  ['bunk bed', /\bbunks?( ?beds?)?\b/, { bunk: true, width: 0.94, length: 1.98 }],
  ['cot', /\b(cots?|cribs?|baby'?s? ?bed|toddler ?bed)\b/, { width: 0.68, length: 1.28, height: 0.5, rails: true, head: { made: 'slats', height: 0.96 }, foot: { height: 0.96 }, made: 'painted', color: '#ece7dc', cover: '#cfdcdf', pattern: 'stars' }],
  ['camp bed', /\b(camp|army|field|folding) ?(bed|cot)\b/, { width: 0.72, length: 1.9, height: 0.42, head: false, foot: false, made: 'wood', cover: '#6d7050', pattern: 'plain', pillows: 1 }],
  ['four-poster bed', /\b(four ?post(er)?|canopy)\b/, { width: 1.6, length: 2.05, canopy: true, made: 'polished' }],
  ['hospital bed', /\b(hospital|patient'?s?|sick|ward|clinic|medical) ?bed\b/, { width: 0.92, length: 2.02, height: 0.64, rails: 'half', made: 'metal', color: '#c9cfd1', head: { made: 'plain', height: 1.04 }, foot: { height: 0.88 }, cover: '#cddde3', pattern: 'plain', pillows: 1 }],
  ['mattress', /\b(mattress|futon)\b/, { width: 1.4, length: 1.95, height: 0.22, head: false, foot: false, pattern: 'plain' }],
  ['day bed', /\bday ?bed\b/, { width: 0.92, length: 2, height: 0.46, head: { height: 0.8 }, foot: { height: 0.8 } }],
  ['king bed', /\b(king|queen)( ?size)?\b/, { width: 1.8, length: 2.05 }],
  ['double bed', /\bdouble\b/, { width: 1.42, length: 2 }],
  ['single bed', /\b(single|twin|child'?s?|kid'?s?|narrow|guest|servant'?s?|dormitory|dorm|prison|cell) ?(bed)?\b/, { width: 0.94, length: 1.98 }],
];

// ---------- lamps: the word is one the lamp knows ----------
const LAMPS: Form[] = [
  ['street', /\b(street|park|road|promenade|platform) ?(lamps?|lights?|lanterns?)\b|\blamp ?(posts?|standards?)\b/, { kind: 'street' }], ['string', /\b(string|fairy|festoon|party|christmas|patio) ?(lights?|bulbs?|lamps?)\b|\bbulbs\b/, { kind: 'string' }], ['chandelier', /\bchandelier\b/, { kind: 'chandelier' }], ['candles', /\b(candles?|candelabr\w+|candle ?sticks?|taper)\b/, { kind: 'candles' }], ['lantern', /\blanterns?\b/, { kind: 'lantern' }],
  ['operating', /\b(operating|surgical|surgery|surgeon'?s?|theatre|dental|dentist'?s?|examination|medical) ?(theatre |room )?(lamps?|lights?)\b/, { kind: 'operating' }], ['tube', /\b(fluorescent|strip|tube|neon|led|panel) ?(lights?|lamps?|tubes?)\b/, { kind: 'tube' }], ['spot', /\b(spot|stage|flood|track|theat(re|er)) ?(lights?|lamps?)\b|\bspots?\b/, { kind: 'spot' }], ['wall', /\b(wall ?(lights?|lamps?)|sconces?|picture ?lights?|torch)\b/, { kind: 'wall' }],
  ['desk', /\b(desk|angle ?poise|task|work|banker'?s?|reading|study|architect'?s?) ?(lamps?|lights?)\b/, { kind: 'desk' }], ['floor', /\b(floor|standing|standard|arc|corner) ?(lamps?|lights?)\b/, { kind: 'floor' }], ['hanging', /\b(hanging|pendant|ceiling|overhead|kitchen|industrial|billiard) ?(lamps?|lights?)?\b/, { kind: 'hanging' }], ['table', /\b(table|bed ?side|night|sideboard) ?(lamps?|lights?)\b/, { kind: 'table' }],
];

// ---------- rugs ----------
const RUGS: Form[] = [
  ['runner', /\b(runner|hall ?(rug|carpet))\b/, { width: 0.76, depth: 2.6, pattern: 'stripes' }], ['bath mat', /\b(bath|shower) ?(mat|rug)\b/, { width: 0.82, depth: 0.52, pattern: 'plain', color: '#e9e5da', border: false, fringe: false }], ['door mat', /\b(door|welcome|entrance) ?mat\b/, { width: 0.75, depth: 0.45, pattern: 'plain', color: '#8a6a42', border: false, fringe: false }], ['yoga mat', /\b(yoga|exercise|gym) ?mat\b/, { width: 0.61, depth: 1.75, pattern: 'plain', color: '#5f7f7a', border: false, fringe: false }],
  ['sheepskin', /\b(sheep ?skin|fur|fleece|lamb ?skin)\b/, { shape: 'hide', width: 0.7, depth: 1.05, color: '#ece5d6' }], ['cowhide', /\b(cow ?hide|cow ?skin|hide|bear ?skin|deer ?skin)\b/, { shape: 'hide', width: 1.7, depth: 2.1, color: '#6b4a32', colors: ['#6b4a32', '#efe8da'] }],
  ['persian rug', /\b(persian|oriental|turkish|antique)\b/, { pattern: 'medallion' }], ['kilim', /\b(kilim|moroccan|berber|navajo|aztec|tribal|boho)\b/, { pattern: 'diamonds' }], ['rag rug', /\b(rag|striped|stripy|cottage)\b/, { pattern: 'stripes' }], ['braided rug', /\bbraided\b/, { shape: 'oval', pattern: 'rings' }], ['round rug', /\bround\b/, { shape: 'round' }], ['play mat', /\b(play ?mat|play ?rug|children'?s? rug)\b/, { shape: 'round', width: 1.6, pattern: 'rings', colors: ['#d9775a', '#f0d9a0', '#5f8f8a', '#8fb0c4'] }], ['carpet', /\bcarpet\b/, { width: 3, depth: 2.2 }],
];

const ALL: Record<string, Form[]> = { seat: SEATS, table: TABLES, shelf: SHELVES, bed: BEDS, lamp: LAMPS, rug: RUGS };
/** The calls that take a word for what is meant. */
export const FORMED: ReadonlySet<string> = new Set(Object.keys(ALL));
const heardIn = (x: unknown): string => String(x ?? '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[-_\d]+/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
/** What a word lays down, with what was said laid over it. A number for a back is its height; a back that was said to be none stays none. */
function under(d: Say, s: Say, like: Record<string, string>): Say {
  const own = new Set(Object.keys(s).filter(k => s[k] !== undefined).map(k => like[k] ?? (k === 'colour' ? 'color' : k))), out: Say = {}; for (const [k, v] of Object.entries(d)) if (!own.has(k)) out[k] = v;
  for (const [k, v] of Object.entries(s)) { if (v === undefined) continue; const q = d[k]; out[k] = q && typeof q === 'object' && !Array.isArray(q) ? (v === true ? q : typeof v === 'number' && v > 0.12 ? { ...q, ...(v > 3 ? { down: v } : { height: v }) } : v && typeof v === 'object' && !Array.isArray(v) ? { ...q, ...v } : v) : v; } return out;
}
/** Who has nothing said of the chairs at a table gets those that stand at such a one. */
const SITS: Record<string, string> = { 'dining table': 'dining chair', 'round table': 'dining chair', 'kitchen table': 'kitchen chair', 'bistro table': 'bistro chair', 'garden table': 'bistro chair', 'conference table': 'office chair', 'kitchen island': 'kitchen stool', bar: 'bar stool', 'high table': 'bar stool', 'school desk': 'school chair', desk: 'desk chair', 'writing desk': 'desk chair', 'lab bench': 'bar stool' };
export const sitsAt = (name: string, kind: unknown): string | null => { const k = heardIn(kind), n = heardIn(name), f = (k && TABLES.find(q => q[1].test(k) || q[0] === k || q[0] === `${k} table`)) || TABLES.find(q => q[1].test(n)); return f ? SITS[f[0]] ?? null : null; };
/** The words that a piece's kind, or else its name, brings with it. `like`: other words for what can be said of it. */
/** What bottles, jars and baskets are where nobody cooks: in a laboratory or at a chemist's they are reagents and boxes, in a workshop boxes and tins. */
const LABS = /\b(labs?|laborator\w*|science|chemistry|physics|biology|research|clinic|hospital|infirmary|surgery|dentist\w*|dental|vet|vets|veterinary|pharmac\w*|dispensary|morgue)\b/, SHOPS = /\b(work ?shops?|garages?|factory|foundry|joiner\w*|carpent\w*|engine|boiler|tool ?(?:shed|room))\b/, IN_LABS: Record<string, string> = { bottles: 'reagents', bottle: 'reagents', jars: 'reagents', jar: 'reagents', wine: 'reagents', baskets: 'boxes', basket: 'boxes', tins: 'boxes' };
function keptHere(room: string, s: Say): Say {
  const r = room.toLowerCase().replace(/[-_]/g, ' '), lab = LABS.test(r), work = !lab && SHOPS.test(r); if (!lab && !work) return s; const swap: Record<string, string> = lab ? IN_LABS : { baskets: 'boxes' }, go = (x: unknown): unknown => (Array.isArray(x) ? [...new Set(x.map(q => (typeof q === 'string' ? swap[q.toLowerCase()] ?? q : q)))] : typeof x === 'string' ? swap[x.toLowerCase()] ?? x : x), out: Say = { ...s }; for (const k of ['holds', 'top']) if (s[k] !== undefined) out[k] = go(s[k]);
  if (s.shelf === true) out.shelf = { holds: lab ? ['boxes', 'reagents', 'files'] : ['boxes', 'tins', 'tools'] }; else if (s.shelf && typeof s.shelf === 'object' && !Array.isArray(s.shelf)) out.shelf = { ...(s.shelf as Say), holds: go((s.shelf as Say).holds) }; return out;
}
export function formed(call: string, name: string, s: Say, w: Where, like: Record<string, string> = {}): Say {
  const own = ALL[call]; if (!own) return s; const all = /^(seat|table|bed)$/.test(call) ? [...TRADES, ...own] : own; const kind = heardIn(s.kind ?? s.type), style = heardIn(s.style), n = heardIn(name), soft = SOFT.test(String(s.made ?? s.material ?? s.fabric ?? s.upholstery ?? '').toLowerCase());
  // A kind is the bare word ("bar" for a stool); a name is taken whole.
  const find = (t: string, whole: boolean): Form | undefined => (t ? all.find(f => f[1].test(t) || (whole && f[0] === t)) ?? (whole && !PLAIN.test(t) ? NOUNS[call].map(q => all.find(f => f[1].test(`${t} ${q}`) && !f[1].test(q))).find(Boolean) : undefined) : undefined); let f = find(kind, true) ?? find(style, true) ?? find(n, false); if (call === 'bed' && !f && !kind && /\b(ward|hospital|infirmary|clinic|recovery|sick ?bay|sanatorium)\b/.test(w.room.toLowerCase())) f = ALL.bed.find(q => q[0] === 'hospital bed');
  if (kind && !f && call !== 'lamp' && !PLAIN.test(kind)) mended(`${call} "${name}": "${kind.slice(0, 24)}" is no kind it knows, and it is made as it was said otherwise; it knows ${all.map(q => q[0]).join(', ')}`);
  // A dentist's chair told as a deck chair is a dentist's: what it is called says more than the nearest word that was found for its kind.
  if (call !== 'lamp' && f && !TRADES.includes(f) && kind) { const t = TRADES.find(q => q[1].test(n)) ?? (call === 'seat' && /\b(dentist|dental)/.test(w.room) && /\b(patient|reclin\w*|deck|loung\w*|treatment|sun)\b/.test(`${n} ${kind}`) ? TRADES[0] : undefined); if (t) { mended(`${call} "${name}": a ${t[0]} is a kind of its own (kind: '${t[0]}'), and it is made as that and not as a ${f[0]}`); f = t; } }
  if (call === 'shelf' && f?.[0] === 'filing cabinet' && s.holds !== undefined) { /* What it holds is in its drawers, and not to be seen; papers lie on it. */ const { holds: _h, ...rest } = s; void _h; s = { ...rest, top: rest.top ?? ['papers', 'boxes'] }; }
  let d: Say = f ? (typeof f[2] === 'function' ? f[2](`${n} ${kind}`, w, soft) : f[2]) : {}; if (call === 'lamp') return f && s.kind === undefined ? { ...s, kind: d.kind } : s;
  if (call === 'seat') {
    // Nothing soft stands out in the rain, unless it was asked for by its word or by its stuff; and a chair of which nothing is said is one to sit at a table on.
    const loose = s.tufted !== undefined || s.cushions !== undefined || s.arms !== undefined || s.studs !== undefined || soft, chair = !f && /\bchairs?\b/.test(`${n} ${kind}`), wide = typeof s.width === 'number' && s.width > 1.05; if (!f && s.made === undefined && s.material === undefined && (w.outdoors || (chair && !loose && !(Number(s.width) > 0.6)))) d = wide ? { made: 'wood', legs: 'iron', back: { shape: 'slats', height: 0.42 }, arms: true } : { made: 'wood', width: 0.46, depth: 0.44, back: { shape: 'spindles', height: 0.46 } };
    else if (f && w.outdoors && !STUFFED.test(f[0]) && d.made === undefined && !soft && s.made === undefined && d.sling === undefined) d = { ...d, made: 'wood' };
  }
  return keptHere(w.room, under(d, s, like));
}
/** What a bare word is a kind of: "bar" of a stool, "park" of a bench. */
const NOUNS: Record<string, string[]> = { seat: ['chair', 'stool', 'bench', 'seat'], table: ['table', 'desk', 'bench', 'counter'], shelf: ['cabinet', 'shelf', 'rack', 'machine'], bed: ['bed'], lamp: ['lamp', 'light'], rug: ['rug', 'mat'] }, PLAIN = /^(chairs?|seats?|tables?|shelf|shelves|beds?|rugs?|mats?|furniture|wood(en)?|modern|old|antique|simple|plain)$/;
