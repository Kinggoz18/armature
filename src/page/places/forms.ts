// What a name says of a piece's size and make, where nothing else was said of these: nobody has to be told how wide a bench is, or that a sofa has arms.
// A bench asked for by its name alone was a kitchen chair; a counter was a table with four thin legs.
import type { Say } from './words.ts';

const fin = (x: unknown): boolean => typeof x === 'number' && Number.isFinite(x);
/** The words that a name brings to a piece of furniture; what was said stays as it was said. */
export function formed(kind: string, name: string, s: Say, outdoors: boolean): Say {
  const n = `${name} ${String(s.kind ?? s.type ?? '')}`.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[-_\d]+/g, ' ').toLowerCase(), is = (re: RegExp): boolean => re.test(n), add = (d: Say): Say => ({ ...d, ...Object.fromEntries(Object.entries(s).filter(([, v]) => v !== undefined)) }), soft = /leather|velvet|wool|linen|cotton|vinyl|fabric|cloth|canvas/.test(String(s.made ?? s.material ?? ''));
  if (kind === 'seat') {
    if (is(/\bpicnic\b/)) return s; if (is(/\b(sofa|couch|settee|chesterfield|love ?seat)\b/)) return add({ width: is(/love/) ? 1.45 : 2, made: is(/chesterfield/) ? 'leather' : 'linen', arms: 'rolled', ...(is(/chesterfield/) ? { tufted: 'buttons' } : {}) });
    if (is(/\bpews?\b/)) return add({ width: 2.4, depth: 0.42, made: 'wood', back: { shape: 'solid', height: 0.48 }, legs: 'block' }); if (is(/\bthrone\b/)) return add({ width: 0.8, depth: 0.62, height: 0.5, made: 'velvet', color: '#8a1f2a', back: { shape: 'square', height: 1.05 }, arms: 'wood', wood: '#b08a3a' });
    if (is(/\bbench(es)?\b/) && !is(/work|weight|press/)) return add({ width: is(/piano/) ? 0.95 : 1.6, ...(soft || is(/piano/) ? {} : outdoors ? { made: is(/stone|marble|granite|concrete/) ? 'stone' : is(/\blog\b|trunk/) ? 'logs' : 'wood', legs: is(/park|iron|street|station|platform|promenade/) ? 'iron' : 'wood', ...(is(/stone|marble|log\b|trunk/) ? { back: 0 } : { back: { shape: is(/park|iron|street|station/) ? 'slats' : 'ladder', height: 0.42 }, arms: true }) } : { made: 'wood', back: 0 }), ...(is(/piano/) ? { back: 0, made: 'leather', color: '#1d1c1e' } : {}) });
    if (is(/\b(bar|counter|kitchen) ?stools?\b/)) return add({ back: 0, height: 0.7 }); if (is(/\b(arm ?chair|easy ?chair|club ?chair|wing ?chair)\b/)) return add({ width: 0.86, made: is(/club/) ? 'leather' : 'velvet', arms: 'rolled', ...(is(/wing/) ? { back: { shape: 'wing' } } : {}) });
    if (is(/\boffice ?chair\b|\bdesk ?chair\b|\bswivel\b/)) return add({ width: 0.6, made: 'leather', color: '#22252a', legs: 'pedestal', arms: 'slim', back: { shape: 'square', height: 0.58 } }); if (is(/\brock(ing|er)\b/)) return add({ rocker: true, made: 'wood', arms: true, back: { shape: 'spindles', height: 0.68 } }); return s;
  }
  if (kind === 'table') {
    if (is(/\bpicnic\b/)) return add({ legs: 'picnic', made: 'planks', width: 1.8, depth: 0.76, height: 0.74, color: '#a9825a' }); if (is(/\b(bar|counter|till|reception|front desk)\b/) && !is(/bar table|side/)) return add({ height: is(/\bbar\b/) ? 1.08 : 0.95, front: true, width: 2.6, depth: 0.62 });
    if (is(/\bwork ?bench\b/)) return add({ made: 'planks', thick: 0.085, height: 0.88, width: 2, depth: 0.72, legs: 'square', shelf: true }); if (is(/\b(coffee|low|tea) table\b/) && !fin(s.height)) return add({ height: 0.42, width: 1.1, depth: 0.6 }); if (is(/\b(bed ?side|night|side|lamp|end) ?(table|stand)\b/)) return add({ width: 0.46, depth: 0.4, height: 0.56 });
    if (is(/\bdesk\b/) && !is(/school|pupil|student/)) return add({ width: 1.4, depth: 0.68, height: 0.75 }); if (is(/\bconference|board ?room|meeting\b/)) return add({ width: 3.6, depth: 1.2 }); if (is(/\baltar\b/)) return add({ width: 1.8, depth: 0.75, height: 0.98, cloth: { color: '#f4f1e8', hang: 0.6 } }); return s;
  }
  return s;
}
