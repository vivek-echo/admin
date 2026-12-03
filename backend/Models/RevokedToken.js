const { DataTypes } = require('sequelize');
const sequelize = require('../Config/db');

const RevokedToken = sequelize.define('RevokedToken', {
    id: {
        type: DataTypes.BIGINT.UNSIGNED,
        primaryKey: true,
        autoIncrement: true,
        allowNull: false
    },
    tokenHash: {
        type: DataTypes.STRING(64),
        allowNull: false,
        unique: true
    },
    userId: {
        type: DataTypes.BIGINT.UNSIGNED,
        allowNull: true
    },
    expiresAt: {
        type: DataTypes.DATE,
        allowNull: true
    }
}, {
    tableName: 'revoked_tokens',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    indexes: [
        {
            fields: ['expiresAt']
        }
    ]
});

module.exports = RevokedToken;
