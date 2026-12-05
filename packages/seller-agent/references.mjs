export const nameKey = (name) => name.trim().toLowerCase().replace(/\.\s+|\s+/g, " ");

// Positions identify items only within the current displayed revision.
export function candidates(reference, { options, lastEdit, activeIndex }) {
  const key = nameKey(reference);
  const names = options.flatMap(({ name }, i) =>
    nameKey(name) === key || (key && nameKey(name).startsWith(key + " ")) ? [i] : []);
  const ordinal = key.match(/^(?:(?:the |yang )?(first|second|third|pertama|kedua|ketiga)(?: one| item)?|(?:item |no\.? |#|yang ke-?)(\d+)|第([一二三\d]+)(?:款|个|個)?)$/u);
  if (ordinal) {
    const word = ordinal[1] ?? ordinal[2] ?? ordinal[3];
    const number = Number(word) || { first: 1, second: 2, third: 3, pertama: 1, kedua: 2, ketiga: 3, 一: 1, 二: 2, 三: 3 }[word];
    if (options[number - 1]) names.push(number - 1);
  }
  if (/^(?:yang (?:saya )?baru (?:tukar|ubah)(?: tu| itu)?|yang tadi|(?:the )?one i just (?:changed|edited)|刚改的|剛改的)$/u.test(key))
    names.push(...lastEdit.map(({ target }) => target));
  if (activeIndex !== null && /^(?:this one|that|yang ni|这个|這個)$/.test(key)) names.push(activeIndex);
  return [...new Set(names)];
}

export function conflictingReference(text, context, target) {
  const refs = nameKey(text).match(/\b(?:first|second|third|pertama|kedua|ketiga|(?:item |no |yang ke-?)\d+|yang tadi|yang (?:saya )?baru (?:tukar|ubah)|one i just (?:edited|changed))\b|#\d+|第[一二三\d]+|刚改的|剛改的/giu) ?? [];
  return refs.some(ref => {
    const matches = candidates(ref, context);
    return matches.length !== 1 || matches[0] !== target;
  });
}

export const isQuestion = (text) =>
  /[?？]|^\s*(?:is|are|can|could|does|do|was|were)\b|(?:\b(?:ke|kan|right)|对吧|對吧)[.!。！]*\s*$|\b(?:berapa|adakah|betul ke|what|which|how much|is it|would|should|maybe|if|whether|kalau|mungkin)\b|(?:吗|嗎|多少|[几幾][块塊元盒个個]|如果)/iu.test(text);

export const uncertain = (text) =>
  /\b(?:not|no|never|bukan|jangan|tak|tidak|cancel|or|atau|instead of)\b|n['’]t\b|不|别|別|或者/iu.test(text);

export function sen(amount) {
  const [ringgit, cents = ""] = amount.split(".");
  return Number(ringgit) * 100 + Number(cents.padEnd(2, "0"));
}
