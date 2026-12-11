// Manage admin accounts from the server's command line. There is deliberately no way to
// become an admin from the website: whoever can run this already controls the server.
//
//   npm run admin -- list
//   npm run admin -- promote someone@example.com
//   npm run admin -- demote someone@example.com
//
// The account must already exist (sign up on the site first). Uses DB_FILE like the server.
const path = require("path");
const { open } = require("./db");

const [command, email] = process.argv.slice(2);
const db = open(process.env.DB_FILE || path.join(__dirname, "var", "atelier.db"));

function done(msg, code = 0) { console.log(msg); db.close(); process.exit(code); }

if (command === "list") {
  const admins = db.prepare("SELECT email, name FROM users WHERE role = 'admin' ORDER BY email").all();
  done(admins.length ? admins.map((a) => `${a.email}  (${a.name})`).join("\n") : "No admins yet.");
} else if ((command === "promote" || command === "demote") && email) {
  const role = command === "promote" ? "admin" : "customer";
  const r = db.prepare("UPDATE users SET role = ? WHERE email = ? COLLATE NOCASE").run(role, email.trim());
  if (r.changes !== 1) done(`No account found for ${email}. Sign up on the site first.`, 1);
  if (role === "customer") db.prepare("DELETE FROM sessions WHERE user_id = (SELECT id FROM users WHERE email = ? COLLATE NOCASE)").run(email.trim());
  done(role === "admin" ? `${email} is now an admin.` : `${email} is no longer an admin and has been signed out everywhere.`);
} else {
  done("Usage: npm run admin -- list | promote <email> | demote <email>", 1);
}
