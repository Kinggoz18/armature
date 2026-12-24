// What goes with a deed, or with the name of who does it: whoever skis has skis on the boots, poles in the hands and a ski suit on, a violinist has a violin and
// plays it. A program often says the one word and leaves the rest out. What it made and what it said comes before anything here; what is missing is made plain.

type Spec = Record<string, unknown>;
/** Something that is needed for it: how a thing of that kind is called when the program made one, and the word a plain one is made by. */
export interface Need { is: RegExp; make: string; /** How it is had, beside the hand it is in: where it points as they face (aside, up, ahead), what it is held to. */ points?: [number, number, number]; to?: string; across?: string }
export interface Role {
  /** What they do and how they stand, for who is only called so. */ doing?: string; with?: 'right' | 'left' | 'both'; pose?: string; expression?: string;
  /** What is in the hands. */ right?: Need; left?: Need; both?: Need;
  /** What is on the boots. */ feet?: 'skis' | 'skates' | 'rollers';
  /** What they stand or ride on. */ under?: Need & { vehicle?: string };
  /** What lies or flies before them: a ball at the foot, balls in the air. */ at?: Need;
  /** What they wear: a list for everybody, or by whether it is a woman and a child. Strict: a shirt and a tie have no place in it. */ wear?: (woman: boolean, child: boolean) => (string | Spec)[]; strict?: boolean; /** What a word for a garment means on them: a graduate's gown is a robe. */ as?: Record<string, string>; /** What is on their skin from it. */ smudge?: string;
}
const n = (is: RegExp, make: string, more: Omit<Need, 'is' | 'make'> = {}): Need => ({ is, make, ...more }), w = (kind: string, color?: string, more: Spec = {}): Spec => ({ kind, ...(color ? { color } : {}), ...more });
const snow = (a: string, b: string) => (): (string | Spec)[] => [w('jacket', a, { material: 'nylon', padded: true, collar: 'stand', zip: true }), w('trousers', b, { material: 'nylon', padded: true, fit: 'loose' }), w('boots', '#2b2d33', { height: 0.27, laces: false, bulk: 1.5, material: 'rubber' }), w('gloves', '#22242a'), w('helmet', '#e9e9e4'), 'goggles'];
const team = (a: string, b: string, more: (string | Spec)[] = []) => (): (string | Spec)[] => [w('t-shirt', a, { material: 'nylon' }), w('shorts', b, { material: 'nylon' }), w('socks', a, { length: 'knee' }), w('trainers', '#1f2126'), ...more];

