require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
const fs = require("fs");
const path = require("path");
const { Pool } = require("pg");

const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
let failed = 0;
const ok = (m) => console.log(`  PASS  ${m}`);
const bad = (m) => { console.log(`  FAIL  ${m}`); failed++; };
const check = (cond, m) => (cond ? ok(m) : bad(m));

(async () => {
  console.log("\n[1] Database connection");
  try { await pool.query("SELECT 1"); ok("DB connected"); }
  catch (e) { bad("DB connect nahi hua: " + e.message); process.exit(1); }

  console.log("\n[2] Tables");
  const need = ["users","roles","permissions","user_roles","role_permissions","password_resets","refresh_tokens"];
  const t = await pool.query("SELECT table_name FROM information_schema.tables WHERE table_schema='public'");
  const have = t.rows.map((r) => r.table_name);
  need.forEach((n) => check(have.includes(n), `table ${n}`));

  console.log("\n[3] Constraints");
  const uq = await pool.query(
    "SELECT 1 FROM pg_indexes WHERE tablename='users' AND indexdef ILIKE '%UNIQUE%' AND indexdef ILIKE '%email%'"
  );
  check(uq.rows.length > 0, "users.email UNIQUE");
  const fk = await pool.query(`
    SELECT table_name FROM information_schema.table_constraints
    WHERE constraint_type='FOREIGN KEY' AND table_name IN ('user_roles','role_permissions','password_resets','refresh_tokens')`);
  ["user_roles","role_permissions","password_resets","refresh_tokens"].forEach((n) =>
    check(fk.rows.some((r) => r.table_name === n), `foreign key on ${n}`));

  console.log("\n[4] Seed data");
  const roles = (await pool.query("SELECT name FROM roles")).rows.map((r) => r.name);
  ["Super Admin","Admin","Manager","Employee","User"].forEach((r) =>
    check(roles.includes(r), `role "${r}"`));
  const pc = (await pool.query("SELECT COUNT(*)::int c FROM permissions")).rows[0].c;
  check(pc > 0, `permissions seeded (${pc})`);
  const rpc = (await pool.query("SELECT COUNT(*)::int c FROM role_permissions")).rows[0].c;
  check(rpc > 0, `role_permissions mapped (${rpc})`);

  console.log("\n[5] Super Admin");
  const email = process.env.SUPER_ADMIN_EMAIL;
  check(!!email, "SUPER_ADMIN_EMAIL env me hai");
  const sa = await pool.query(`
    SELECT u.password_hash, u.status FROM users u
    JOIN user_roles ur ON ur.user_id=u.id JOIN roles r ON r.id=ur.role_id
    WHERE u.email=$1 AND r.name='Super Admin'`, [email]);
  check(sa.rows.length === 1, "Super Admin user + role link exists");
  if (sa.rows[0]) {
    check(sa.rows[0].status === "active", "status = active");
    check(/^\$(2[aby]|argon2)/.test(sa.rows[0].password_hash), "password hashed hai (plain text nahi)");
    check(sa.rows[0].password_hash !== process.env.SUPER_ADMIN_PASSWORD, "password plain text se alag hai");
  }

  console.log("\n[6] Repo hygiene");
  const root = path.join(__dirname, "..", "..");
  const gi = path.join(root, ".gitignore");
  check(fs.existsSync(gi) && /(^|\n)\.env(\n|$)/.test(fs.readFileSync(gi, "utf8")), ".env .gitignore me hai");
  check(fs.existsSync(path.join(__dirname, "..", ".env.example")), ".env.example exists");

  console.log(failed ? `\n${failed} check(s) FAIL hue\n` : "\nPhase 1 sab theek hai\n");
  await pool.end();
  process.exit(failed ? 1 : 0);
})();
