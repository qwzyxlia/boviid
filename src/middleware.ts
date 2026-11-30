import { NextResponse, type NextRequest } from "next/server";
import { isRole } from "@/lib/roles";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth/token";

/**
 * Первый контур защиты: не пускаем анонимных пользователей и закрываем
 * разделы, недоступные роли. Второй контур — проверка прав в каждой server
 * action (src/lib/roles.ts и src/lib/actions/*), потому что middleware
 * не знает, какую именно сущность пытается изменить пользователь.
 */
const PUBLIC_PATHS = ["/login", "/register"];

const ROLE_ROUTES: Array<{ prefix: string; roles: string[] }> = [
  { prefix: "/audit", roles: ["DIRECTOR"] },
  { prefix: "/users", roles: ["DIRECTOR"] },
  { prefix: "/quality", roles: ["DIRECTOR", "VET", "ZOOTECHNICIAN"] },
  { prefix: "/vet", roles: ["DIRECTOR", "VET"] },
  { prefix: "/inseminations", roles: ["DIRECTOR", "ZOOTECHNICIAN"] },
  { prefix: "/movements", roles: ["DIRECTOR", "ZOOTECHNICIAN", "OPERATOR"] },
];

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const payload = await verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value);
  const isPublic = PUBLIC_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));

  if (!payload) {
    if (isPublic) return NextResponse.next();
    const login = new URL("/login", request.url);
    login.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(login);
  }

  // Уже авторизованному пользователю форма входа не нужна.
  if (isPublic) return NextResponse.redirect(new URL("/", request.url));

  if (!isRole(payload.role)) {
    const login = new URL("/login", request.url);
    return NextResponse.redirect(login);
  }

  const restricted = ROLE_ROUTES.find(
    (route) => pathname === route.prefix || pathname.startsWith(`${route.prefix}/`),
  );
  if (restricted && !restricted.roles.includes(payload.role)) {
    const home = new URL("/", request.url);
    home.searchParams.set("denied", restricted.prefix.replace("/", ""));
    return NextResponse.redirect(home);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp|ico|css|js|woff2?)$).*)"],
};
