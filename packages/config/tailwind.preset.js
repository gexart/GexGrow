/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: ['class'],
  theme: {
    container: {
      center: true,
      padding: '2rem',
      screens: {
        '2xl': '1400px',
      },
    },
    extend: {
      colors: {
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        midnight: {
          DEFAULT: '#111C2E',
          dark: '#0B1220',
        },
        'flux-orange': {
          DEFAULT: '#FF7A1A',
          hover: '#E5670D',
        },
        'graphite-blue': {
          DEFAULT: '#2E3F5C',
          hover: '#22314A',
        },
        'ledger-green': {
          DEFAULT: '#12B76A',
          bg: '#E7F8EF',
          text: '#0E8A50',
        },
        paper: '#F7F5F2',
        mist: '#EBEFF4',
        canvas: {
          DEFAULT: '#F6F7F9',
          dark: '#0B1220',
        },
        card: {
          DEFAULT: 'hsl(var(--card))',
          foreground: 'hsl(var(--card-foreground))',
        },
        popover: {
          DEFAULT: 'hsl(var(--popover))',
          foreground: 'hsl(var(--popover-foreground))',
        },
        primary: {
          DEFAULT: 'hsl(var(--primary))',
          foreground: 'hsl(var(--primary-foreground))',
        },
        secondary: {
          DEFAULT: 'hsl(var(--secondary))',
          foreground: 'hsl(var(--secondary-foreground))',
        },
        muted: {
          DEFAULT: 'hsl(var(--muted))',
          foreground: 'hsl(var(--muted-foreground))',
        },
        accent: {
          DEFAULT: 'hsl(var(--accent))',
          foreground: 'hsl(var(--accent-foreground))',
        },
        destructive: {
          DEFAULT: 'hsl(var(--destructive))',
          foreground: 'hsl(var(--destructive-foreground))',
        },
        warning: {
          DEFAULT: '#F5A524',
          bg: '#FEF3E2',
          text: '#B45309',
        },
        danger: {
          DEFAULT: '#E5484D',
          bg: '#FDECEC',
          text: '#C62828',
        },
        info: {
          DEFAULT: '#3B82F6',
          bg: '#EFF6FF',
          text: '#1D4ED8',
        },
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)',
      },
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
        display: ['Poppins', 'sans-serif'],
      },
    },
  },
  plugins: [],
};

