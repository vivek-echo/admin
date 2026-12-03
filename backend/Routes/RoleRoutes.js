const express = require('express');
const router = express.Router();
const { verifyToken } = require('../Middleware/AuthMiddleware');
const { requireMenuPermission } = require('../Middleware/PermissionMiddleware');
const {
    createRole,
    getRoleList,
    getRoleById,
    updateRole,
    updateRoleStatus,
    deleteRole
} = require('../Controller/RoleController');

const ROLE_READ_ROUTES = [
    '/application/role/view',
    '/application/role/add',
    '/application/role',
    '/application/permission/assign',
    '/application/permission/view',
    '/application/permission'
];
const ROLE_WRITE_ROUTES = ['/application/role/add', '/application/role/view', '/application/role'];

router.post('/create', verifyToken, requireMenuPermission(ROLE_WRITE_ROUTES), createRole);
router.get('/list', verifyToken, requireMenuPermission(ROLE_READ_ROUTES), getRoleList);
router.get('/:id', verifyToken, requireMenuPermission(ROLE_WRITE_ROUTES), getRoleById);
router.put('/update/:id', verifyToken, requireMenuPermission(ROLE_WRITE_ROUTES), updateRole);
router.patch('/status/:id', verifyToken, requireMenuPermission(ROLE_WRITE_ROUTES), updateRoleStatus);
router.delete('/delete/:id', verifyToken, requireMenuPermission(ROLE_WRITE_ROUTES), deleteRole);

module.exports = router;
