/**
 * STOIC Medical Phonetic Pronunciation Engine
 * Accentuates and sanitizes complex anatomical and clinical terminology
 * for maximum speech audibility, crisp phonetic diction, and natural prosody.
 */

export const MEDICAL_PHONETIC_LEXICON: Record<string, string> = {
  // Cardiovascular & Hemodynamics
  'isovolumetric': 'eye-so-vol-yoo-metric',
  'windkessel': 'vind-kessel',
  'atherosclerosis': 'ath-er-oh-skler-oh-sis',
  'sphygmomanometer': 'sfig-moh-ma-nom-eh-ter',
  'myocardium': 'my-oh-car-dee-um',
  'subclavian': 'sub-clay-vee-an',
  'brachiocephalic': 'bray-kee-oh-seh-fal-ic',
  'baroreceptor': 'bar-oh-ree-sep-tor',
  'hemodynamics': 'hee-moh-dy-nam-ics',

  // Skeletal & Musculoskeletal
  'sternocleidomastoid': 'sterno-clydo-mastoid',
  'acetabulum': 'ass-eh-tab-yoo-lum',
  'trochanter': 'troh-can-ter',
  'calcaneus': 'cal-cay-nee-us',
  'metatarsal': 'meta-tar-sal',
  'olecranon': 'oh-lek-rah-non',
  'glenohumeral': 'glen-oh-hyoo-mer-al',
  'foramen': 'foh-ray-men',
  'symphysis': 'sim-fih-sis',
  'xiphoid': 'zy-foyd',
  'condyle': 'con-dyle',

  // Neuroanatomy
  'corticospinal': 'cor-tih-coh-spy-nal',
  'acetylcholine': 'uh-see-tul-koh-leen',
  'synaptogenesis': 'syn-ap-toh-jen-eh-sis',
  'medulla': 'meh-dool-lah',
  'calvarium': 'cal-vay-ree-um',
  'dura': 'doo-rah',
  'arachnoid': 'uh-rak-noyd',
  'cerebellum': 'seh-reh-bel-lum',

  // Renal & Gastrointestinal
  'glomerular': 'glo-mer-yoo-lar',
  'cholecystokinin': 'coh-lee-sis-toh-ky-nin',
  'angiotensin': 'an-jee-oh-ten-sin',
  'aldosterone': 'al-dos-ter-ohn',
  'juxtaglomerular': 'jux-tuh-glo-mer-yoo-lar',
  'enterohepatic': 'en-ter-oh-heh-pat-ic',
  'peristalsis': 'pair-ih-stal-sis',
};

/**
 * Phonetically enhances a medical narration script for SpeechSynthesis and neural TTS.
 * Replaces hard-to-parse Latin/Greek medical compounds with hyphenated phonetic guides.
 */
export function sanitizeMedicalScriptForSpeech(script: string): string {
  if (!script || typeof script !== 'string') return '';

  let sanitized = script
    // Clean citation brackets, markdown, and formulas
    .replace(/\[Source \d+\]/gi, '')
    .replace(/\[c\d+-\d+\]/gi, '')
    .replace(/\$[^$]+\$/g, 'the governing equation')
    .replace(/[*#_`~]/g, '')
    .replace(/---/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Substitute phonetic terms using regex word boundaries
  for (const [term, phonetic] of Object.entries(MEDICAL_PHONETIC_LEXICON)) {
    const regex = new RegExp(`\\b${term}\\b`, 'gi');
    sanitized = sanitized.replace(regex, phonetic);
  }

  return sanitized;
}
