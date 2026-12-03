const { DataTypes } = require('sequelize');
const sequelize = require('../Config/db'); 

const User = sequelize.define('User', {
    id: {
        type: DataTypes.BIGINT.UNSIGNED,
        primaryKey: true,
        autoIncrement: true,
        allowNull: false
    },
    code: {
        type: DataTypes.STRING(32),
        allowNull: true
    },
    userType: {
        type: DataTypes.INTEGER,
        allowNull: true
    },
    name: {
        type: DataTypes.STRING(150),
        allowNull: true
    },
    email: {
        type: DataTypes.STRING(150),
        allowNull: true,
        unique:true
    },
    phone: {
        type: DataTypes.STRING(20),
        allowNull: true,
        unique:true
    },
    password: {
        type: DataTypes.STRING(255),
        allowNull: true
    },
    role: {
        type: DataTypes.INTEGER,
        allowNull: true
    },
    dob: {
        type: DataTypes.DATEONLY, // DATEONLY explicitly maps to MySQL 'DATE' (no time attached)
        allowNull: true
    },
    gender: {
        type: DataTypes.INTEGER,
        allowNull: true
    },
    profileImg: {
        type: DataTypes.STRING(255),
        allowNull: true
    },
    thumbnailImg: {
        type: DataTypes.STRING(255),
        allowNull: true
    },
    coverImg: {
        type: DataTypes.STRING(255),
        allowNull: true
    },
    deletedFlag: {
        type: DataTypes.INTEGER,
        defaultValue: 0
    }
}, {
    // Specify the exact table name in your database
    tableName: 'users', 
    
    // Enable timestamps so Sequelize manages created_at and updated_at automatically
    timestamps: true, 
    
    // Map Sequelize's default 'createdAt' and 'updatedAt' to your snake_case column names
    createdAt: 'created_at',
    updatedAt: 'updated_at'
});

module.exports = User;