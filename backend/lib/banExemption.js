
const allowBannedAccounts = (req, res, next) => {
  req.allowBanned = true;
  next();
};

module.exports = { allowBannedAccounts };
