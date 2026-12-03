const test = require('node:test');
const assert = require('node:assert/strict');
const { Op } = require('sequelize');

const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

const User = require('../Models/Users');
const Role = require('../Models/Role');
const Menu = require('../Models/Menu');
const RoleMenuPermission = require('../Models/RoleMenuPermission');
const sequelize = require('../Config/db');

const { buildMenuTree, computeRolePermissionSummary } = require('../Utils/permissionUtils');
const { login } = require('../Controller/AuthController');
const { getMenuTree } = require('../Controller/MenuController');
const {
    saveRolePermissions,
    getRolePermissionOverview,
    revokeSingleMenuPermission
} = require('../Controller/MenuPermissionController');
const { requireMenuPermission } = require('../Middleware/PermissionMiddleware');

function createMockRes() {
    return {
        statusCode: 200,
        body: null,
        status(code) {
            this.statusCode = code;
            return this;
        },
        json(payload) {
            this.body = payload;
            return this;
        }
    };
}

function stubMethod(target, methodName, impl) {
    const original = target[methodName];
    target[methodName] = impl;
    return () => {
        target[methodName] = original;
    };
}

test('RoleMenuPermission model contains only roleId, menuId, and deletedFlag (no canView/canAdd/canEdit/canDelete)', () => {
    const attrs = RoleMenuPermission.getAttributes();
    assert.ok(attrs.roleId);
    assert.ok(attrs.menuId);
    assert.ok(attrs.deletedFlag);
    assert.equal(attrs.canView, undefined);
    assert.equal(attrs.canAdd, undefined);
    assert.equal(attrs.canEdit, undefined);
    assert.equal(attrs.canDelete, undefined);
});

test('buildMenuTree filters menus strictly by permitted menu IDs', () => {
    const menus = [
        { id: 1, menuType: 1, parentId: null, menuName: 'Dashboard', menuRouting: '/dashboard', menuOrder: 1, status: 1 },
        { id: 2, menuType: 1, parentId: null, menuName: 'Role Management', menuRouting: '/application/role', menuOrder: 2, status: 1 },
        { id: 3, menuType: 3, parentId: 2, menuName: 'Add Role', menuRouting: '/application/role/add', menuOrder: 1, status: 1 },
        { id: 4, menuType: 3, parentId: 2, menuName: 'View Roles', menuRouting: '/application/role/view', menuOrder: 2, status: 1 },
        { id: 5, menuType: 4, parentId: 4, menuName: 'Export', menuRouting: 'export', menuOrder: 1, status: 1 }
    ];

    const permittedMenuIds = new Set([1, 2, 4]);
    const tree = buildMenuTree(menus, permittedMenuIds);

    assert.equal(tree.length, 2);
    assert.equal(tree[0].menuName, 'Dashboard');
    assert.equal(tree[1].menuName, 'Role Management');
    assert.equal(tree[1].tabs.length, 1);
    assert.equal(tree[1].tabs[0].menuName, 'View Roles');
    assert.equal(tree[1].tabs[0].takeActions.length, 0);
});

test('getMenuTree returns role-filtered menus and handles inactive roles', async () => {
    const restores = [];
    try {
        const menus = [
            { id: 1, menuType: 1, parentId: null, menuName: 'Welcome', menuRouting: '/application/welcome', menuOrder: 1, status: 1 },
            { id: 2, menuType: 1, parentId: null, menuName: 'Menu Management', menuRouting: '/application/menu', menuOrder: 2, status: 1 }
        ];

        restores.push(stubMethod(Menu, 'findAll', async () => menus));
        restores.push(stubMethod(User, 'findOne', async () => ({ id: 10, role: 2 })));
        restores.push(stubMethod(Role, 'findOne', async () => ({ id: 2, roleName: 'Staff', isActive: true })));
        restores.push(stubMethod(RoleMenuPermission, 'findAll', async () => [{ menuId: 1 }]));

        const req = { user: { id: 10, role: 2 } };
        const res = createMockRes();
        await getMenuTree(req, res);

        assert.equal(res.statusCode, 200);
        assert.equal(res.body.data.length, 1);
        assert.equal(res.body.data[0].menuName, 'Welcome');

        // Inactive role gets empty tree
        Role.findOne = async () => ({ id: 2, roleName: 'Staff', isActive: false });
        const inactiveRes = createMockRes();
        await getMenuTree(req, inactiveRes);
        assert.equal(inactiveRes.statusCode, 200);
        assert.deepEqual(inactiveRes.body.data, []);
    } finally {
        for (const restore of restores.reverse()) {
            restore();
        }
    }
});

