const { Op } = require('sequelize');
const sequelize = require('../Config/db');
const Menu = require('../Models/Menu');
const Role = require('../Models/Role');
const RoleMenuPermission = require('../Models/RoleMenuPermission');
const {
    parseBooleanFlag,
    resolveEffectiveRoleId,
    getRolePermissionContext,
    computeRolePermissionSummary
} = require('../Utils/permissionUtils');

const MENU_ORDER = [
    ['menuOrder', 'ASC'],
    ['id', 'ASC']
];

const formatRoleMenus = (menus, permittedMenuIds) => {
    return menus.map((menu) => {
        const plain = typeof menu.toJSON === 'function' ? menu.toJSON() : { ...menu };
        const menuId = Number(plain.id);
        return {
            menuId,
            menuType: plain.menuType,
            parentId:
                plain.parentId !== null && plain.parentId !== undefined
                    ? Number(plain.parentId)
                    : null,
            menuName: plain.menuName,
            menuRouting: plain.menuRouting,
            menuIcon: plain.menuIcon,
            menuOrder: plain.menuOrder,
            status: plain.status,
            isPermitted: permittedMenuIds.has(menuId)
        };
    });
};

const extractRequestedMenuIds = (body) => {
    if (Array.isArray(body?.menuIds)) {
        return {
            ok: true,
            rawIds: body.menuIds.map((id) => Number(id))
        };
    }

    if (Array.isArray(body?.permissions)) {
        const ids = [];
        for (const entry of body.permissions) {
            if (typeof entry === 'number' || typeof entry === 'string') {
                ids.push(Number(entry));
                continue;
            }
            if (entry && typeof entry === 'object') {
                const allowed =
                    entry.isPermitted !== undefined
                        ? parseBooleanFlag(entry.isPermitted, false)
                        : parseBooleanFlag(entry.canView, true);
                if (allowed) {
                    ids.push(Number(entry.menuId));
                }
            }
        }
        return { ok: true, rawIds: ids };
    }

    return { ok: false, rawIds: [] };
};

const normalizePermittedMenuSet = (menus, requestedIds) => {
    const menuById = new Map(menus.map((m) => [Number(m.id), m]));
    const permittedSet = new Set();

    for (const id of requestedIds) {
        if (menuById.has(id)) {
            permittedSet.add(id);
        }
    }

    // Ensure every permitted child's parent chain is also permitted
    for (const menuId of [...permittedSet]) {
        const visited = new Set([menuId]);
        let currentParentId = menuById.get(menuId)?.parentId;

        while (currentParentId !== null && currentParentId !== undefined) {
            const parentIdNum = Number(currentParentId);
            if (visited.has(parentIdNum) || !menuById.has(parentIdNum)) {
                break;
            }
            visited.add(parentIdNum);
            permittedSet.add(parentIdNum);
            currentParentId = menuById.get(parentIdNum)?.parentId;
        }
    }

    return permittedSet;
};

const getPermissionsByRole = async (req, res) => {
    try {
        const roleId = Number(req.params.roleId);
        if (!Number.isInteger(roleId) || roleId <= 0) {
            return res.status(400).json({
                status: 'error',
                message: 'Invalid role ID.'
            });
        }

        const role = await Role.findOne({
            where: { id: roleId, deletedFlag: 0 }
        });
        if (!role) {
            return res.status(404).json({
                status: 'error',
                message: 'Role not found.'
            });
        }

        const [menus, activeRows, totalRoleRows] = await Promise.all([
            Menu.findAll({
                where: { deletedFlag: 0 },
                order: MENU_ORDER
            }),
            RoleMenuPermission.findAll({
                where: { roleId, deletedFlag: 0 },
                attributes: ['menuId']
            }),
            RoleMenuPermission.count({ where: { roleId } })
        ]);

        const permittedMenuIds = new Set(activeRows.map((row) => Number(row.menuId)));
        const formattedMenus = formatRoleMenus(menus, permittedMenuIds);
        const summary = computeRolePermissionSummary(menus, permittedMenuIds);

        return res.status(200).json({
            status: 'success',
            message: 'Role permissions fetched successfully',
            data: {
                role,
                isConfigured: totalRoleRows > 0,
                permittedMenuIds: Array.from(permittedMenuIds),
                menus: formattedMenus,
                summary
            }
        });
    } catch (error) {
        return res.status(500).json({
            status: 'error',
            message: 'Failed to fetch role permissions',
            error: error.message
        });
    }
};

