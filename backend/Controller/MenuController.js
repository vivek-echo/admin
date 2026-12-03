const { Op } = require('sequelize');
const sequelize = require('../Config/db');
const Menu = require('../Models/Menu');
const Role = require('../Models/Role');
const RoleMenuPermission = require('../Models/RoleMenuPermission');
const {
    isAdminRoleName,
    resolveEffectiveRoleId,
    getMenuTreeForRole
} = require('../Utils/permissionUtils');

const MENU_TYPES = {
    MAIN_MENU: 1,
    SUB_MENU: 2,
    TABS: 3,
    TAKE_ACTION: 4
};

const VALID_MENU_TYPES = Object.values(MENU_TYPES);

const ALLOWED_PARENT_TYPES = {
    [MENU_TYPES.MAIN_MENU]: [],
    [MENU_TYPES.SUB_MENU]: [MENU_TYPES.MAIN_MENU],
    [MENU_TYPES.TABS]: [MENU_TYPES.MAIN_MENU, MENU_TYPES.SUB_MENU],
    [MENU_TYPES.TAKE_ACTION]: [MENU_TYPES.MAIN_MENU, MENU_TYPES.SUB_MENU, MENU_TYPES.TABS]
};

const MENU_TYPE_LABELS = {
    [MENU_TYPES.MAIN_MENU]: 'Main Menu',
    [MENU_TYPES.SUB_MENU]: 'Sub-Menu',
    [MENU_TYPES.TABS]: 'Tabs',
    [MENU_TYPES.TAKE_ACTION]: 'Take-Action'
};

const normalizeOptionalString = (value) => {
    if (typeof value !== 'string') {
        return null;
    }
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
};

const normalizeIcon = (value) => {
    const trimmed = normalizeOptionalString(value);
    if (!trimmed) {
        return null;
    }
    if (trimmed.startsWith('mdi-')) {
        return `mdi ${trimmed}`;
    }
    if (trimmed.startsWith('fa-')) {
        return `fa ${trimmed}`;
    }
    return trimmed;
};

const isDescendant = async (candidateParentId, nodeId) => {
    let currentId = candidateParentId;
    const visited = new Set();

    while (currentId !== null && currentId !== undefined) {
        if (currentId === nodeId) {
            return true;
        }
        if (visited.has(currentId)) {
            return true;
        }
        visited.add(currentId);
        const parentRecord = await Menu.findOne({
            where: { id: currentId, deletedFlag: 0 },
            attributes: ['id', 'parentId']
        });
        if (!parentRecord) {
            break;
        }
        currentId = parentRecord.parentId ? Number(parentRecord.parentId) : null;
    }

    return false;
};

const validateMenuPayload = async (body, existingMenu = null) => {
    const rawType = Number(body?.menuType);
    if (!Number.isInteger(rawType) || !VALID_MENU_TYPES.includes(rawType)) {
        return { error: 'Menu Type must be 1 (Main Menu), 2 (Sub-Menu), 3 (Tabs), or 4 (Take-Action).' };
    }

    const menuName = typeof body?.menuName === 'string' ? body.menuName.trim() : '';
    if (!menuName) {
        return { error: 'Menu Name is required.' };
    }
    if (menuName.length > 150) {
        return { error: 'Menu Name must be 150 characters or fewer.' };
    }

    const menuRouting = normalizeOptionalString(body?.menuRouting);
    if (menuRouting && menuRouting.length > 255) {
        return { error: 'Menu Routing must be 255 characters or fewer.' };
    }
    if ((rawType === MENU_TYPES.SUB_MENU || rawType === MENU_TYPES.TABS) && !menuRouting) {
        return { error: `Menu Routing is required for ${MENU_TYPE_LABELS[rawType]}.` };
    }

    const menuIcon = normalizeIcon(body?.menuIcon);
    if (menuIcon && menuIcon.length > 100) {
        return { error: 'Menu Icon must be 100 characters or fewer.' };
    }

    const rawOrder = body?.menuOrder === undefined || body?.menuOrder === null || body?.menuOrder === ''
        ? 0
        : Number(body.menuOrder);
    if (!Number.isInteger(rawOrder) || rawOrder < 0) {
        return { error: 'Menu Order must be a non-negative integer.' };
    }

    const rawStatus = body?.status === undefined || body?.status === null ? 1 : Number(body.status);
    if (rawStatus !== 0 && rawStatus !== 1) {
        return { error: 'Status must be 0 (Inactive) or 1 (Active).' };
    }

    let parentId = null;
    if (rawType !== MENU_TYPES.MAIN_MENU) {
        const parsedParent = Number(body?.parentId);
        if (!Number.isInteger(parsedParent) || parsedParent <= 0) {
            return { error: `Please select a valid parent menu for ${MENU_TYPE_LABELS[rawType]}.` };
        }

        if (existingMenu && parsedParent === Number(existingMenu.id)) {
            return { error: 'A menu item cannot be its own parent.' };
        }

        const parentRecord = await Menu.findOne({
            where: { id: parsedParent, deletedFlag: 0 }
        });

        if (!parentRecord) {
            return { error: 'Selected parent menu does not exist.' };
        }

        const allowedTypes = ALLOWED_PARENT_TYPES[rawType];
        if (!allowedTypes.includes(parentRecord.menuType)) {
            const allowedLabels = allowedTypes.map((type) => MENU_TYPE_LABELS[type]).join(', ');
            return {
                error: `${MENU_TYPE_LABELS[rawType]} can only belong to: ${allowedLabels}.`
            };
        }

        if (existingMenu && (await isDescendant(parsedParent, Number(existingMenu.id)))) {
            return { error: 'Invalid hierarchy: cannot assign a descendant as parent.' };
        }

        parentId = parsedParent;
    }

    if (existingMenu) {
        const children = await Menu.findAll({
            where: { parentId: existingMenu.id, deletedFlag: 0 },
            attributes: ['id', 'menuType']
        });

        const invalidChild = children.find(
            (child) => !ALLOWED_PARENT_TYPES[child.menuType].includes(rawType)
        );
        if (invalidChild) {
            return {
                error: `Cannot change type to ${MENU_TYPE_LABELS[rawType]} while child ${MENU_TYPE_LABELS[invalidChild.menuType]} items exist.`
            };
        }
    }

    return {
        data: {
            menuType: rawType,
            parentId,
            menuName,
            menuRouting,
            menuIcon,
            menuOrder: rawOrder,
            status: rawStatus
        }
    };
};

