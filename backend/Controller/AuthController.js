const crypto = require('crypto');
const User = require('../Models/Users'); // Import your new Sequelize Model
const RevokedToken = require('../Models/RevokedToken');
const { Op } = require('sequelize');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { encrypt, decrypt } = require('../Utils/cryptoUtils');
const { getMenuTreeForRole } = require('../Utils/permissionUtils');
const { extractBearerToken, hashToken } = require('../Utils/tokenUtils');

const createUser = async (req, res) => {
    try {
        // Destructure all the fields expected from the client's request
        const {
            code, userType, name, email, phone,
            password, role, dob, gender,
            profileImg, thumbnailImg, coverImg
        } = req.body;
        // 2. Define how mathematically complex the hash should be (10 is standard)
        const saltRounds = 10;

        // 3. Hash the raw password
        const hashedPassword = await bcrypt.hash(password, saltRounds);
        // Create the user in the database using the Sequelize model
        const newUser = await User.create({
            code,
            userType,
            name,
            email,
            phone,
            password: hashedPassword, // Note: In a real app, hash this with bcrypt before saving!
            role,
            dob,
            gender,
            profileImg,
            thumbnailImg,
            coverImg,
            deletedFlag: 0 // Explicitly setting the default, though Sequelize would handle it
        });

        // Return a 201 Created response with the inserted user data
       return res.status(201).json({
            status: "success",
            message: "User created successfully",
            data: newUser
        });

    } catch (error) {
        // Handle generic server errors
     return res.status(500).json({
            status: "error",
            message: "Failed to create user",
            error: error.message
        });
    }
};

const login = async (req, res) => {
    try {
        let { username, password } = req.body || {};
        username = typeof username === 'string' ? username.trim() : '';

        if (!username || !password) {
            return res.status(400).json({
                status: "error",
                message: "Username and Password are required"
            });
        }

        const checkUser = await User.findOne({
            where: {
                [Op.or]: [
                    { email: username },
                    { code: username },
                    { phone: username }
                ]
            }
        });

        if (!checkUser) {
            return res.status(401).json({
                status: false,
                message: "Invalid Credentials!!"
            });
        }

        const isPasswordValid = await bcrypt.compare(password, checkUser.password);

        if (!isPasswordValid) {
            return res.status(401).json({
                status: "error",
                message: "Invalid credentials"
            });
        }

        const payload = {
            id: checkUser.id,
            email: checkUser.email,
            role: checkUser.role
        };

        // 3. Generate the token
        const token = jwt.sign(
            payload,
            process.env.JWT_SECRET,
            { expiresIn: process.env.JWT_EXPIRES_IN, jwtid: crypto.randomUUID() }
        );
        const userData = checkUser.toJSON();
        userData.id = encrypt(String(userData.id));
        delete userData.password;

        const { menus: roleMenus, context } = await getMenuTreeForRole(checkUser.role);
        userData.roleName = context.role ? context.role.roleName : null;

        // Note: In a production app, you would normally generate and send a JWT token here.
        return res.status(200).json({
            status: "success",
            message: "Login successful",
            data: userData,
            token,
            menus: roleMenus
        });
    } catch (error) {
        return res.status(500).json({
            status: "error",
            message: "Failed to login",
            error: error.message
        });
    }
};

const getProfile = async (req, res) => {
    try {
        // req.user was securely populated by your verifyToken middleware
        const requestData = req.body; 
        const userId = decrypt(requestData.userId)
        // Fetch the user from the database
        const user = await User.findByPk(userId, {
            attributes: { exclude: ['password'] } // Don't fetch the password
        });

       return res.status(200).json({
            status: "success",
            data: user
        });
    } catch (error) {
        return res.status(500).json({ status: "error", message: error.message });
    }
};
const logout = async (req, res) => {
    try {
        const token = req.token || extractBearerToken(req);
        if (!token) {
            return res.status(401).json({
                status: 'error',
                message: 'Access denied. No token provided.'
            });
        }

        const tokenPayload = req.user || jwt.decode(token) || {};
        const tokenHash = hashToken(token);
        const rawUserId = Number(tokenPayload.id);
        const userId = Number.isInteger(rawUserId) && rawUserId > 0 ? rawUserId : null;
        const expiresAt =
            typeof tokenPayload.exp === 'number' && Number.isFinite(tokenPayload.exp)
                ? new Date(tokenPayload.exp * 1000)
                : null;

        await RevokedToken.findOrCreate({
            where: { tokenHash },
            defaults: {
                tokenHash,
                userId,
                expiresAt
            }
        });

        return res.status(200).json({
            status: 'success',
            message: 'Logout successful'
        });
    } catch (error) {
        return res.status(500).json({
            status: 'error',
            message: 'Failed to logout',
            error: error.message
        });
    }
};

module.exports = {
    createUser, login, getProfile, logout
};