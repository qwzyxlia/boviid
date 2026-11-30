import path from "node:path";
import { fileURLToPath } from "node:url";

const dirname = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Проект лежит внутри другой папки с package-lock.json, поэтому явно
  // фиксируем корень трассировки — иначе Next выбирает родительский каталог.
  outputFileTracingRoot: dirname,
  // Позволяем открывать dev-сервер под своим локальным именем (не только localhost).
  allowedDevOrigins: ["boviid.local", "boviid.localhost"],
};

export default nextConfig;