const saveRolePermissions = async (req, res) => {
    const transaction = await sequelize.transaction();
    try {
        const rawRoleId = req.params.roleId ?? req.body?.roleId;
        const roleId = Number(rawRoleId);
        if (!Number.isInteger(roleId) || roleId <= 0) {
            await transaction.rollback();
            return res.status(400).json({
                status: 'error',
                message: 'Valid roleId is required.'
            });
        }

        const role = await Role.findOne({
            where: { id: roleId, deletedFlag: 0 },
            transaction
        });
        if (!role) {
            await transaction.rollback();
            return res.status(404).json({
                status: 'error',
                message: 'Role not found.'
            });
        }

        const extracted = extractRequestedMenuIds(req.body);
        if (!extracted.ok) {
            await transaction.rollback();
            return res.status(400).json({
                status: 'error',
                message: 'menuIds array is required.'
            });
        }

        const menus = await Menu.findAll({
            where: { deletedFlag: 0 },
            order: MENU_ORDER,
            transaction
        });

        const validMenuIds = new Set(menus.map((m) => Number(m.id)));
        for (const menuId of extracted.rawIds) {
            if (!Number.isInteger(menuId) || !validMenuIds.has(menuId)) {
                await transaction.rollback();
                return res.status(400).json({
                    status: 'error',
                    message: `Invalid or non-existent menuId: ${menuId}`
                });
            }
        }

        const permittedSet = normalizePermittedMenuSet(menus, extracted.rawIds);

        const existingRows = await RoleMenuPermission.findAll({
            where: { roleId },
            transaction
        });
        const existingByMenuId = new Map(existingRows.map((row) => [Number(row.menuId), row]));

        // Soft-delete any previously permitted menus that were unchecked
        for (const existing of existingRows) {
            const menuId = Number(existing.menuId);
            if (!permittedSet.has(menuId) && existing.deletedFlag === 0) {
                await existing.update({ deletedFlag: 1 }, { transaction });
            }
        }

        // Restore or create rows ONLY for permitted menus
        const toCreate = [];
        for (const menuId of permittedSet) {
            const existing = existingByMenuId.get(menuId);
            if (existing) {
                if (existing.deletedFlag !== 0) {
                    await existing.update({ deletedFlag: 0 }, { transaction });
                }
            } else {
                toCreate.push({
                    roleId,
                    menuId,
                    deletedFlag: 0
                });
            }
        }

        if (toCreate.length > 0) {
            await RoleMenuPermission.bulkCreate(toCreate, { transaction });
        }

        await transaction.commit();

        return res.status(200).json({
            status: 'success',
            message: `Permissions updated for role "${role.roleName}"`,
            data: {
                role,
                isConfigured: true,
                permittedMenuIds: Array.from(permittedSet),
                menus: formatRoleMenus(menus, permittedSet),
                summary: computeRolePermissionSummary(menus, permittedSet)
            }
        });
    } catch (error) {
        await transaction.rollback();
        return res.status(500).json({
            status: 'error',
            message: 'Failed to save role permissions',
            error: error.message
        });
    }
};

