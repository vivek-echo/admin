const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

const User = require('../Models/Users');
const Role = require('../Models/Role');
const Menu = require('../Models/Menu');
const RoleMenuPermission = require('../Models/RoleMenuPermission');
const RevokedToken = require('../Models/RevokedToken');
const AuthRoutes = require('../Routes/AuthRoutes');
const { login, logout } = require('../Controller/AuthController');
const { verifyToken } = require('../Middleware/AuthMiddleware');
const { hashToken } = require('../Utils/tokenUtils');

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

test('RevokedToken model defines tokenHash, userId, and expiresAt attributes', () => {
    const attrs = RevokedToken.getAttributes();
    assert.ok(attrs.tokenHash);
    assert.ok(attrs.userId);
    assert.ok(attrs.expiresAt);
});

test('AuthRoutes registers POST /logout protected by verifyToken', () => {
    const logoutLayer = AuthRoutes.stack.find(
        (layer) => layer.route && layer.route.path === '/logout'
    );
    assert.ok(logoutLayer, 'Expected /logout route to be registered');
    assert.equal(logoutLayer.route.methods.post, true);
    assert.equal(logoutLayer.route.stack.length, 2);
});

test('logout returns 401 when no bearer token is provided', async () => {
    const req = {
        headers: {},
        header() {
            return undefined;
        }
    };
    const res = createMockRes();
    await logout(req, res);

    assert.equal(res.statusCode, 401);
    assert.equal(res.body.status, 'error');
    assert.equal(res.body.message, 'Access denied. No token provided.');
});

test('logout stores hashed token with userId and expiresAt and returns 200', async () => {
    const restores = [];
    let recordedCall = null;
    try {
        process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-key';
        const token = jwt.sign({ id: 42, email: 'user@example.com', role: 1 }, process.env.JWT_SECRET, {
            expiresIn: '1h',
            jwtid: 'jti-1'
        });
        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        restores.push(
            stubMethod(RevokedToken, 'findOrCreate', async (options) => {
                recordedCall = options;
                return [options.defaults, true];
            })
        );

        const req = {
            user: decoded,
            token
        };
        const res = createMockRes();
        await logout(req, res);

        assert.equal(res.statusCode, 200);
        assert.deepEqual(res.body, {
            status: 'success',
            message: 'Logout successful'
        });
        assert.equal(recordedCall.where.tokenHash, hashToken(token));
        assert.equal(recordedCall.defaults.userId, 42);
        assert.ok(recordedCall.defaults.expiresAt instanceof Date);
    } finally {
        for (const restore of restores.reverse()) {
            restore();
        }
    }
});

test('verifyToken allows active tokens and rejects revoked tokens after logout', async () => {
    const restores = [];
    const revokedHashes = new Set();
    try {
        process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-key';
        process.env.JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '1h';
        process.env.ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || '12345678901234567890123456789012';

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
        restores.push(stubMethod(Menu, 'findAll', async () => []));
        restores.push(stubMethod(Role, 'findOne', async () => ({ id: 2, roleName: 'Manager', isActive: true })));
        restores.push(stubMethod(RoleMenuPermission, 'findAll', async () => []));
        restores.push(stubMethod(RoleMenuPermission, 'count', async () => 0));
        restores.push(
            stubMethod(RevokedToken, 'findOrCreate', async ({ where, defaults }) => {
                revokedHashes.add(where.tokenHash);
                return [defaults, true];
            })
        );
        restores.push(
            stubMethod(RevokedToken, 'findOne', async ({ where }) =>
                revokedHashes.has(where.tokenHash) ? { id: 1 } : null
            )
        );

        // 1. Login to get first token
        const loginRes1 = createMockRes();
        await login({ body: { username: 'manager@example.com', password: 'secret' } }, loginRes1);
        assert.equal(loginRes1.statusCode, 200);
        const token1 = loginRes1.body.token;
        assert.ok(token1);

        // 2. Verify token1 works before logout
        const protectedReq = {
            header: (name) => (name.toLowerCase() === 'authorization' ? `Bearer ${token1}` : undefined)
        };
        const beforeLogoutRes = createMockRes();
        let nextCalledBefore = false;
        await verifyToken(protectedReq, beforeLogoutRes, () => {
            nextCalledBefore = true;
        });
        assert.equal(nextCalledBefore, true);
        assert.equal(protectedReq.user.id, 7);

        // 3. Logout revokes token1
        const logoutRes = createMockRes();
        await logout(protectedReq, logoutRes);
        assert.equal(logoutRes.statusCode, 200);

        // 4. Reusing token1 fails verifyToken with 401
        const afterLogoutReq = {
            header: (name) => (name.toLowerCase() === 'authorization' ? `Bearer ${token1}` : undefined)
        };
        const afterLogoutRes = createMockRes();
        let nextCalledAfter = false;
        await verifyToken(afterLogoutReq, afterLogoutRes, () => {
            nextCalledAfter = true;
        });
        assert.equal(nextCalledAfter, false);
        assert.equal(afterLogoutRes.statusCode, 401);
        assert.equal(afterLogoutRes.body.message, 'Token has been invalidated. Please login again.');

        // 5. Logging in again immediately generates a distinct token that works
        const loginRes2 = createMockRes();
        await login({ body: { username: 'manager@example.com', password: 'secret' } }, loginRes2);
        assert.equal(loginRes2.statusCode, 200);
        const token2 = loginRes2.body.token;
        assert.notEqual(token2, token1);

        const reloginReq = {
            header: (name) => (name.toLowerCase() === 'authorization' ? `Bearer ${token2}` : undefined)
        };
        const reloginRes = createMockRes();
        let nextCalledRelogin = false;
        await verifyToken(reloginReq, reloginRes, () => {
            nextCalledRelogin = true;
        });
        assert.equal(nextCalledRelogin, true);
    } finally {
        for (const restore of restores.reverse()) {
            restore();
        }
    }
});
