/**
 * Normalizes Turkish waiter replies for natural, fluent speech synthesis.
 * Converts ALL-CAPS menu titles, abbreviations, currency symbols, and common
 * English menu words into smooth spoken Turkish without altering the visible UI text.
 */

const SPOKEN_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\bHOME\s+CLASSIC\s+BURGER\b/gi, 'Home Klasik Burger'],
  [/\bHOME\s+FIRE\s+BURGER\b/gi, 'Home Fayır Burger'],
  [/\bBURGER\s+HOME\b/gi, 'Burger Home'],
  [/\bCOCA\s*-?\s*COLA\b/gi, 'Koka Kola'],
  [/\bZERO\b/gi, 'Ziro'],
  [/\bCHEDDAR\b/gi, 'Çedar'],
  [/\bJALAPENO\b/gi, 'Halapenyo'],
  [/\bBARBEKÜ\b/gi, 'Barbekü'],
  [/\bBBQ\b/gi, 'Barbekü'],
  [/\bRANCH\b/gi, 'Renç'],
  [/\bTRÜFLÜ\b/gi, 'Trüflü'],
  [/\bSMASH\b/gi, 'Smeş'],
  [/\bCLASSIC\b/gi, 'Klasik'],
  [/\bFIRE\b/gi, 'Fayır'],
  [/\bDOUBLE\b/gi, 'Dabıl'],
  [/\bCHICKEN\b/gi, 'Çikın'],
  [/\bCRISPY\b/gi, 'Krispi'],
  [/\b(\d+)\s*gr\b/gi, '$1 gram'],
  [/\b(\d+)\s*ml\b/gi, '$1 mililitre'],
  [/\b(\d+)\s*x\b/gi, '$1 adet'],
  [/₺\s*(\d+)[,.](\d{2})/g, '$1 lira $2 kuruş'],
  [/₺\s*(\d+)/g, '$1 lira'],
  [/(\d+)[,.]00\s*TL\b/gi, '$1 lira'],
  [/(\d+)[,.](\d{2})\s*TL\b/gi, '$1 lira $2 kuruş'],
  [/(\d+)\s*TL\b/gi, '$1 lira'],
];

const EMOJI_AND_SYMBOLS_RE = /(?:\p{Extended_Pictographic}|[*_~`→←•|])/gu;

function toTitleIfAllCaps(word: string): string {
  if (word.length <= 2) return word;
  const upper = word.toLocaleUpperCase('tr-TR');
  const lower = word.toLocaleLowerCase('tr-TR');
  if (word === upper && word !== lower) {
    return lower.charAt(0).toLocaleUpperCase('tr-TR') + lower.slice(1);
  }
  return word;
}

export function normalizeTurkishForSpeech(input: string): string {
  let text = input.replace(EMOJI_AND_SYMBOLS_RE, ' ');

  for (const [pattern, replacement] of SPOKEN_REPLACEMENTS) {
    text = text.replace(pattern, replacement);
  }

  // Convert remaining ALL-CAPS tokens (e.g. "PATATES KIZARTMASI") so TTS does not spell/shout them.
  text = text
    .split(/(\s+)/)
    .map((part) => (/^\s+$/.test(part) ? part : toTitleIfAllCaps(part)))
    .join('');

  return text
    .replace(/\s*\.\.\.\s*/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Splits text into natural sentence chunks <= maxLen characters for chunked TTS endpoints.
 */
export function splitSpeechChunks(text: string, maxLen = 175): string[] {
  const cleaned = text.trim();
  if (!cleaned) return [];
  if (cleaned.length <= maxLen) return [cleaned];

  const sentences = cleaned.split(/(?<=[.!?])\s+/);
  const chunks: string[] = [];
  let current = '';

  for (const sentence of sentences) {
    if (!sentence) continue;
    if (sentence.length > maxLen) {
      if (current) {
        chunks.push(current.trim());
        current = '';
      }
      const clauses = sentence.split(/(?<=,)\s+/);
      for (const clause of clauses) {
        if ((current + ' ' + clause).trim().length <= maxLen) {
          current = (current + ' ' + clause).trim();
        } else {
          if (current) chunks.push(current.trim());
          current = clause.slice(0, maxLen).trim();
        }
      }
      continue;
    }

    if ((current + ' ' + sentence).trim().length <= maxLen) {
      current = (current + ' ' + sentence).trim();
    } else {
      if (current) chunks.push(current.trim());
      current = sentence;
    }
  }
  if (current) chunks.push(current.trim());
  return chunks;
}
