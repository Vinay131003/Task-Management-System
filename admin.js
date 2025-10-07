const db = require("./db");
const { hashPassword } = require("./session");

async function createAdmin() {
  const name = "admin";
  const email = "admin@gmail.com";
  const plain = "123";
  const role = "admin";
  const hashed = await hashPassword(plain);
  await db.execute(
    "INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)",
    [name, email, hashed, role]
  );
  console.log("Admin created: email=" + email + " password=" + plain);
  process.exit(0);
}

createAdmin().catch((err) => {
  console.error(err);
  process.exit(1);
});
