const { Op } = require('sequelize');
const sequelize = require('../Config/db');
const Menu = require('../Models/Menu');
const Role = require('../Models/Role');
const RoleMenuPermission = require('../Models/RoleMenuPermission');
const { isAdminRoleName } = require('./permissionUtils');

const seedDefaultMenus = async () => {
    const existingWelcomeMenus = await Menu.findAll({
        where: { menuRouting: '/application/welcome', deletedFlag: 0 },
        attributes: ['id']
    });
    if (existingWelcomeMenus.length > 0) {
        const welcomeIds = existingWelcomeMenus.map((m) => Number(m.id));
        await Menu.update(
            { deletedFlag: 1 },
            { where: { id: { [Op.in]: welcomeIds } } }
        );
        await RoleMenuPermission.update(
            { deletedFlag: 1 },
            { where: { menuId: { [Op.in]: welcomeIds } } }
        );
    }

    const existingCount = await Menu.count({ where: { deletedFlag: 0 } });
    if (existingCount === 0) {
        await Menu.create({
            menuType: 1,
            parentId: null,
            menuName: 'Dashboard',
            menuRouting: '/dashboard',
            menuIcon: 'mdi mdi-home',
            menuOrder: 1,
            status: 1,
            deletedFlag: 0
        });

        const menuManagement = await Menu.create({
            menuType: 1,
            parentId: null,
            menuName: 'Menu Management',
            menuRouting: '/application/menu',
            menuIcon: 'mdi mdi-menu',
            menuOrder: 2,
            status: 1,
            deletedFlag: 0
        });

        await Menu.bulkCreate([
            {
                menuType: 3,
                parentId: menuManagement.id,
                menuName: 'Add Menu',
                menuRouting: '/application/menu/add',
                menuIcon: 'mdi mdi-plus-box-outline',
                menuOrder: 1,
                status: 1,
                deletedFlag: 0
            },
            {
                menuType: 3,
                parentId: menuManagement.id,
                menuName: 'View Menus',
                menuRouting: '/application/menu/view',
                menuIcon: 'mdi mdi-view-list',
                menuOrder: 2,
                status: 1,
                deletedFlag: 0
            }
        ]);
    }

    const existingRoleMenu = await Menu.findOne({
        where: { menuRouting: '/application/role' }
    });

    if (!existingRoleMenu) {
        const roleManagement = await Menu.create({
            menuType: 1,
            parentId: null,
            menuName: 'Role Management',
            menuRouting: '/application/role',
            menuIcon: 'mdi mdi-shield-account',
            menuOrder: 3,
            status: 1,
            deletedFlag: 0
        });

        await Menu.bulkCreate([
            {
                menuType: 3,
                parentId: roleManagement.id,
                menuName: 'Add Role',
                menuRouting: '/application/role/add',
                menuIcon: 'mdi mdi-plus-box-outline',
                menuOrder: 1,
                status: 1,
                deletedFlag: 0
            },
            {
                menuType: 3,
                parentId: roleManagement.id,
                menuName: 'View Roles',
                menuRouting: '/application/role/view',
                menuIcon: 'mdi mdi-view-list',
                menuOrder: 2,
                status: 1,
                deletedFlag: 0
            }
        ]);
    }

    const existingPermissionMenu = await Menu.findOne({
        where: { menuRouting: '/application/permission', deletedFlag: 0 }
    });

    if (!existingPermissionMenu) {
        const permissionManagement = await Menu.create({
            menuType: 1,
            parentId: null,
            menuName: 'Menu Permissions',
            menuRouting: '/application/permission',
            menuIcon: 'mdi mdi-shield-key',
            menuOrder: 4,
            status: 1,
            deletedFlag: 0
        });

        await Menu.bulkCreate([
            {
                menuType: 3,
                parentId: permissionManagement.id,
                menuName: 'Assign Permission',
                menuRouting: '/application/permission/assign',
                menuIcon: 'mdi mdi-account-key',
                menuOrder: 1,
                status: 1,
                deletedFlag: 0
            },
            {
                menuType: 3,
                parentId: permissionManagement.id,
                menuName: 'View Permissions',
                menuRouting: '/application/permission/view',
                menuIcon: 'mdi mdi-table-eye',
                menuOrder: 2,
                status: 1,
                deletedFlag: 0
            }
        ]);
    }
};

const migrateLegacyPermissionColumns = async () => {
    const queryInterface = sequelize.getQueryInterface();
    const tableDesc = await queryInterface.describeTable('role_menu_permissions');
    if (tableDesc.canView) {
        await sequelize.query('DELETE FROM `role_menu_permissions` WHERE `canView` = 0');
    }
    for (const col of ['canView', 'canAdd', 'canEdit', 'canDelete']) {
        if (tableDesc[col]) {
            await queryInterface.removeColumn('role_menu_permissions', col);
        }
    }
};

const seedDefaultPermissions = async () => {
    const existingRoleCount = await Role.count({
        where: { deletedFlag: 0 }
    });

    if (existingRoleCount === 0) {
        await Role.create({
            roleName: 'Admin',
            isActive: true,
            deletedFlag: 0
        });
    }

    const activeRoles = await Role.findAll({
        where: { deletedFlag: 0, isActive: true }
    });

    const adminRoles = activeRoles.filter((role) => isAdminRoleName(role.roleName));
    if (adminRoles.length === 0) {
        return;
    }

    const activeMenus = await Menu.findAll({
        where: { deletedFlag: 0 },
        attributes: ['id']
    });
    if (activeMenus.length === 0) {
        return;
    }

    for (const adminRole of adminRoles) {
        const existingPerms = await RoleMenuPermission.findAll({
            where: { roleId: adminRole.id },
            attributes: ['menuId']
        });
        const existingMenuIds = new Set(existingPerms.map((p) => Number(p.menuId)));
        const missingEntries = activeMenus
            .filter((menu) => !existingMenuIds.has(Number(menu.id)))
            .map((menu) => ({
                roleId: adminRole.id,
                menuId: menu.id,
                deletedFlag: 0
            }));

        if (missingEntries.length > 0) {
            await RoleMenuPermission.bulkCreate(missingEntries);
        }
    }
};

module.exports = {
    seedDefaultMenus,
    migrateLegacyPermissionColumns,
    seedDefaultPermissions
};
