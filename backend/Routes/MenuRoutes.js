const express = require('express');
const router = express.Router();
const { verifyToken } = require('../Middleware/AuthMiddleware');
const { requireMenuPermission } = require('../Middleware/PermissionMiddleware');
const {
    createMenu,
    getMenuList,
    getMenuTree,
    getMenuById,
    updateMenu,
    updateMenuStatus,
    deleteMenu
} = require('../Controller/MenuController');

const MENU_READ_ROUTES = [
    '/application/menu/view',
    '/application/menu/add',
    '/application/menu',
    '/application/permission/assign',
    '/application/permission/view',
    '/application/permission'
];
const MENU_WRITE_ROUTES = ['/application/menu/add', '/application/menu/view', '/application/menu'];

router.post('/create', verifyToken, requireMenuPermission(MENU_WRITE_ROUTES), createMenu);
router.get('/list', verifyToken, requireMenuPermission(MENU_READ_ROUTES), getMenuList);
router.get('/tree', verifyToken, getMenuTree);
router.get('/:id', verifyToken, requireMenuPermission(MENU_WRITE_ROUTES), getMenuById);
router.put('/update/:id', verifyToken, requireMenuPermission(MENU_WRITE_ROUTES), updateMenu);
router.patch('/status/:id', verifyToken, requireMenuPermission(MENU_WRITE_ROUTES), updateMenuStatus);
router.delete('/delete/:id', verifyToken, requireMenuPermission(MENU_WRITE_ROUTES), deleteMenu);

module.exports = router;
