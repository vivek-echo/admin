const jwt = require('jsonwebtoken');
const RevokedToken = require('../Models/RevokedToken');
const { extractBearerToken, hashToken } = require('../Utils/tokenUtils');

const verifyToken = async (req, res, next) => {
    // 1. Extract the Bearer token from the Authorization header
    const token = extractBearerToken(req);

    if (!token) {
        return res.status(401).json({
            status: 'error',
            message: 'Access denied. No token provided.'
        });
    }

    let decoded;
    try {
        // 2. Verify the token using your secret key
        decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch (error) {
        // If the token is modified, fake, or expired, verify() will throw an error
        return res.status(401).json({
            status: 'error',
            message: 'Invalid or expired token.'
        });
    }

    try {
        // 3. Reject tokens that have been invalidated via logout
        const tokenHash = hashToken(token);
        const revoked = await RevokedToken.findOne({
            where: { tokenHash },
            attributes: ['id']
        });

        if (revoked) {
            return res.status(401).json({
                status: 'error',
                message: 'Token has been invalidated. Please login again.'
            });
        }

        // 4. Attach the decoded payload and raw token to the request object
        req.user = decoded;
        req.token = token;

        // 5. Pass control to the next middleware or controller
        return next();
    } catch (error) {
        return res.status(500).json({
            status: 'error',
            message: 'Failed to verify authentication token',
            error: error.message
        });
    }
};

module.exports = {
    verifyToken
};