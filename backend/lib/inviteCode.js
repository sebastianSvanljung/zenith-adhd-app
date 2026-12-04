
const SAFE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 6;

function generateInviteCode() {
  let code = "";
  for (let index = 0; index < CODE_LENGTH; index++) {
    code += SAFE_CHARS[Math.floor(Math.random() * SAFE_CHARS.length)];
  }
  return code;
}

module.exports = { generateInviteCode };