const createMenu = async (req, res) => {
    try {
        const validation = await validateMenuPayload(req.body);
        if (validation.error) {
            return res.status(400).json({
                status: 'error',
                message: validation.error
            });
        }

        const created = await Menu.create({
            ...validation.data,
            deletedFlag: 0
        });

        const adminRoles = await Role.findAll({
            where: { deletedFlag: 0, isActive: true }
        });
        const configuredAdminEntries = [];
        for (const role of adminRoles) {
            if (!isAdminRoleName(role.roleName)) {
                continue;
            }
            const hasRows = await RoleMenuPermission.count({
                where: { roleId: role.id, deletedFlag: 0 }
            });
            if (hasRows > 0) {
                configuredAdminEntries.push({
                    roleId: role.id,
                    menuId: created.id,
                    deletedFlag: 0
                });
            }
        }
        if (configuredAdminEntries.length > 0) {
            await RoleMenuPermission.bulkCreate(configuredAdminEntries);
        }

        const fullRecord = await Menu.findByPk(created.id, {
            include: [
                {
                    model: Menu,
                    as: 'parent',
                    attributes: ['id', 'menuName', 'menuType', 'menuRouting'],
                    required: false
                }
            ]
        });

        return res.status(201).json({
            status: 'success',
            message: `${MENU_TYPE_LABELS[created.menuType]} created successfully`,
            data: fullRecord
        });
    } catch (error) {
        return res.status(500).json({
            status: 'error',
            message: 'Failed to create menu',
            error: error.message
        });
    }
};

const getMenuList = async (req, res) => {
    try {
        const where = { deletedFlag: 0 };

        if (req.query.menuType !== undefined && req.query.menuType !== '') {
            const parsedType = Number(req.query.menuType);
            if (VALID_MENU_TYPES.includes(parsedType)) {
                where.menuType = parsedType;
            }
        }

        if (req.query.parentId !== undefined && req.query.parentId !== '') {
            const parsedParentId = Number(req.query.parentId);
            if (Number.isInteger(parsedParentId) && parsedParentId > 0) {
                where.parentId = parsedParentId;
            }
        }

        if (req.query.status !== undefined && req.query.status !== '') {
            const parsedStatus = Number(req.query.status);
            if (parsedStatus === 0 || parsedStatus === 1) {
                where.status = parsedStatus;
            }
        }

        if (typeof req.query.search === 'string' && req.query.search.trim().length > 0) {
            const term = `%${req.query.search.trim()}%`;
            where[Op.or] = [
                { menuName: { [Op.like]: term } },
                { menuRouting: { [Op.like]: term } },
                { menuIcon: { [Op.like]: term } }
            ];
        }

        const menus = await Menu.findAll({
            where,
            include: [
                {
                    model: Menu,
                    as: 'parent',
                    attributes: ['id', 'menuName', 'menuType', 'menuRouting'],
                    required: false
                }
            ],
            order: [
                ['menuOrder', 'ASC'],
                ['id', 'ASC']
            ]
        });

        return res.status(200).json({
            status: 'success',
            message: 'Menus fetched successfully',
            data: menus
        });
    } catch (error) {
        return res.status(500).json({
            status: 'error',
            message: 'Failed to fetch menus',
            error: error.message
        });
    }
};