const ROLES: [RegExp, Role][] = [
  // ----- on snow, on ice, on water and on wheels
  [/\bcross.?country\b.*\bski|\bski(s|er|ers|ing)?\b(?!.*\bwater)/, { pose: 'skiing', feet: 'skis', right: n(/\bpoles?\b|\bsticks?\b/, 'ski-pole', { points: [-0.2, -0.62, -0.8] }), left: n(/\bpoles?\b|\bsticks?\b/, 'ski-pole', { points: [0.2, -0.62, -0.8] }), wear: snow('#c8322f', '#23262e') }],
  [/\bsnow.?board/, { pose: 'snowboarding', under: n(/board/, 'snowboard'), wear: snow('#2f7fa8', '#3a3f34') }],
  [/\bpaddle.?board/, { pose: 'stand', under: n(/board/, 'surfboard'), both: n(/paddle|oar/, 'paddle'), wear: () => [w('shorts', '#2f6fb0', { length: 'knee' }), w('vest', '#e8e6df'), 'barefoot'] }],
  [/\bsurf(s|er|ers|ing)?\b/, { pose: 'surfing', under: n(/board/, 'surfboard'), wear: () => [w('wetsuit', '#1d2127'), 'barefoot'], strict: true }],
  [/\bskate.?board/, { pose: 'skateboarding', under: n(/board/, 'skateboard'), wear: () => [w('t-shirt', '#d9a441'), w('jeans', '#3a4658'), w('trainers', '#e9e7e0'), w('cap', '#b3262b')] }],
  [/\broller.?(skat|blad)|\bin.?line.?skat/, { pose: 'skating', feet: 'rollers', wear: () => [w('t-shirt', '#4f9a94'), w('leggings', '#23262e'), w('boots', '#e9e7e0', { height: 0.2 }), w('helmet', '#d8574c')] }],
  [/\bice.?hockey/, { pose: 'skating', feet: 'skates', both: n(/stick/, 'hockey-stick'), wear: () => [w('jumper', '#b3262b', { pattern: { kind: 'stripes', color: '#f0efe9' } }), w('trousers', '#1f2430'), w('boots', '#1f2126', { height: 0.22 }), w('gloves', '#1f2126', { material: 'leather' }), w('helmet', '#e9e7e0')] }],
  [/\bfigure.?skat|\bice.?danc/, { pose: 'arabesque', feet: 'skates', wear: woman => (woman ? [w('dress', '#3f6fb0', { length: 'thigh', sleeves: 'long', material: 'silk' }), w('tights', '#e8cdb8'), w('boots', '#f2f0ea', { height: 0.2 })] : [w('shirt', '#22252d', { material: 'silk' }), w('trousers', '#17181d'), w('boots', '#17181d', { height: 0.2 })]) }],
  [/\b(ice.?)?skat(e|es|er|ers|ing)\b/, { pose: 'skating', feet: 'skates', wear: woman => [w('jumper', '#c8453a'), w(woman ? 'leggings' : 'trousers', '#23262e'), w('boots', woman ? '#f2f0ea' : '#1f2126', { height: 0.2 }), w('scarf', '#e8dcc0'), w('gloves', '#e8dcc0', { material: 'knit' }), w('beanie', '#e8dcc0')] }],
  [/\bmotor.?(cycl|bik)|\bbiker\b/, { doing: 'rides the motorcycle', under: { ...n(/motor.?(cycle|bike)|\bbike\b/, 'motorcycle'), vehicle: 'motorcycle' }, wear: () => [w('leather-jacket', '#1d1c1e'), w('jeans', '#2b3340'), w('boots', '#1d1c1e', { height: 0.24 }), w('gloves', '#1d1c1e', { material: 'leather' }), w('helmet', '#1d1c1e')] }],
  [/\bcycl(ist|ists|ing|es)\b|\bbik(er|ing)\b|\brid(es|ing|e)\b.*\b(bicycle|bike)\b/, { doing: 'rides the bicycle', under: { ...n(/\b(bi|tri)cycle\b|\bbike\b/, 'bicycle'), vehicle: 'bicycle' }, wear: () => [w('t-shirt', '#d8a21f', { material: 'nylon', fit: 'tight', zip: true }), w('leggings', '#1d2026', { length: 'knee' }), w('trainers', '#e9e7e0'), w('helmet', '#e9e7e0')] }],
  // ----- with a ball, a racket, a club
  [/\b(table.?tennis|ping.?pong)/, { pose: 'forehand', right: n(/bat|racket|paddle/, 'table-tennis-bat'), at: n(/ball/, 'small-ball'), wear: team('#b3262b', '#1f2430') }],
  [/\btennis|\bbadminton|\bsquash (player|match|court)|\bracquet|\bforehand|\bbackhand/, { pose: 'forehand', right: n(/rac(k|qu)et/, 'racket'), at: n(/ball/, 'tennis-ball'), wear: woman => [w('polo', '#f2f1ec'), w(woman ? 'skirt' : 'shorts', '#f2f1ec', { length: 'thigh' }), w('trainers', '#f2f1ec'), w('cap', '#f2f1ec')] }],
  [/\bgoal.?keeper|\bgoalie/, { pose: 'goalkeeper', wear: team('#d8c21f', '#1f2126', [w('gloves', '#e9e7e0', { material: 'rubber' })]) }],
  [/\b(foot|soccer.?)ball(er|ers)?\b|\bsoccer\b|\bfootballer/, { pose: 'kick', at: n(/ball/, 'football'), wear: team('#b3262b', '#f0efe9') }],
  [/\bbasket.?ball/, { pose: 'throws a basketball', both: n(/ball/, 'basketball'), wear: () => [w('vest', '#d86a1f'), w('shorts', '#d86a1f', { length: 'knee', fit: 'baggy' }), w('trainers', '#f0efe9')] }],
  [/\bbase.?ball|\bbatter\b|\bsoft.?ball/, { pose: 'bats', both: n(/bat/, 'bat'), wear: () => [w('t-shirt', '#f0efe9', { buttons: 5 }), w('trousers', '#f0efe9'), w('trainers', '#1f2126'), w('cap', '#27416e'), w('belt', '#1f2126')] }],
  [/\bcricket|\bbatsman/, { pose: 'bats', both: n(/bat/, 'cricket-bat'), wear: () => [w('shirt', '#f3f1e8'), w('trousers', '#f3f1e8'), w('trainers', '#f3f1e8'), w('cap', '#24324f')] }],
  [/\bgolf/, { pose: 'golf', both: n(/club|iron|driver|putter/, 'golf-club'), at: n(/ball/, 'small-ball'), wear: () => [w('polo', '#4f8f6a'), w('chinos', '#d9cba8'), w('shoes', '#f0efe9'), w('cap', '#f0efe9')] }],
  [/\bfenc(er|ers|es|ing)\b/, { pose: 'fencing', right: n(/foil|sword|epee|sabre|rapier/, 'foil', { points: [0, 0.04, 1] }), wear: () => [w('jacket', '#f1f0ea', { collar: 'stand', zip: true, fit: 'close', material: 'canvas' }), w('breeches', '#f1f0ea'), w('socks', '#f1f0ea', { length: 'knee' }), w('trainers', '#f1f0ea'), w('gloves', '#f1f0ea')] }],
  [/\barch(er|ers|ery)\b|\b(draw|shoot)\w*\b.*\bbow\b|\bbow and arrows?\b/, { pose: 'draws a bow', left: n(/\bbow\b/, 'drawn-bow'), wear: () => [w('tunic', '#4d5f3a'), w('trousers', '#5a4a36'), w('boots', '#4a3526', { height: 0.25 }), 'belt'] }],
  [/\bbox(er|ers|ing)\b|\bspar(s|ring)\b/, { doing: 'boxing', expression: 'stern', wear: () => [w('vest', '#e8e6df'), w('shorts', '#b3262b', { material: 'silk' }), w('boxing-gloves', '#b3262b'), w('boots', '#e8e6df', { height: 0.2 })] }],
  [/\bweight.?lift|\bbar.?bell|\bpower.?lift/, { pose: 'lifts a barbell', both: n(/bar.?bell|weights?/, 'barbell'), expression: 'effort', wear: () => [w('vest', '#b3262b', { fit: 'tight' }), w('shorts', '#1f2126'), w('boots', '#1f2126', { height: 0.12 }), w('belt', '#6b4426', { width: 0.09 })] }],
  [/\bdumb.?bells?\b/, { right: n(/dumb.?bell|weight/, 'dumbbell'), left: n(/dumb.?bell|weight/, 'dumbbell'), wear: () => [w('vest', '#4f8f97'), w('shorts', '#1f2126'), w('trainers', '#e9e7e0')] }],
  [/\b(fl(y|ies|ying)|rid(e|es|ing)|soar\w*|astride)\b.*\bbroom|\bbroom(stick)?\b.*\b(fl(y|ies|ying)|rid(e|es|ing)|soar|astride)/, { pose: 'flies on a broom', both: n(/broom|besom/, 'broom') }],
  [/\bhos(e|es|ing)\b|\bnozzle\b/, { pose: 'aims the hose', both: n(/hose|nozzle/, 'hose') }],
  // ----- against another
  [/\bsumo/, { pose: 'sumo', expression: 'stern', strict: true, wear: () => ['mawashi', 'barefoot'] }],
  [/\bhurdl(er|ers|es|ing)\b/, { pose: 'hurdling', wear: woman => [w('vest', '#e2574c'), w('shorts', '#23262e', woman ? { fit: 'close' } : {}), w('trainers', '#f2f2ee')] }],
  [/\b(tight.?rope|high.?wire|funambul)/, { pose: 'wobbles on the rope', strict: true, wear: () => [w('leotard', '#b3262b', { sleeves: 'long' }), w('tights', '#e8e6df'), 'ballet'] }],
  // ----- with nothing but the body
  [/\bswim(s|mer|mers|ming)?\b|\bfront crawl|\bbreast.?stroke|\bback.?stroke/, { pose: 'swimming', strict: true, wear: woman => [woman ? w('swimsuit', '#24498a') : w('shorts', '#24498a', { length: 'thigh', fit: 'close', material: 'nylon' }), ...(woman ? [] : [w('vest', '#24498a', { fit: 'tight', material: 'nylon' })]), 'barefoot'] }],
  [/\bballerina|\bballet/, { pose: 'arabesque', strict: true, wear: woman => (woman ? [w('leotard', '#f1d9d6', { sleeves: 'none' }), w('tutu', '#f6e8e6'), 'tights', 'ballet'] : [w('leotard', '#3a4a6a', { sleeves: 'long' }), w('tights', '#d9d6cf'), 'ballet']) }],
  [/\bgymnast/, { pose: 'arabesque', strict: true, wear: () => [w('leotard', '#2b56a0', { sleeves: 'long' }), 'barefoot'] }],
  [/\b(jogger|sprinter|marathon|runner|athlete|racer)s?\b/, { pose: 'run', wear: woman => [w('vest', '#e2574c'), w(woman ? 'leggings' : 'shorts', '#23262e', woman ? { length: 'knee' } : {}), w('trainers', '#f2f2ee')] }],
  [/\bacrobat|\btrapeze/, { strict: true, wear: () => [w('leotard', '#b3262b', { sleeves: 'long' }), w('tights', '#e8e6df'), 'ballet'] }],
  [/\b(yoga|yogis?|yogini|pilates)\b/, { wear: () => [w('vest', '#5f8f86'), w('leggings', '#2a3438'), 'barefoot'] }],
  [/\b(rock.?|mountain.?)?(climber|climbing)\b|\bboulderer|\bmountaineer/, { wear: () => [w('t-shirt', '#e2893c'), w('trousers', '#4a4f45'), w('trainers', '#2b2d33'), w('belt', '#b3262b', { width: 0.05 }), w('helmet', '#e9e7e0')] }],
  // ----- who plays and who performs
  [/\bviol(in|a)(ist|ists)?\b|\bfiddl/, { doing: 'plays', left: n(/viol|fiddle/, 'violin', { to: 'chin' }), right: n(/\bbow\b/, 'violin-bow', { across: 'left' }), wear: woman => (woman ? [w('gown', '#20222a'), 'heels'] : [w('tailcoat', '#17181d'), w('shirt', '#f0f0ec'), w('trousers', '#17181d'), w('bow-tie', '#f0f0ec'), 'shoes']) }],
  [/\bguitar|\bbanjo|\bukulele|\blut(e|ist)\b/, { doing: 'plays', with: 'both', both: n(/guitar|banjo|ukulele|lute/, 'guitar'), wear: () => [w('shirt', '#7b8fa3', { sleeves: 'rolled' }), 'jeans', 'boots'] }],
  [/\bflaut|\bflute|\bpiper\b|\brecorder\b/, { doing: 'plays', with: 'both', both: n(/flute|pipe|recorder|whistle/, 'flute'), wear: woman => [w(woman ? 'gown' : 'shirt', '#20222a'), ...(woman ? [] : [w('trousers', '#17181d')])] }],
  [/\btrumpet|\bbugl|\bcornet/, { doing: 'plays', with: 'both', both: n(/trumpet|bugle|cornet|horn/, 'trumpet'), wear: () => [w('suit', '#22304a'), w('shirt', '#f0f0ec'), w('tie', '#8a2a2f'), 'shoes'] }],
  [/\bjuggl/, { pose: 'juggles', at: n(/\bballs?\b|clubs?|torch/, 'juggling-balls'), expression: 'smile', wear: () => [w('shirt', '#e0a82e', { pattern: { kind: 'stripes', color: '#b3262b' } }), w('trousers', '#2f6f86'), w('waistcoat', '#b3262b'), w('shoes', '#5a2f22'), w('bowler', '#1f2126')] }],
  [/\bphotograph(er|ers)\b|\btak(es|ing)\b.*\b(photos?|pictures?|photographs?)\b|\bphotographing\b/, { pose: 'takes a photo', both: n(/camera|phone/, 'camera'), wear: () => [w('jacket', '#6d7458'), w('t-shirt', '#e4e2da'), 'jeans', 'trainers'] }],
  [/\bwait(er|ress|ers|resses)\b/, { left: n(/tray/, 'tray'), wear: woman => [w('shirt', '#f3f2ee'), w('waistcoat', '#1b1c20'), w('bow-tie', '#111111'), w(woman ? 'skirt' : 'trousers', '#1b1c20'), w('apron', '#f3f2ee', { length: 'calf', bib: false }), 'shoes'] }],
  [/(?<!\b(bus|train|tram|railway|rail|lightning) )\bconductor\b/, { pose: 'conducts', right: n(/baton/, 'baton', { points: [0.25, 0.7, 0.6] }), wear: () => [w('tailcoat', '#17181d'), w('shirt', '#f3f2ee'), w('waistcoat', '#f3f2ee'), w('bow-tie', '#f3f2ee'), w('trousers', '#17181d'), 'shoes'] }],
  [/\bsinger\b|\bvocalist/, { right: n(/micro|\bmic\b/, 'microphone'), expression: 'singing', wear: woman => (woman ? [w('gown', '#8a1f33'), 'heels'] : [w('suit', '#22252d'), w('shirt', '#f0f0ec'), 'shoes']) }],
  [/\bmagician|\bconjur|\billusionist/, { right: n(/wand/, 'wand', { points: [0.2, 0.6, 0.75] }), wear: () => [w('tailcoat', '#17181d'), w('shirt', '#f3f2ee'), w('bow-tie', '#b3262b'), w('trousers', '#17181d'), w('cloak', '#17181d', { lining: '#b3262b' }), 'top-hat', 'shoes'] }],
  [/\bclown/, { expression: 'grin', wear: () => [w('shirt', '#f0c22e', { fit: 'baggy', pattern: { kind: 'dots', color: '#c8322f' } }), w('trousers', '#2f7fa8', { fit: 'baggy' }), w('braces', '#c8322f'), w('bow-tie', '#c8322f'), w('shoes', '#c8322f', { bulk: 1.5 }), w('bowler', '#2f7f4a')] }],
  [/\bdrumm(er|ers|ing)\b|\bplay\w*\b.*\bdrums?\b/, { right: n(/stick/, 'drumstick', { points: [0.12, -0.12, 0.98] }), left: n(/stick/, 'drumstick', { points: [-0.12, -0.12, 0.98] }), wear: () => [w('t-shirt', '#23262e'), 'jeans', 'trainers'] }],
  [/\bbag.?pip|\bpiper\b/, { wear: () => ['highland-dress', w('beret', '#1f2a44'), 'shoes'] }],
  [/\bgraduat/, { as: { gown: 'robe', dress: 'robe', cap: 'mortarboard', hat: 'mortarboard' }, expression: 'laughing', wear: () => [w('robe', '#17181d', { length: 'calf', sleeves: 'wide', collar: 'v', open: 0.9 }), w('shirt', '#f3f2ee'), w('trousers', '#23262e'), w('mortarboard', '#17181d'), 'shoes'] }],
  [/\bchoir|\bchorister|\bgospel/, { expression: 'singing', wear: () => [w('robe', '#6b2f9a', { length: 'ankle', sleeves: 'wide', material: 'silk' }), w('shawl', '#e8c24a', { material: 'silk' }), 'shoes'] }],
  [/\b(judo|karate|aikido|taekwondo|martial artist)/, { wear: () => ['judo-suit'] }],
  // ----- at work: what they have on
  [/\b(coal.?)?miners?\b|\bcollier|\bpit.?(man|men|worker)\b|\bspelunk|\bcaver\b/, { smudge: 'soot', wear: () => [w('shirt', '#6b655a', { sleeves: 'rolled', pattern: { kind: 'stains' } }), w('trousers', '#3b3732', { pattern: { kind: 'stains' } }), w('braces', '#3a2a20'), w('boots', '#2b221c'), w('hard-hat', '#4a3a2c', { material: 'leather' }), 'head-lamp'] }],
  [/\bchimney.?sweep/, { smudge: 'soot', right: n(/\bbrush|broom/, 'broom'), wear: () => [w('jacket', '#23211f'), w('shirt', '#8a8478'), w('trousers', '#23211f'), w('scarf', '#7a2f2a'), 'flat-cap', w('boots', '#1b1816')] }],
  [/\bpost(man|men|woman|women|al worker|al carrier|ie)\b|\bmail.?(man|woman|carrier)\b|\bletter carrier/, { wear: woman => [w('jacket', '#27406b'), w('shirt', '#c9d6e6'), w(woman ? 'skirt' : 'trousers', '#23283a'), w('peaked-cap', '#27406b'), w('bag', '#8a5a34', { material: 'leather', size: 0.42, of: 'letters' }), 'boots'] }],
  [/\bplumber|\bmechanic\b|\belectrician|\bjanitor|\bfactory worker|\bengineer\b(?!.*\bsoftware)/, { wear: () => [w('overalls', '#33507a'), w('boots', '#3a2f28'), w('cap', '#33507a')] }],
  [/\b(construction|building) worker|\bbuilder\b|\bbricklayer|\bscaffold/, { wear: () => [w('shirt', '#5b6f86', { sleeves: 'rolled' }), 'jeans', w('waistcoat', '#e8a21f', { material: 'nylon' }), w('boots', '#8a5a2f'), 'hard-hat'] }],
  [/\bfire.?(fighter|man|woman)/, { wear: () => [w('coat', '#c9a227', { material: 'canvas', length: 'thigh', collar: 'stand' }), w('trousers', '#c9a227', { material: 'canvas', fit: 'loose' }), w('boots', '#1f2126', { height: 0.3, material: 'rubber', laces: false }), 'fire-helmet', w('gloves', '#5a4632', { material: 'leather' })] }],
  [/\bpolice|\bconstable|\bcop\b|\bsheriff/, { wear: () => [w('police-uniform', '#232c42'), w('shirt', '#c9d6e6'), w('tie', '#1a2030'), w('belt', '#17181d'), w('shoes', '#17181d'), w('peaked-cap', '#232c42')] }],
  [/\bsoldier|\binfantry/, { wear: () => [w('uniform', '#5d6348'), w('belt', '#3a3326'), w('boots', '#2b2620', { height: 0.24 }), w('helmet', '#5d6348')] }],
  [/\bpilot\b|\bsea captain|\bship.?s captain|\bnaval officer|\bcaptain\b/, { wear: () => [w('uniform', '#1f2a44', { collar: 'lapels', double: true }), w('shirt', '#f3f2ee'), w('tie', '#17181d'), w('shoes', '#17181d'), w('peaked-cap', '#f3f2ee')] }],
  [/\bsailor/, { wear: () => [w('jumper', '#f0efe9', { pattern: { kind: 'stripes', color: '#27416e' } }), w('trousers', '#27416e', { flare: 0.06 }), w('shoes', '#17181d'), w('beanie', '#27416e')] }],
  [/\bsurgeon|\bsurgery/, { wear: () => [w('scrubs', '#4f8f97'), w('beanie', '#4f8f97', { material: 'cotton' }), w('gloves', '#cfe0e6', { material: 'rubber' }), w('trainers', '#e9e7e0')] }],
  [/\bnurse/, { wear: () => [w('scrubs', '#5b8fb0'), w('trainers', '#f0efe9')] }],
  [/\bdentist|\bdoctor\b|\bphysician|\bscientist|\bchemist|\blab(oratory)? (worker|technician)|\bpharmacist|\bvet(erinar\w*)?\b/, { wear: () => [w('lab-coat', '#f3f4f3'), w('shirt', '#b9cfe0'), w('trousers', '#3b414d'), 'shoes'] }],
  [/\bchef\b|\bcook\b|\bbaker\b|\bpizza/, { wear: () => [w('chef-jacket', '#f4f4f0'), w('trousers', '#3a3d44', { pattern: { kind: 'checks', color: '#c9ccd0' } }), w('apron', '#f4f4f0', { bib: false }), 'toque', 'clogs'] }],
  [/\bbutcher|\bfishmonger|\bgrocer|\bgreengrocer|\bbarista|\bflorist|\bshopkeeper/, { wear: () => [w('shirt', '#e8ecef', { sleeves: 'rolled' }), w('trousers', '#3a3d44'), w('apron', '#3f6b52'), 'shoes'] }],
  [/\bgardener|\bfarmer|\bfarm (hand|worker)|\bharvest/, { wear: () => [w('shirt', '#b0563f', { pattern: { kind: 'checks', color: '#e8dcc0' }, sleeves: 'rolled' }), w('dungarees', '#4f6280'), w('boots', '#4a5a3a', { height: 0.3, material: 'rubber', laces: false }), 'straw-hat'] }],
  [/\b(portrait |landscape )?painter\b|\bartist\b|\bsculptor/, { wear: () => [w('smock', '#d8d2c2'), w('trousers', '#4b4f58'), 'shoes'] }],
  [/\bjudge\b/, { wear: () => [w('robe', '#17181d', { sleeves: 'long' }), w('shirt', '#f3f2ee'), 'shoes'] }],
  [/\bninja\b/, { strict: true, wear: () => [w('tunic', '#1b1d22'), w('trousers', '#1b1d22'), w('belt', '#1b1d22'), w('hood', '#1b1d22'), w('boots', '#1b1d22', { laces: false })] }],
  [/\bsuper.?(hero|man|woman|girl|boy)/, { strict: true, wear: () => [w('leotard', '#2b56a0', { sleeves: 'long' }), w('leggings', '#2b56a0'), w('cloak', '#b3262b'), w('boots', '#b3262b', { height: 0.3, laces: false }), w('belt', '#e0a82e')] }],
];

