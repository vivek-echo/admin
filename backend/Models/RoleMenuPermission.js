const { DataTypes } = require('sequelize');
const sequelize = require('../Config/db');
const Role = require('./Role');
const Menu = require('./Menu');

const RoleMenuPermission = sequelize.define('RoleMenuPermission', {
    id: {
        type: DataTypes.BIGINT.UNSIGNED,
        primaryKey: true,
        autoIncrement: true,
        allowNull: false
    },
    roleId: {
        type: DataTypes.BIGINT.UNSIGNED,
        allowNull: false
    },
    menuId: {
        type: DataTypes.BIGINT.UNSIGNED,
        allowNull: false
    },
    deletedFlag: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0
    }
}, {
    tableName: 'role_menu_permissions',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    indexes: [
        {
            unique: true,
            fields: ['roleId', 'menuId']
        },
        {
            fields: ['roleId']
        },
        {
            fields: ['menuId']
        }
    ]
});

Role.hasMany(RoleMenuPermission, {
    as: 'menuPermissions',
    foreignKey: 'roleId',
    constraints: false
});

RoleMenuPermission.belongsTo(Role, {
    as: 'role',
    foreignKey: 'roleId',
    constraints: false
});

Menu.hasMany(RoleMenuPermission, {
    as: 'rolePermissions',
    foreignKey: 'menuId',
    constraints: false
});

RoleMenuPermission.belongsTo(Menu, {
    as: 'menu',
    foreignKey: 'menuId',
    constraints: false
});

module.exports = RoleMenuPermission;