test('saveRolePermissions stores only permitted menus and includes parent chain', async () => {
    const restores = [];
    let committed = false;
    const updatedRows = [];
    let bulkCreatedRows = [];

    try {
        restores.push(
            stubMethod(sequelize, 'transaction', async () => ({
                commit: async () => {
                    committed = true;
                },
                rollback: async () => {}
            }))
        );
        restores.push(stubMethod(Role, 'findOne', async () => ({ id: 2, roleName: 'Manager', isActive: true })));
        restores.push(
            stubMethod(Menu, 'findAll', async () => [
                { id: 10, menuType: 1, parentId: null, menuName: 'Menu Mgmt', menuOrder: 1, status: 1 },
                { id: 11, menuType: 3, parentId: 10, menuName: 'Add Menu', menuOrder: 1, status: 1 },
                { id: 12, menuType: 3, parentId: 10, menuName: 'View Menus', menuOrder: 2, status: 1 }
            ])
        );
        restores.push(
            stubMethod(RoleMenuPermission, 'findAll', async () => [
                {
                    menuId: 12,
                    deletedFlag: 0,
                    update: async (payload) => {
                        updatedRows.push({ menuId: 12, ...payload });
                    }
                }
            ])
        );
        restores.push(
            stubMethod(RoleMenuPermission, 'bulkCreate', async (rows) => {
                bulkCreatedRows = rows;
                return rows;
            })
        );

        const req = {
            params: { roleId: '2' },
            body: {
                menuIds: [11]
            }
        };
        const res = createMockRes();
        await saveRolePermissions(req, res);

        assert.equal(res.statusCode, 200);
        assert.equal(committed, true);
        // Unchecked menu 12 soft-deleted
        assert.deepEqual(updatedRows, [{ menuId: 12, deletedFlag: 1 }]);
        // Permitted menu 11 + its ancestor 10 created
        assert.deepEqual(
            bulkCreatedRows.map((r) => r.menuId).sort((a, b) => a - b),
            [10, 11]
        );
        assert.deepEqual(res.body.data.permittedMenuIds.sort((a, b) => a - b), [10, 11]);
    } finally {
        for (const restore of restores.reverse()) {
            restore();
        }
    }
});

test('getRolePermissionOverview aggregates role-wise summaries and filters by configured state', async () => {
    const restores = [];
    try {
        restores.push(
            stubMethod(Role, 'findAll', async () => [
                { id: 1, roleName: 'Admin', isActive: true },
                { id: 2, roleName: 'Guest', isActive: true }
            ])
        );
        restores.push(
            stubMethod(Menu, 'findAll', async () => [
                { id: 1, menuType: 1, parentId: null, menuName: 'Dashboard', menuRouting: '/dashboard', menuOrder: 1, status: 1 },
                { id: 2, menuType: 3, parentId: 1, menuName: 'Stats', menuRouting: 'stats', menuOrder: 1, status: 1 }
            ])
        );
        restores.push(
            stubMethod(RoleMenuPermission, 'findAll', async () => [
                { roleId: 1, menuId: 1, deletedFlag: 0 },
                { roleId: 1, menuId: 2, deletedFlag: 0 }
            ])
        );

        const req = { query: { configured: 'configured' } };
        const res = createMockRes();
        await getRolePermissionOverview(req, res);

        assert.equal(res.statusCode, 200);
        assert.equal(res.body.data.roles.length, 1);
        assert.equal(res.body.data.roles[0].role.roleName, 'Admin');
        assert.equal(res.body.data.roles[0].summary.totalPermitted, 2);
        assert.equal(res.body.data.roles[0].permissions[0].isPermitted, true);
    } finally {
        for (const restore of restores.reverse()) {
            restore();
        }
    }
});

test('revokeSingleMenuPermission cascades revocation to descendant menus', async () => {
    const restores = [];
    let updateWhere = null;
    try {
        restores.push(
            stubMethod(sequelize, 'transaction', async () => ({
                commit: async () => {},
                rollback: async () => {}
            }))
        );
        restores.push(
            stubMethod(Menu, 'findAll', async () => [
                { id: 10, parentId: null },
                { id: 11, parentId: 10 },
                { id: 12, parentId: 11 }
            ])
        );
        restores.push(
            stubMethod(RoleMenuPermission, 'update', async (_values, options) => {
                updateWhere = options.where;
                return [3];
            })
        );

        const req = { params: { roleId: '2', menuId: '10' } };
        const res = createMockRes();
        await revokeSingleMenuPermission(req, res);

        assert.equal(res.statusCode, 200);
        assert.deepEqual(res.body.data.revokedMenuIds, [10, 11, 12]);
        assert.deepEqual(updateWhere.menuId[Op.in], [10, 11, 12]);
    } finally {
        for (const restore of restores.reverse()) {
            restore();
        }
    }
});