/** Beings of tales, by what they are called: what they have that people have not, and what they wear. Only for who is called so: whoever talks with a witch is none. */
export interface Being { has: (woman: boolean, age: number) => Spec; wear?: (woman: boolean, child: boolean) => (string | Spec)[] }
const BEINGS: [RegExp, Being][] = [
  [/\b(fairy|fairies|faerie|pixie|sprite|tinker ?bell|sylph)\b/, { has: () => ({ wings: 'butterfly', ears: 'pointed' }), wear: woman => (woman ? [w('dress', '#8fbf7a', { length: 'thigh', sleeves: 'none', material: 'silk', flare: 0.08 }), 'ballet'] : [w('tunic', '#6f9f5a', { sleeves: 'short' }), w('leggings', '#5a4a36'), 'ballet']) }],
  [/\b(angel|cherub|seraph|cupid|archangel)\b/, { has: () => ({ wings: 'feathers' }), wear: () => [w('robe', '#f3f1ea', { material: 'linen', sleeves: 'wide', length: 'ankle' }), 'barefoot'] }],
  [/\b(mermaid|merman|mermen|siren|merfolk|triton|merboy|mergirl)\b/, { has: woman => ({ tail: 'fish', ...(woman ? { hair: { length: 'long', wave: 0.6, color: 'auburn' } } : {}) }) }],
  [/\b(devil|demon|satan|imp|lucifer|mephisto\w*)\b/, { has: () => ({ horns: 'small', tail: 'devil', ears: 'pointed', skin: '#b8433a' }), wear: () => [w('suit', '#23191c'), w('shirt', '#7c1f1c'), 'shoes'] }],
  [/\b(elf|elves|elven|leprechaun)\b/, { has: () => ({ ears: 'pointed' }), wear: () => [w('tunic', '#4d7a45', { sleeves: 'long' }), w('leggings', '#6b5236'), w('boots', '#6b4a2f', { height: 0.2, laces: false }), 'belt'] }],
  [/\b(goblin|orc|troll|ogre|hobgoblin|gremlin)\b/, { has: () => ({ ears: 'long', skin: '#7f9a56', fangs: true, build: { muscle: 0.8, shoulders: 1.12, fat: 0.4, neck: 1.2 }, face: { nose: { size: 1.4, width: 1.5, bump: 0.6 }, jaw: 1.3, chin: 1.3, brow: 1.7 }, hair: { length: 'bald' } }), wear: () => [w('tunic', '#6b5236', { sleeves: 'none', material: 'canvas' }), w('trousers', '#4a4034', { length: 'knee' }), 'belt', 'barefoot'] }],
  [/\b(vampire|dracula|nosferatu)\b/, { has: () => ({ fangs: true, skin: '#e2d8d2', hair: { length: 'short', color: 'black', sweep: 'back' } }), wear: woman => [...(woman ? [w('gown', '#5a1420', { sleeves: 'long' })] : [w('suit', '#17181d'), w('waistcoat', '#6d1622'), w('shirt', '#f1efe9')]), w('cloak', '#17171b', { lining: '#8a1a26', collar: 'stand' }), 'shoes'] }],
  [/\b(witch|witches|enchantress|sorceress|hag)\b/, { has: (_w, age) => (age > 55 ? { face: { nose: { length: 1.35, bump: 0.8 }, chin: 1.35 }, hair: { length: 'long', color: 'grey', messy: 0.6 } } : {}), wear: () => [w('gown', '#22202a', { sleeves: 'long', length: 'ankle' }), w('pointed-hat', '#22202a'), w('boots', '#1f1c1e', { height: 0.14 }), 'belt'] }],
  [/\b(wizard|sorcerer|warlock|merlin|mage|druid)\b/, { has: (woman, age) => (!woman && age > 45 ? { beard: { length: 'long', color: 'white' }, hair: { length: 'long', color: 'white' } } : {}), wear: () => [w('robe', '#33447a', { sleeves: 'wide', length: 'ankle' }), w('pointed-hat', '#33447a'), w('belt', '#8a6a35'), 'boots'] }],
  [/\b(alien|martian|extra ?terrestrial|space ?creature)\b/, { has: () => ({ skin: '#86b56f', horns: 'feelers', hair: { length: 'bald' }, heads: 5.4, build: 'slim', ears: 'small', eyes: { color: '#17141c', size: 1.3 }, face: { nose: { size: 0.7, length: 0.75 }, brows: { full: 0 } } }), wear: () => [w('jumpsuit', '#b9bfc8', { material: 'nylon', fit: 'close', collar: 'crew' }), w('boots', '#5a626e', { laces: false }), w('belt', '#5a626e')] }],
  [/\b(were ?wolf|werewolves|wolf ?man|lycanthrope)\b/, { has: () => ({ ears: 'pointed', fangs: true, skin: '#7a5a42', beard: { kind: 'full', length: 5, color: '#4a3626' }, hair: { length: 'shoulder', color: '#4a3626', messy: 0.9, volume: 0.75 }, eyes: { color: '#d8a021' }, face: { brow: 1.7, jaw: 1.25, nose: { width: 1.35 }, brows: { thick: 2, full: 2 } }, build: { muscle: 0.8, shoulders: 1.15 }, tail: 'wolf' }), wear: () => [w('shirt', '#7a6f60', { sleeves: 'rolled' }), w('trousers', '#4a4034', { length: 'calf' }), 'barefoot'] }],
  [/\bcyclop(s|es)\b/, { has: () => ({ eyes: { count: 1, size: 1.3 }, build: { muscle: 1, shoulders: 1.2, fat: 0.35 }, heads: 6.6 }), wear: () => [w('tunic', '#8a7350', { sleeves: 'none' }), 'belt', 'sandals'] }],
  [/\b(faun|satyr|pan the)\b/, { has: () => ({ horns: 'goat', ears: 'pointed', tail: 'goat' }), wear: () => [w('tunic', '#7a6a48', { sleeves: 'none' }), w('trousers', '#5a4632', { material: 'fleece', fit: 'loose' }), 'barefoot'] }],
  [/\b(zombie|undead|ghoul)\b/, { has: () => ({ skin: '#93a184', expression: 'tired', arms: { both: { reach: 'forward', bend: 14, hand: 'relaxed' } } }), wear: () => [w('shirt', '#8a8a7a'), w('trousers', '#4a4a44'), 'shoes'] }],
];
/** The being of a tale that somebody is called, or none. */
export function beingOf(name: string): Being | null { const t = name.toLowerCase().replace(/[_-]+/g, ' '); return BEINGS.find(([re]) => re.test(t))?.[1] ?? null; }

