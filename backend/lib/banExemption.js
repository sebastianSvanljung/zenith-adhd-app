// Marks a route as one a banned account may still use.
//
// requireAuth turns every banned account away with a 403, so a suspended player
// cannot keep playing by calling the API directly. A few things must stay
// reachable even then, the clearest being deleting your own account. Putting this
// before requireAuth on such a route is how it opts out.
//
// It only sets a flag on the request object on the server; nothing a client sends
// can set it.
const allowBannedAccounts = (req, res, next) => {
  req.allowBanned = true;
  next();
};

module.exports = { allowBannedAccounts };
