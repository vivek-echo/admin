const express = require('express');

const router = express.Router();
const { verifyToken } = require('../Middleware/AuthMiddleware')
const { createUser, login, getProfile, logout } = require('../Controller/AuthController');


router.post('/createUser', createUser);
router.post('/login', login);
router.post('/getProfile', verifyToken, getProfile);
router.post('/logout', verifyToken, logout);

module.exports = router;