const getRolePermissionOverview = async (req, res) => {
    try {
        const roleWhere = { deletedFlag: 0 };

        if (req.query.roleId !== undefined && req.query.roleId !== '') {
            const parsedRoleId = Number(req.query.roleId);
            if (Number.isInteger(parsedRoleId) && parsedRoleId > 0) {
                roleWhere.id = parsedRoleId;
            }
        }

        if (req.query.isActive !== undefined && req.query.isActive !== '') {
            roleWhere.isActive = parseBooleanFlag(req.query.isActive, true);
        }

        const [roles, menus, allPermissions] = await Promise.all([
            Role.findAll({
                where: roleWhere,
                order: [['id', 'ASC']]
            }),
            Menu.findAll({
                where: { deletedFlag: 0 },
                order: MENU_ORDER
            }),
            RoleMenuPermission.findAll({
                attributes: ['roleId', 'menuId', 'deletedFlag']
            })
        ]);

        const activeMenuSetByRole = new Map();
        const configuredRoleIds = new Set();

        for (const perm of allPermissions) {
            const rId = Number(perm.roleId);
            configuredRoleIds.add(rId);
            if (perm.deletedFlag === 0) {
                if (!activeMenuSetByRole.has(rId)) {
                    activeMenuSetByRole.set(rId, new Set());
                }
                activeMenuSetByRole.get(rId).add(Number(perm.menuId));
            }
        }

        const searchTerm =
            typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
        const configuredFilter =
            typeof req.query.configured === 'string' ? req.query.configured.trim() : '';

        let entries = roles.map((role) => {
            const rId = Number(role.id);
            const permittedSet = activeMenuSetByRole.get(rId) ?? new Set();
            return {
                role,
                isConfigured: configuredRoleIds.has(rId),
                summary: computeRolePermissionSummary(menus, permittedSet),
                permissions: formatRoleMenus(menus, permittedSet)
            };
        });

        if (configuredFilter === 'configured') {
            entries = entries.filter((entry) => entry.isConfigured);
        } else if (configuredFilter === 'unconfigured') {
            entries = entries.filter((entry) => !entry.isConfigured);
        }

        if (searchTerm) {
            entries = entries.filter((entry) => {
                if (entry.role.roleName.toLowerCase().includes(searchTerm)) {
                    return true;
                }
                return entry.permissions.some(
                    (perm) =>
                        perm.isPermitted &&
                        (perm.menuName.toLowerCase().includes(searchTerm) ||
                            (perm.menuRouting && perm.menuRouting.toLowerCase().includes(searchTerm)))
                );
            });
        }

        return res.status(200).json({
            status: 'success',
            message: 'Role permission overview fetched successfully',
            data: {
                roles: entries,
                menus
            }
        });
    } catch (error) {
        return res.status(500).json({
            status: 'error',
            message: 'Failed to fetch role permission overview',
            error: error.message
        });
    }
};

const copyRolePermissions = async (req, res) => {
    const transaction = await sequelize.transaction();
    try {
        const sourceRoleId = Number(req.body?.sourceRoleId);
        const targetRoleId = Number(req.body?.targetRoleId);

        if (
            !Number.isInteger(sourceRoleId) ||
            sourceRoleId <= 0 ||
            !Number.isInteger(targetRoleId) ||
            targetRoleId <= 0
        ) {
            await transaction.rollback();
            return res.status(400).json({
                status: 'error',
                message: 'Valid sourceRoleId and targetRoleId are required.'
            });
        }

        if (sourceRoleId === targetRoleId) {
            await transaction.rollback();
            return res.status(400).json({
                status: 'error',
                message: 'Source and target roles must be different.'
            });
        }

        const [sourceRole, targetRole] = await Promise.all([
            Role.findOne({ where: { id: sourceRoleId, deletedFlag: 0 }, transaction }),
            Role.findOne({ where: { id: targetRoleId, deletedFlag: 0 }, transaction })
        ]);

        if (!sourceRole || !targetRole) {
            await transaction.rollback();
            return res.status(404).json({
                status: 'error',
                message: 'Source or target role not found.'
            });
        }

        const [menus, sourceRows, targetRows] = await Promise.all([
            Menu.findAll({ where: { deletedFlag: 0 }, order: MENU_ORDER, transaction }),
            RoleMenuPermission.findAll({
                where: { roleId: sourceRoleId, deletedFlag: 0 },
                attributes: ['menuId'],
                transaction
            }),
            RoleMenuPermission.findAll({ where: { roleId: targetRoleId }, transaction })
        ]);

        const sourceSet = new Set(sourceRows.map((row) => Number(row.menuId)));
        const targetByMenuId = new Map(targetRows.map((row) => [Number(row.menuId), row]));

        for (const existing of targetRows) {
            if (!sourceSet.has(Number(existing.menuId)) && existing.deletedFlag === 0) {
                await existing.update({ deletedFlag: 1 }, { transaction });
            }
        }

        const toCreate = [];
        for (const menuId of sourceSet) {
            const existingTarget = targetByMenuId.get(menuId);
            if (existingTarget) {
                if (existingTarget.deletedFlag !== 0) {
                    await existingTarget.update({ deletedFlag: 0 }, { transaction });
                }
            } else {
                toCreate.push({
                    roleId: targetRoleId,
                    menuId,
                    deletedFlag: 0
                });
            }
        }

        if (toCreate.length > 0) {
            await RoleMenuPermission.bulkCreate(toCreate, { transaction });
        }

        await transaction.commit();

        return res.status(200).json({
            status: 'success',
            message: `Copied permissions from "${sourceRole.roleName}" to "${targetRole.roleName}"`,
            data: {
                role: targetRole,
                isConfigured: true,
                permittedMenuIds: Array.from(sourceSet),
                menus: formatRoleMenus(menus, sourceSet),
                summary: computeRolePermissionSummary(menus, sourceSet)
            }
        });
    } catch (error) {
        await transaction.rollback();
        return res.status(500).json({
            status: 'error',
            message: 'Failed to copy role permissions',
            error: error.message
        });
    }
};