/** The plain words for people: who is called so is one, whatever call was written. */
const PERSON = /(?:^|\s|(?:hu|post|police|fire|sales|milk|fisher|crafts|sports|news|chair|cave|gentle|horse|strong|stunt|super|old|young))(?:man|woman|men|women)$|\b(?:girl|boy|lady|person|child|kid|toddler|grandmother|grandfather|granny|grandpa|mother|father|king|queen|prince|princess|knight|soldier|sailor|farmer|dancer)$/;
/** Who goes upright and has hands, described to the kit in the words for an animal: the same said of a person; null for whatever goes on four legs or is no such being. */
export function uprightBeing(id: string, spec: Spec): Spec | null {
  const words = id.toLowerCase().replace(/[^a-z]+/g, ' ').trim(), last = words.split(' ').slice(-2).join(' '); const said0 = (spec.legs && typeof spec.legs === 'object' ? spec.legs : {}) as Spec, /* a frog prince and a lion king are told as the animals they are */ animal = said0.feet !== undefined || said0.hind !== undefined || (spec.tail !== undefined && !/^(none|false)$/.test(String(spec.tail))) || /fur|wool|scales|feather/.test(String(spec.coat ?? '')); if (!((beingOf(last) || (PERSON.test(words) && !animal)) && !/\b(dog|cat|horse|bird|cow|sheep|hound|beast|dragon|fish|bear|rat|bat)$/.test(words))) return null; const legs = spec.legs as Spec | undefined, pose = String((spec.pose as Spec | null)?.name ?? spec.pose ?? '').toLowerCase(); if (Number(legs?.pairs) > 2 || /four|crawl|slith|swim|fly/.test(pose)) return null;
  const obj = (v: unknown): Spec => (v && typeof v === 'object' && !Array.isArray(v) ? v as Spec : {}), real = obj(spec.real), head = obj(spec.head), eyes = obj(spec.eyes), out: Spec = {}; for (const k of ['at', 'on', 'facing', 'wear', 'hold', 'doing', 'look', 'expression', 'arms', 'move', 'age', 'sex', 'horns', 'wings', 'hair', 'face', 'seed']) if (spec[k] !== undefined && !(k === 'hold' && /^(nothing|none)$/i.test(String(spec[k])))) out[k] = spec[k];
  const high = Number(spec.height ?? real.height); if (high > 0.05) out.height = high; const color = spec.color ?? spec.colour; if (typeof color === 'string') { if (/fur|hair|wool/.test(String(spec.coat ?? ''))) { out.hair = { length: 'shoulder', messy: 0.9, volume: 0.75, color, ...obj(out.hair) }; out.beard = { kind: 'full', length: 5, color }; } else out.skin = color; } if (eyes.color !== undefined || eyes.count !== undefined) out.eyes = { ...(eyes.color !== undefined ? { color: eyes.color } : {}), ...(eyes.count !== undefined ? { count: eyes.count } : {}) }; if (out.look === undefined && head.look !== undefined) out.look = head.look;
  // It does what it was said to do: one that runs runs.
  if (/sit|kneel|crouch|lie|lying|sleep|run|walk|march|strid|jump|leap|danc|climb|kick|wav|bow|point|cheer/.test(pose)) out.pose = pose; else out.pose = 'stand'; if (/wide|open/.test(String(spec.mouth ?? ''))) out.mouth = spec.mouth === 'wide' ? 'wide open' : 'open'; if (Array.isArray(out.at) && out.at.length > 2 && out.on !== undefined) out.at = [out.at[0], out.at[2]]; return out;
}
/** What goes with a few words, the name of somebody or what they are said to do; null for words that ask for nothing. */
export function roleOf(words: string): Role | null { const t = words.toLowerCase().replace(/[_]+/g, ' ').trim(); return t ? ROLES.find(([re]) => re.test(t))?.[1] ?? null : null; }

