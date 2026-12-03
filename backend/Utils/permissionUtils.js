const Menu = require('../Models/Menu');
const Role = require('../Models/Role');
const User = require('../Models/Users');
const RoleMenuPermission = require('../Models/RoleMenuPermission');

const MENU_TYPES = {
    MAIN_MENU: 1,
    SUB_MENU: 2,
    TABS: 3,
    TAKE_ACTION: 4
};

const ADMIN_ROLE_PATTERN = /^(super\s*)?admin(istrator)?$/i;

const isAdminRoleName = (roleName) => {
    return typeof roleName === 'string' && ADMIN_ROLE_PATTERN.test(roleName.trim());
};

const parseBooleanFlag = (value, defaultValue = false) => {
    if (value === undefined || value === null || value === '') {
        return defaultValue;
    }
    if (typeof value === 'boolean') {
        return value;
    }
    if (value === 1 || value === '1' || value === 'true') {
        return true;
    }
    if (value === 0 || value === '0' || value === 'false') {
        return false;
    }
    return defaultValue;
};

const resolveEffectiveRoleId = async (reqUser) => {
    if (!reqUser) {
        return null;
    }

    const rawUserId = Number(reqUser.id);
    if (Number.isInteger(rawUserId) && rawUserId > 0) {
        const userRecord = await User.findOne({
            where: { id: rawUserId, deletedFlag: 0 },
            attributes: ['id', 'role']
        });
        if (userRecord) {
            const dbRole = Number(userRecord.role);
            return Number.isInteger(dbRole) && dbRole > 0 ? dbRole : null;
        }
    }

    const tokenRole = Number(reqUser.role);
    return Number.isInteger(tokenRole) && tokenRole > 0 ? tokenRole : null;
};

const getRolePermissionContext = async (roleId) => {
    if (!roleId) {
        return {
            restricted: false,
            role: null,
            inactiveOrMissing: false,
            isConfigured: false,
            permittedMenuIds: null
        };
    }

    const role = await Role.findOne({
        where: { id: roleId, deletedFlag: 0 }
    });

    if (!role || !role.isActive) {
        return {
            restricted: true,
            role: role || null,
            inactiveOrMissing: true,
            isConfigured: true,
            permittedMenuIds: new Set()
        };
    }

    const activeRows = await RoleMenuPermission.findAll({
        where: { roleId, deletedFlag: 0 },
        attributes: ['menuId']
    });

    if (activeRows.length === 0) {
        const [roleHistoryCount, totalActiveCount] = await Promise.all([
            RoleMenuPermission.count({ where: { roleId } }),
            RoleMenuPermission.count({ where: { deletedFlag: 0 } })
        ]);

        if (roleHistoryCount === 0 && totalActiveCount === 0) {
            return {
                restricted: false,
                role,
                inactiveOrMissing: false,
                isConfigured: false,
                permittedMenuIds: null
            };
        }

        return {
            restricted: true,
            role,
            inactiveOrMissing: false,
            isConfigured: roleHistoryCount > 0,
            permittedMenuIds: new Set()
        };
    }

    return {
        restricted: true,
        role,
        inactiveOrMissing: false,
        isConfigured: true,
        permittedMenuIds: new Set(activeRows.map((row) => Number(row.menuId)))
    };
};

const buildMenuTree = (activeMenus, permittedMenuIds = null) => {
    const nodeMap = new Map();
    const plainItems = [];

    for (const item of activeMenus) {
        const plain = typeof item.toJSON === 'function' ? item.toJSON() : { ...item };
        const menuId = Number(plain.id);

        if (permittedMenuIds !== null && !permittedMenuIds.has(menuId)) {
            continue;
        }

        const node = {
            ...plain,
            subMenus: [],
            tabs: [],
            takeActions: []
        };
        nodeMap.set(menuId, node);
        plainItems.push(node);
    }

    const mainMenus = [];
    for (const node of plainItems) {
        if (node.menuType === MENU_TYPES.MAIN_MENU) {
            mainMenus.push(node);
            continue;
        }
        const parent = node.parentId ? nodeMap.get(Number(node.parentId)) : null;
        if (!parent) {
            continue;
        }
        if (node.menuType === MENU_TYPES.SUB_MENU) {
            parent.subMenus.push(node);
        } else if (node.menuType === MENU_TYPES.TABS) {
            parent.tabs.push(node);
        } else if (node.menuType === MENU_TYPES.TAKE_ACTION) {
            parent.takeActions.push(node);
        }
    }

    return mainMenus;
};

const computeRolePermissionSummary = (menus, permittedMenuIds) => {
    const summary = {
        totalMenus: menus.length,
        totalPermitted: 0,
        mainMenus: 0,
        subMenus: 0,
        tabs: 0,
        takeActions: 0
    };

    for (const menu of menus) {
        if (!permittedMenuIds.has(Number(menu.id))) {
            continue;
        }
        summary.totalPermitted += 1;
        if (menu.menuType === MENU_TYPES.MAIN_MENU) {
            summary.mainMenus += 1;
        } else if (menu.menuType === MENU_TYPES.SUB_MENU) {
            summary.subMenus += 1;
        } else if (menu.menuType === MENU_TYPES.TABS) {
            summary.tabs += 1;
        } else if (menu.menuType === MENU_TYPES.TAKE_ACTION) {
            summary.takeActions += 1;
        }
    }

    return summary;
};

const getMenuTreeForRole = async (roleId) => {
    const activeMenus = await Menu.findAll({
        where: { deletedFlag: 0, status: 1 },
        order: [
            ['menuOrder', 'ASC'],
            ['id', 'ASC']
        ]
    });

    const normalizedRoleId = Number(roleId);
    const validRoleId =
        Number.isInteger(normalizedRoleId) && normalizedRoleId > 0 ? normalizedRoleId : null;

    const context = await getRolePermissionContext(validRoleId);

    if (
        context.restricted &&
        (context.inactiveOrMissing ||
            !context.permittedMenuIds ||
            context.permittedMenuIds.size === 0)
    ) {
        return { menus: [], context };
    }

    const menus = buildMenuTree(
        activeMenus,
        context.restricted ? context.permittedMenuIds : null
    );
    return { menus, context };
};

module.exports = {
    MENU_TYPES,
    isAdminRoleName,
    parseBooleanFlag,
    resolveEffectiveRoleId,
    getRolePermissionContext,
    buildMenuTree,
    getMenuTreeForRole,
    computeRolePermissionSummary
};
