const { DataTypes } = require('sequelize');
const sequelize = require('../Config/db');

const Menu = sequelize.define('Menu', {
    id: {
        type: DataTypes.BIGINT.UNSIGNED,
        primaryKey: true,
        autoIncrement: true,
        allowNull: false
    },
    menuType: {
        type: DataTypes.INTEGER,
        allowNull: false,
        comment: '1: Main Menu, 2: Sub-Menu, 3: Tabs, 4: Take-Action'
    },
    parentId: {
        type: DataTypes.BIGINT.UNSIGNED,
        allowNull: true
    },
    menuName: {
        type: DataTypes.STRING(150),
        allowNull: false
    },
    menuRouting: {
        type: DataTypes.STRING(255),
        allowNull: true
    },
    menuIcon: {
        type: DataTypes.STRING(100),
        allowNull: true
    },
    menuOrder: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0
    },
    status: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 1
    },
    deletedFlag: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0
    }
}, {
    tableName: 'menus',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at'
});

Menu.belongsTo(Menu, {
    as: 'parent',
    foreignKey: 'parentId',
    constraints: false
});

Menu.hasMany(Menu, {
    as: 'children',
    foreignKey: 'parentId',
    constraints: false
});

module.exports = Menu;
