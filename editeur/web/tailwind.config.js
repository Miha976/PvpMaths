import jeu from '../../frontend/tailwind.config.js';

/** Les couleurs, polices et tailles sont celles du jeu (style Lagon). @type {import('tailwindcss').Config} */
export default {
  ...jeu,
  content: ['./index.html', './src/**/*.{ts,tsx}', '../../frontend/src/views/components/{QuestionView,ChoicePad,Correction,ReadAloud,Guided,BarModel}.tsx'],
};
