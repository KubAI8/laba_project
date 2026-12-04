// Wypisuje nowy losowy sekret (np. dla CRON_SECRET albo WEBHOOK_SECRET). Niczego nie czyta i nie zapisuje.
// Użycie: npm run secret
import { randomBytes } from "node:crypto";

// 32 bajty = 256 bitów; hex ma tylko 0-9 i a-f, więc bez cudzysłowów wchodzi do .env, Vercel i nagłówka Authorization.
console.log(randomBytes(32).toString("hex"));
