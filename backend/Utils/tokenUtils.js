const crypto = require('crypto');

/**
 * Extracts a Bearer token from an Express request Authorization header.
 */
const extractBearerToken = (req) => {
    const authHeader =
        typeof req?.header === 'function'
            ? req.header('Authorization')
            : req?.headers?.authorization || req?.headers?.Authorization;

    if (typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
        return null;
    }

    const token = authHeader.slice(7).trim();
    return token.length > 0 ? token : null;
};

/**
 * Computes a fixed-length SHA-256 hex digest for storing and querying JWTs.
 */
const hashToken = (token) => {
    return crypto.createHash('sha256').update(String(token)).digest('hex');
};

module.exports = {
    extractBearerToken,
    hashToken
};
