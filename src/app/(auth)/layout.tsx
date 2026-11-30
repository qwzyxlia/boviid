/** Минимальный layout для экранов входа/регистрации (без sidebar). */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen bg-canvas">{children}</div>;
}
