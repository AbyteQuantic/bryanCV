const WORDS = [
  'mango', 'tambor', 'arepa', 'lulo', 'guacharaca', 'maraca', 'panela', 'tucan', 'cumbia', 'chontaduro',
  'patacon', 'sombrero', 'guayaba', 'hamaca', 'natilla', 'colibri', 'aguacate', 'gaita', 'canela', 'trompeta',
];

export const randomWord = () => {
  const [word, digits] = crypto.getRandomValues(new Uint32Array(2));
  return `${WORDS[word % WORDS.length]}${10 + (digits % 90)}`;
};
