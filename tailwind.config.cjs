/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // --- Clean Agro-SaaS palette -------------------------------------
        ink: "#1E293B", // основной текст, мягче черного
        muted: "#64748B", // вторичный текст, подписи, даты
        line: "#E2E8F0", // тонкие обводки и горизонтальные линии
        canvas: "#F8FAFC", // основной фон приложения
        brand: {
          50: "#ECFDF5", // зелёный фон активного пункта
          100: "#D1FAE5", // светлый фон успеха
          200: "#A7F3D0",
          300: "#6EE7B7",
          400: "#34D399", // действие/ховер
          500: "#10B981", // изумрудный «норма»
          600: "#40916C", // акцентный цвет действий
          700: "#2D6A4F", // основной брендовый зелёный
          800: "#22543D",
          900: "#1B4332",
        },
        lime: "#A7F3D0",
        danger: "#EF4444", // болезнь/выбраковка/вмешательство
        "danger-soft": "#FEE2E2",
        warning: "#F59E0B", // внимание/карантин/ожидание молока
        "warning-soft": "#FEF3C7",
        info: "#3B82F6", // инфо/перемещение
        "info-soft": "#DBEAFE",
      },
      fontFamily: {
        sans: [
          "Inter",
          "Roboto",
          "Segoe UI",
          "system-ui",
          "-apple-system",
          "Helvetica Neue",
          "Arial",
          "sans-serif",
        ],
        // Моноширинный шрифт для ИНЖ и инвентарных номеров: 0/O и 1/I не путаются.
        mono: ["JetBrains Mono", "Roboto Mono", "ui-monospace", "Cascadia Code", "Consolas", "monospace"],
      },
      boxShadow: {
        card: "0 1px 3px rgba(0,0,0,0.05), 0 1px 2px rgba(0,0,0,0.04)",
        pop: "0 18px 50px -24px rgba(15, 61, 39, 0.35)",
      },
      borderRadius: {
        xl2: "1rem",
      },
    },
  },
  plugins: [],
};