const PLACES: [string, RegExp][] = [
  ['top', /^chef-?s?-?(jacket|coat|whites)$/], /* a cook's jacket is what they have on, and goes over no shirt */
  ['whole', /suit(?!case)|overalls|dress(?!ing)|robe|gown|dungarees|leotard|kimono|cassock|habit|costume|armou?r|uniform|tunic|scrubs|pyjama|smock/], ['over', /jacket|coat|blazer|cardigan|cloak|cape|parka|anorak|waistcoat|gilet/], ['top', /shirt|jumper|vest|top$|blouse|polo|hoodie|sweater|jersey|bodice|camisole|bra$|bralette|bandeau|singlet|tank/],
  ['legs', /trousers|jeans|shorts|skirt|leggings|pants|breeches|chinos|kilt|joggers|slacks|tights|tutu|mawashi|loin/], ['feet', /shoe|boot|trainer|sandal|heel|slipper|barefoot|clogs|ballet|sneaker|plimsoll/], ['head', /hat|cap$|helmet|beanie|beret|toque|bowler|hood|crown|bonnet|headscarf/], ['hands', /glove|mitten/], ['eyes', /goggles|glasses/], ['neck', /tie$|scarf|necklace|collar/], ['waist', /belt|apron|sash/], ['socks', /sock|stocking/],
];
const kindOf = (x: unknown): string => String((x as { kind?: unknown } | null)?.kind ?? x ?? '').toLowerCase().trim().replace(/[\s_]+/g, '-'), placeOf = (x: unknown): string | null => { const k = kindOf(x); return PLACES.find(([, re]) => re.test(k))?.[0] ?? null; };
const OFFICE = /^(shirt|blouse|blazer|suit|tie|shoes|dress-shoes|loafers|brogues|oxfords|trousers|slacks|chinos|jeans|jacket|waistcoat|skirt|heels|cardigan|t-shirt|jumper)$/;

