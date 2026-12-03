const { Op } = require('sequelize');
const Menu = require('../Models/Menu');
const {
    resolveEffectiveRoleId,
    getRolePermissionContext
} = require('../Utils/permissionUtils');

const requireMenuPermission = (routeCandidates) => {
    return async (req, res, next) => {
        try {
            if (!req.user) {
                return res.status(401).json({
                    status: 'error',
                    message: 'Access denied. Authentication required.'
                });
            }

            const roleId = await resolveEffectiveRoleId(req.user);
            const context = await getRolePermissionContext(roleId);

            if (!context.restricted) {
                return next();
            }

            if (
                context.inactiveOrMissing ||
                !context.permittedMenuIds ||
                context.permittedMenuIds.size === 0
            ) {
                return res.status(403).json({
                    status: 'error',
                    message: 'Access denied. Your role does not have permission to access this menu.'
                });
            }

            const matchingMenus = await Menu.findAll({
                where: {
                    deletedFlag: 0,
                    status: 1,
                    menuRouting: { [Op.in]: routeCandidates }
                },
                attributes: ['id']
            });

            const hasAccess = matchingMenus.some((menu) =>
                context.permittedMenuIds.has(Number(menu.id))
            );

            if (!hasAccess) {
                return res.status(403).json({
                    status: 'error',
                    message: 'Access denied. You do not have permission for this menu.'
                });
            }

            return next();
        } catch (error) {
            return res.status(500).json({
                status: 'error',
                message: 'Failed to verify role permissions',
                error: error.message
            });
        }
    };
};

module.exports = {
    requireMenuPermission
};
