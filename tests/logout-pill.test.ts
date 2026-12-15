// Wylogowanie w pigułce ekranu logowania: znacznik z akcji wylogowania, napis „Wylogowano”, zdejmowanie przy wpisywaniu.
import { test } from "node:test";
import assert from "node:assert/strict";
import { read } from "./helpers.ts";
import { ACCESS_GLYPHS, ACCESS_LABELS, LOGOUT_FLAG } from "../lib/access-status.ts";

test("wylogowanie: znacznik w sessionStorage ustawia akcja, a ekran logowania pokazuje go w pigułce i zdejmuje przy wpisywaniu", () => {
  assert.equal(ACCESS_LABELS.loggedout, "Wylogowano · do zobaczenia");
  assert.equal(ACCESS_GLYPHS.loggedout, "○");
  assert.equal(LOGOUT_FLAG, "nexus:logged-out");
  const actions = read("app/actions.ts");
  assert.match(actions, /try \{\s*sessionStorage\.setItem\(LOGOUT_FLAG, "1"\);\s*\} catch \{\}\s*(?:\/\/.*\n\s*)*const \{ createClient, goToLogin \} = await import\("\.\.\/lib\/auth\/client"\);\s*try \{\s*await createClient\(\)\.auth\.signOut\(\);\s*\} finally \{\s*goToLogin\(\);\s*\}/, "flaga, signOut i zawsze goToLogin (biblioteka Supabase ładowana dopiero przy wylogowaniu)");
  const login = read("app/login/login-form.tsx");
  assert.match(login, /sessionStorage\.getItem\(LOGOUT_FLAG\)[\s\S]*?sessionStorage\.removeItem\(LOGOUT_FLAG\);\s*setAccess\("loggedout"\);/);
  assert.match(login, /setAccess\(\(current\) => \(current === "loggedout" \? "idle" : current\)\);/);
  assert.match(read("app/nexus.css"), /\.login-status\[data-access="loggedout"\] \{\s*border-color: var\(--muted\);/);
});
