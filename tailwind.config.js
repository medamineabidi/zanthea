/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        geist: ['Geist', 'sans-serif'],
        geistMono: ['Geist Mono', 'monospace'],
        zantheaDidot: ['Zanthea Didot', 'serif'],
      },
      letterSpacing: {
        superwide: '0.4em',
      },
       keyframes: {
         backdropIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        popIn: {
          from: { opacity: "0", transform: "scale(0.95)" },
          to: { opacity: "1", transform: "scale(1)" },
        },
        modalIn: {
          '0%': { opacity: '0', transform: 'scale(0.96) translateY(12px)' },
          '100%': { opacity: '1', transform: 'scale(1) translateY(0)' },
        },
        cardLift: {
          "0%": { transform: "translateY(0) scale(1)" },
          "100%": { transform: "translateY(-12px) scale(1.05)" },
        },
        shake: {
          "0%,100%": { transform:"translateX(0)" },
          "25%": { transform:"translateX(-8px)" },
          "75%": { transform:"translateX(8px)" },
        },
        fadeIn: {
          from: { opacity: "0" },
          to: { opacity: "1" },
        },
        fadeOut: {
          from: { opacity: "1" },
          to: { opacity: "0" },
        },
        slideInUp: {
          from: { opacity: "0", transform: "translateY(8px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        lotEnter: {
          from: { opacity: "0", transform: "translateY(-4px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        blob: {
          "0%": { transform: "translate(0px, 0px) scale(1)" },
          "33%": { transform: "translate(30px, -50px) scale(1.1)" },
          "66%": { transform: "translate(-20px, 20px) scale(0.9)" },
          "100%": { transform: "translate(0px, 0px) scale(1)" },
        },
      },
       animation: {
        backdropIn: "backdropIn 150ms ease-out forwards",
        popIn: "popIn 300ms ease-out both",
        modalIn: "modalIn 280ms cubic-bezier(0.16, 1, 0.3, 1) forwards",
        blob: "blob 7s infinite cubic-bezier(0.4, 0, 0.2, 1)",
        cardLift: "cardLift .35s cubic-bezier(.22,1,.36,1)",
        shake: "shake 300ms ease-in-out",
        fadeIn: "fadeIn 0.3s ease-out",
        fadeOut: "fadeOut 0.35s ease-out",
        slideInUp: "slideInUp 0.3s ease-out",
        lotEnter: "lotEnter 300ms ease-out both",
      },
    },
  },
  plugins: [],
}