test('requireMenuPermission allows permitted menus and returns 403 when denied', async () => {
    const restores = [];
    try {
        restores.push(stubMethod(User, 'findOne', async () => ({ id: 5, role: 2 })));
        restores.push(stubMethod(Role, 'findOne', async () => ({ id: 2, roleName: 'Staff', isActive: true })));
        restores.push(stubMethod(RoleMenuPermission, 'findAll', async () => [{ menuId: 20 }]));
        restores.push(stubMethod(RoleMenuPermission, 'count', async () => 1));
        restores.push(
            stubMethod(Menu, 'findAll', async ({ where }) => {
                const routes = where.menuRouting[Op.in];
                return routes.includes('/application/role/view') ? [{ id: 20 }] : [];
            })
        );

        const allowedMiddleware = requireMenuPermission(['/application/role/view']);
        const deniedMiddleware = requireMenuPermission(['/application/menu/view']);

        let nextCalled = false;
        const allowedRes = createMockRes();
        await allowedMiddleware({ user: { id: 5, role: 2 } }, allowedRes, () => {
            nextCalled = true;
        });
        assert.equal(nextCalled, true);

        const deniedRes = createMockRes();
        let deniedNext = false;
        await deniedMiddleware({ user: { id: 5, role: 2 } }, deniedRes, () => {
            deniedNext = true;
        });
        assert.equal(deniedNext, false);
        assert.equal(deniedRes.statusCode, 403);
    } finally {
        for (const restore of restores.reverse()) {
            restore();
        }
    }
});

test('computeRolePermissionSummary counts permitted menu types accurately', () => {
    const menus = [
        { id: 1, menuType: 1 },
        { id: 2, menuType: 2 },
        { id: 3, menuType: 3 },
        { id: 4, menuType: 4 }
    ];
    const permittedMenuIds = new Set([1, 2, 4]);

    const summary = computeRolePermissionSummary(menus, permittedMenuIds);
    assert.deepEqual(summary, {
        totalMenus: 4,
        totalPermitted: 3,
        mainMenus: 1,
        subMenus: 1,
        tabs: 0,
        takeActions: 1
    });
});

test('login returns role-permitted menus fetched with roleId where clause', async () => {
    const restores = [];
    let permWhereRoleId = null;
    try {
        process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-key';
        process.env.JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '1h';
        process.env.AES_SECRET_KEY = process.env.AES_SECRET_KEY || '12345678901234567890123456789012';

        const fakeUser = {
            id: 7,
            email: 'manager@example.com',
            password: 'hashed-password',
            role: 2,
            toJSON() {
                return { id: 7, email: 'manager@example.com', role: 2, password: 'hashed-password' };
            }
        };

        restores.push(stubMethod(User, 'findOne', async () => fakeUser));
        restores.push(stubMethod(bcrypt, 'compare', async () => true));
        restores.push(stubMethod(jwt, 'sign', () => 'signed-jwt-token'));
        restores.push(
            stubMethod(Menu, 'findAll', async () => [
                { id: 1, menuType: 1, parentId: null, menuName: 'Dashboard', menuRouting: '/dashboard', menuOrder: 1, status: 1 },
                { id: 2, menuType: 1, parentId: null, menuName: 'Role Management', menuRouting: '/application/role', menuOrder: 2, status: 1 }
            ])
        );
        restores.push(
            stubMethod(Role, 'findOne', async () => ({ id: 2, roleName: 'Manager', isActive: true }))
        );
        restores.push(
            stubMethod(RoleMenuPermission, 'findAll', async (options) => {
                permWhereRoleId = options?.where?.roleId;
                return [{ menuId: 1 }];
            })
        );

        const req = { body: { username: 'manager@example.com', password: 'secret' } };
        const res = createMockRes();
        await login(req, res);

        assert.equal(res.statusCode, 200);
        assert.equal(permWhereRoleId, 2);
        assert.equal(res.body.data.roleName, 'Manager');
        assert.equal(res.body.menus.length, 1);
        assert.equal(res.body.menus[0].menuName, 'Dashboard');
    } finally {
        for (const restore of restores.reverse()) {
            restore();
        }
    }
});
