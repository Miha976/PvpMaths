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
        ink: { DEFAULT: '#1D2B53', soft: '#4A5A86', faint: '#8B98BC' },
        paper: { DEFAULT: '#F5F8FD', line: '#D9E4F5', card: '#FFFFFF' },
        pen: { DEFAULT: '#2F6BFF', dark: '#1F4FCC', light: '#E3ECFF' },
        redpen: { DEFAULT: '#E5484D', light: '#FDE7E8' },
        ok: { DEFAULT: '#14A06A', light: '#DDF6EC' },
        marker: { DEFAULT: '#FFD23F', soft: '#FFF1B8' },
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
      borderRadius: { note: '1.1rem' },
      boxShadow: { lift: '0 2px 0 0 #1D2B53', press: '0 0 0 0 #1D2B53' },
    },
  },
  plugins: [],
};
