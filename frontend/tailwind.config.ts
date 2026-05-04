import type { Config } from 'tailwindcss'

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        app: {
          background: 'rgb(var(--color-app-background) / <alpha-value>)',
          border: 'rgb(var(--color-app-border) / <alpha-value>)',
          foreground: 'rgb(var(--color-app-foreground) / <alpha-value>)',
          muted: 'rgb(var(--color-app-muted) / <alpha-value>)',
          subtle: 'rgb(var(--color-app-subtle) / <alpha-value>)',
          surface: 'rgb(var(--color-app-surface) / <alpha-value>)',
          'surface-muted': 'rgb(var(--color-app-surface-muted) / <alpha-value>)',
        },
        primary: {
          50: '#eff6ff',
          100: '#dbeafe',
          500: '#3b82f6',
          600: '#2563eb',
          700: '#1d4ed8',
          900: '#1e3a8a',
        },
      },
    },
  },
  plugins: [],
} satisfies Config