const resetRolePermissions = async (req, res) => {
    try {
        const roleId = Number(req.params.roleId);
        if (!Number.isInteger(roleId) || roleId <= 0) {
            return res.status(400).json({
                status: 'error',
                message: 'Invalid role ID.'
            });
        }

        const role = await Role.findOne({
            where: { id: roleId, deletedFlag: 0 }
        });
        if (!role) {
            return res.status(404).json({
                status: 'error',
                message: 'Role not found.'
            });
        }

        await RoleMenuPermission.update(
            { deletedFlag: 1 },
            { where: { roleId, deletedFlag: 0 } }
        );

        return res.status(200).json({
            status: 'success',
            message: `Cleared all menu permissions for "${role.roleName}"`,
            data: { roleId }
        });
    } catch (error) {
        return res.status(500).json({
            status: 'error',
            message: 'Failed to reset role permissions',
            error: error.message
        });
    }
};

const revokeSingleMenuPermission = async (req, res) => {
    const transaction = await sequelize.transaction();
    try {
        const roleId = Number(req.params.roleId);
        const menuId = Number(req.params.menuId);
        if (!Number.isInteger(roleId) || roleId <= 0 || !Number.isInteger(menuId) || menuId <= 0) {
            await transaction.rollback();
            return res.status(400).json({
                status: 'error',
                message: 'Valid roleId and menuId are required.'
            });
        }

        const allMenus = await Menu.findAll({
            where: { deletedFlag: 0 },
            attributes: ['id', 'parentId'],
            transaction
        });

        const idsToRevoke = [menuId];
        const queue = [menuId];
        while (queue.length > 0) {
            const current = queue.shift();
            for (const item of allMenus) {
                if (Number(item.parentId) === current && !idsToRevoke.includes(Number(item.id))) {
                    idsToRevoke.push(Number(item.id));
                    queue.push(Number(item.id));
                }
            }
        }

        await RoleMenuPermission.update(
            { deletedFlag: 1 },
            {
                where: {
                    roleId,
                    menuId: { [Op.in]: idsToRevoke },
                    deletedFlag: 0
                },
                transaction
            }
        );

        await transaction.commit();

        return res.status(200).json({
            status: 'success',
            message:
                idsToRevoke.length > 1
                    ? `Revoked permission for menu and ${idsToRevoke.length - 1} child item(s)`
                    : 'Menu permission revoked successfully',
            data: { roleId, revokedMenuIds: idsToRevoke }
        });
    } catch (error) {
        await transaction.rollback();
        return res.status(500).json({
            status: 'error',
            message: 'Failed to revoke menu permission',
            error: error.message
        });
    }
};

const getMyPermissions = async (req, res) => {
    try {
        const roleId = await resolveEffectiveRoleId(req.user);
        const context = await getRolePermissionContext(roleId);

        return res.status(200).json({
            status: 'success',
            data: {
                roleId: context.role ? Number(context.role.id) : roleId,
                roleName: context.role ? context.role.roleName : null,
                restricted: context.restricted,
                isConfigured: context.isConfigured,
                permittedMenuIds: context.permittedMenuIds
                    ? Array.from(context.permittedMenuIds)
                    : null
            }
        });
    } catch (error) {
        return res.status(500).json({
            status: 'error',
            message: 'Failed to resolve user permissions',
            error: error.message
        });
    }
};

module.exports = {
    getPermissionsByRole,
    saveRolePermissions,
    getRolePermissionOverview,
    copyRolePermissions,
    resetRolePermissions,
    revokeSingleMenuPermission,
    getMyPermissions
};