/** What somebody wears who has a part to play: what the program said, and what goes with the part where it said nothing: boots on a skier who was given a jacket only. Null when nothing is to be changed. */
export function dressFor(role: Role, given: unknown, woman: boolean, child: boolean): unknown[] | null {
  if (!role.wear || given === false) return null; const own = role.wear(woman, child), said = given === undefined || given === null ? [] : Array.isArray(given) ? [...given] : [given]; if (!said.length) return own;
  const meant = (x: unknown): unknown => { const k = role.as?.[kindOf(x)]; return k ? { ...(typeof x === 'object' && x ? x as Spec : {}), kind: k } : x; }; let new0 = false; if (role.as) for (const [i, x] of said.entries()) { const y = meant(x); if (y !== x) { said[i] = y; new0 = true; } }
  const keep = role.strict ? said.filter(x => !OFFICE.test(kindOf(x))) : said, out: unknown[] = [...keep], has = new Set(keep.map(placeOf)), whole = has.has('whole'), uniform = keep.some(x => /uniform/.test(kindOf(x))) /* it has its own tie, or none */; let new2 = new0 || keep.length !== said.length;
  const light = said.some(x => /dress|leotard|tutu|gown|swim|bikini|sari/.test(kindOf(x)));
  for (const o of own) {
    const p = placeOf(o), k = kindOf(o); if (light && /^(scarf|gloves|mittens|beanie|jumper|jacket|coat)$/.test(k)) continue; /* over a dress for the stage goes nothing for the cold */ if (whole && (p === 'top' || p === 'legs' || p === 'over' || p === 'whole' || (p === 'neck' && uniform))) continue; if (p === 'whole' && (has.has('top') && has.has('legs'))) continue;
    // The same garment said in one word is the one that goes with it: a skier's jacket is padded and closed up to the chin.
    const i = keep.findIndex(x => placeOf(x) === p && (kindOf(x) === k || kindOf(x).split('-').at(-1) === k)); if (i >= 0 && kindOf(keep[i]) !== k) continue; /* a t-shirt is not made into a shirt */ if (i >= 0) { const at = out.indexOf(keep[i]), mine = keep[i]; if (typeof o === 'object') { out[at] = { ...o, ...(typeof mine === 'object' && mine ? mine as Spec : {}), kind: k }; new2 = true; } continue; }
    if (p !== null && has.has(p) || (p === 'top' && has.has('over') && !has.has('top') && false)) continue; out.push(o); new2 = true;
  }
  return new2 ? out : null;
}