const getMenuTree = async (req, res) => {
    try {
        const roleId = await resolveEffectiveRoleId(req.user);
        const { menus } = await getMenuTreeForRole(roleId);

        return res.status(200).json({
            status: 'success',
            message: 'Menu tree fetched successfully',
            data: menus
        });
    } catch (error) {
        return res.status(500).json({
            status: 'error',
            message: 'Failed to fetch menu tree',
            error: error.message
        });
    }
};

const getMenuById = async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                status: 'error',
                message: 'Invalid menu ID.'
            });
        }

        const menu = await Menu.findOne({
            where: { id, deletedFlag: 0 },
            include: [
                {
                    model: Menu,
                    as: 'parent',
                    attributes: ['id', 'menuName', 'menuType', 'menuRouting'],
                    required: false
                }
            ]
        });

        if (!menu) {
            return res.status(404).json({
                status: 'error',
                message: 'Menu not found.'
            });
        }

        return res.status(200).json({
            status: 'success',
            data: menu
        });
    } catch (error) {
        return res.status(500).json({
            status: 'error',
            message: 'Failed to fetch menu',
            error: error.message
        });
    }
};

const updateMenu = async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                status: 'error',
                message: 'Invalid menu ID.'
            });
        }

        const existing = await Menu.findOne({
            where: { id, deletedFlag: 0 }
        });
        if (!existing) {
            return res.status(404).json({
                status: 'error',
                message: 'Menu not found.'
            });
        }

        const validation = await validateMenuPayload(req.body, existing);
        if (validation.error) {
            return res.status(400).json({
                status: 'error',
                message: validation.error
            });
        }

        await existing.update(validation.data);

        const updatedRecord = await Menu.findByPk(existing.id, {
            include: [
                {
                    model: Menu,
                    as: 'parent',
                    attributes: ['id', 'menuName', 'menuType', 'menuRouting'],
                    required: false
                }
            ]
        });

        return res.status(200).json({
            status: 'success',
            message: `${MENU_TYPE_LABELS[updatedRecord.menuType]} updated successfully`,
            data: updatedRecord
        });
    } catch (error) {
        return res.status(500).json({
            status: 'error',
            message: 'Failed to update menu',
            error: error.message
        });
    }
};

const updateMenuStatus = async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                status: 'error',
                message: 'Invalid menu ID.'
            });
        }

        const menu = await Menu.findOne({
            where: { id, deletedFlag: 0 }
        });
        if (!menu) {
            return res.status(404).json({
                status: 'error',
                message: 'Menu not found.'
            });
        }

        const nextStatus = req.body?.status === undefined
            ? (menu.status === 1 ? 0 : 1)
            : Number(req.body.status);

        if (nextStatus !== 0 && nextStatus !== 1) {
            return res.status(400).json({
                status: 'error',
                message: 'Status must be 0 or 1.'
            });
        }

        await menu.update({ status: nextStatus });

        return res.status(200).json({
            status: 'success',
            message: `Menu marked as ${nextStatus === 1 ? 'Active' : 'Inactive'}`,
            data: menu
        });
    } catch (error) {
        return res.status(500).json({
            status: 'error',
            message: 'Failed to update menu status',
            error: error.message
        });
    }
};

const deleteMenu = async (req, res) => {
    const transaction = await sequelize.transaction();
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            await transaction.rollback();
            return res.status(400).json({
                status: 'error',
                message: 'Invalid menu ID.'
            });
        }

        const target = await Menu.findOne({
            where: { id, deletedFlag: 0 },
            transaction
        });

        if (!target) {
            await transaction.rollback();
            return res.status(404).json({
                status: 'error',
                message: 'Menu not found.'
            });
        }

        const idsToDelete = [Number(target.id)];
        const queue = [Number(target.id)];

        while (queue.length > 0) {
            const currentId = queue.shift();
            const children = await Menu.findAll({
                where: { parentId: currentId, deletedFlag: 0 },
                attributes: ['id'],
                transaction
            });
            for (const child of children) {
                const childId = Number(child.id);
                if (!idsToDelete.includes(childId)) {
                    idsToDelete.push(childId);
                    queue.push(childId);
                }
            }
        }

        await Menu.update(
            { deletedFlag: 1 },
            {
                where: { id: { [Op.in]: idsToDelete } },
                transaction
            }
        );

        await RoleMenuPermission.update(
            { deletedFlag: 1 },
            {
                where: { menuId: { [Op.in]: idsToDelete } },
                transaction
            }
        );

        await transaction.commit();

        return res.status(200).json({
            status: 'success',
            message: idsToDelete.length > 1
                ? `Menu and ${idsToDelete.length - 1} child item(s) deleted successfully`
                : 'Menu deleted successfully',
            data: { deletedIds: idsToDelete }
        });
    } catch (error) {
        await transaction.rollback();
        return res.status(500).json({
            status: 'error',
            message: 'Failed to delete menu',
            error: error.message
        });
    }
};

module.exports = {
    createMenu,
    getMenuList,
    getMenuTree,
    getMenuById,
    updateMenu,
    updateMenuStatus,
    deleteMenu
};
