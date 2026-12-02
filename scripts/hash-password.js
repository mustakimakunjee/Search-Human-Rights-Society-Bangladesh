// Usage: node scripts/hash-password.js "your password"
// Prints the value for the ADMIN_PASSWORD_HASH environment variable.
import { hashPassword } from "../api/_lib.js";
const pw = process.argv[2];
if (!pw) { console.error('Usage: node scripts/hash-password.js "your password"'); process.exit(1); }
console.log(hashPassword(pw));
