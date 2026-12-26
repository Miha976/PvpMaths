/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    // `lg` = grand écran : ordinateur, tablette en paysage, et téléphone tenu à l'horizontale
    // (même requête que WIDE dans useMediaQuery.ts et $wide en SCSS). `xl` et `2xl` restent des largeurs.
    screens: {
      sm: '640px',
      md: '768px',
      lg: { raw: '(min-width: 1024px), (orientation: landscape) and (min-width: 640px) and (max-height: 600px)' },
      xl: '1280px',
      '2xl': '1536px',
    },
    extend: {
      colors: {
        ink: { DEFAULT: '#073B45', soft: '#3B6871', faint: '#7FA3A9' },
        paper: { DEFAULT: '#E9F7F6', line: '#CFE6E6', card: '#FFFFFF' },
        pen: { DEFAULT: '#0B7E8C', dark: '#0B5563', light: '#DDF3F1' },
        redpen: { DEFAULT: '#B3203E', light: '#FCE8EC' },
        ok: { DEFAULT: '#1B7F52', light: '#DDF3E6' },
        corail: { DEFAULT: '#D63F28', dark: '#B5321E' },
        marker: { DEFAULT: '#FFD25A', soft: '#FFF3CF' },
      },
      fontFamily: {
        display: ['"Baloo 2"', 'system-ui', 'sans-serif'],
        // Lexend : police conçue pour faciliter la lecture (utilisée dans l'éducation)
        body: ['Lexend', 'system-ui', 'sans-serif'],
      },
      fontSize: {
        // échelle typographique modulaire (ratio ~1.25), lisible pour des enfants
        sm: ['0.95rem', '1.45'],
        base: ['1.1rem', '1.6'],
        lg: ['1.35rem', '1.45'],
        xl: ['1.7rem', '1.25'],
        '2xl': ['2.1rem', '1.15'],
        '3xl': ['2.65rem', '1.1'],
        '4xl': ['3.3rem', '1.05'],
        '5xl': ['4.2rem', '1'],
      },
      borderRadius: { note: '1.5rem' },
      boxShadow: { lift: '0 2px 0 0 #073B45', press: '0 0 0 0 #073B45' },
    },
  },
  plugins: [],
};
