// Genera contraseñas + sorteo y el secreto FAMILY_JSON del Worker.
//
//   node scripts/sorteo.mjs --prueba          RobertoHijo + "Gaspar (prueba)", se tocan entre ellos -> worker/.dev.vars
//   node scripts/sorteo.mjs --real --stdout   todos; el JSON sale por stdout para mandarlo directo a
//                                             "npx wrangler secret put FAMILY_JSON" sin que nadie vea el sorteo
//
// Las contraseñas se guardan en privado/contraseñas.txt (carpeta ignorada por git).
import { randomBytes, randomInt, pbkdf2Sync } from "node:crypto";
import { writeFileSync, mkdirSync, readFileSync } from "node:fs";

// Participantes en privado/miembros.json (no se sube al repo): [{ id, name, email }]
const MEMBERS = JSON.parse(readFileSync("privado/miembros.json", "utf8"));

const args = new Set(process.argv.slice(2));
const real = args.has("--real");
// en prueba: RobertoHijo + un participante inventado, y se tocan el uno al otro
const people = real ? MEMBERS : [MEMBERS.find((m) => m.id === "robertohijo"), { id: "gaspar", name: "Gaspar (prueba)", email: "" }];

// sin l/1/o/0 para que no se confundan al copiarlas del correo
const ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";
const password = () => Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");

// sorteo: permutación aleatoria sin que nadie se toque a sí mismo
function derangement(ids) {
  for (;;) {
    const p = [...ids];
    for (let i = p.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [p[i], p[j]] = [p[j], p[i]];
    }
    if (p.every((x, i) => x !== ids[i])) return p;
  }
}

const ids = people.map((m) => m.id);
const targets = real ? derangement(ids) : [...ids].reverse();

const family = { sessionKey: randomBytes(32).toString("hex"), test: !real, members: {} };
const lines = [];
people.forEach((m, i) => {
  const pw = password();
  const salt = randomBytes(16).toString("hex");
  const hash = pbkdf2Sync(pw, Buffer.from(salt, "hex"), 100000, 32, "sha256").toString("hex");
  family.members[m.id] = { name: m.name, email: m.email, salt, hash, target: targets[i] };
  lines.push(`${m.name.padEnd(14)} usuario: ${m.name.padEnd(14)} contraseña: ${pw}   ${m.email}`);
});

mkdirSync("privado", { recursive: true });
writeFileSync(`privado/contraseñas-${real ? "real" : "prueba"}.txt`, lines.join("\n") + "\n");
const secret = JSON.stringify(family);

if (args.has("--stdout")) {
  process.stdout.write(secret);
  console.error(`Contraseñas guardadas en privado/contraseñas-${real ? "real" : "prueba"}.txt`);
} else {
  writeFileSync("worker/.dev.vars", `FAMILY_JSON='${secret}'\nALLOWED_ORIGIN="*"\n`);
  console.log(lines.join("\n"));
  console.log("\nSecreto local escrito en worker/.dev.vars");
}
