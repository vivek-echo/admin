const express = require('express');
const router = express.Router();
const { verifyToken } = require('../Middleware/AuthMiddleware');
const { requireMenuPermission } = require('../Middleware/PermissionMiddleware');
const {
    getPermissionsByRole,
    saveRolePermissions,
    getRolePermissionOverview,
    copyRolePermissions,
    resetRolePermissions,
    revokeSingleMenuPermission,
    getMyPermissions
} = require('../Controller/MenuPermissionController');

const PERMISSION_ROUTES = [
    '/application/permission/assign',
    '/application/permission/view',
    '/application/permission'
];

router.get('/my-permissions', verifyToken, getMyPermissions);
router.get('/overview', verifyToken, requireMenuPermission(PERMISSION_ROUTES), getRolePermissionOverview);
router.get('/role/:roleId', verifyToken, requireMenuPermission(PERMISSION_ROUTES), getPermissionsByRole);
router.put('/role/:roleId', verifyToken, requireMenuPermission(PERMISSION_ROUTES), saveRolePermissions);
router.post('/save', verifyToken, requireMenuPermission(PERMISSION_ROUTES), saveRolePermissions);
router.post('/copy', verifyToken, requireMenuPermission(PERMISSION_ROUTES), copyRolePermissions);
router.delete('/role/:roleId', verifyToken, requireMenuPermission(PERMISSION_ROUTES), resetRolePermissions);
router.delete('/revoke/:roleId/:menuId', verifyToken, requireMenuPermission(PERMISSION_ROUTES), revokeSingleMenuPermission);

module.exports = router;
