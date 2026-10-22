/**
 * Role guard middleware
 * @param {string[]} allowedRoles - Array of allowed roles: 'admin_manager', 'leader', 'hr', 'employee'
 * @returns Express middleware function
 */
const checkRole = (allowedRoles = []) => {
  return (req, res, next) => {
    if (!req.user || !req.user.role) {
      return res.status(401).json({
        success: false,
        message: 'Unauthorized: Authentication required'
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Forbidden: Role '${req.user.role}' is not authorized to perform this action`
      });
    }

    next();
  };
};

module.exports = checkRole;
