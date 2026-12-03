const { Op } = require('sequelize');
const sequelize = require('../Config/db');
const Role = require('../Models/Role');
const RoleMenuPermission = require('../Models/RoleMenuPermission');

const parseBooleanFlag = (value, defaultValue = null) => {
    if (value === undefined || value === null || value === '') {
        return defaultValue;
    }
    if (typeof value === 'boolean') {
        return value;
    }
    if (value === 1 || value === '1' || value === 'true') {
        return true;
    }
    if (value === 0 || value === '0' || value === 'false') {
        return false;
    }
    return undefined;
};

const validateRolePayload = async (body, existingRole = null) => {
    const roleName = typeof body?.roleName === 'string' ? body.roleName.trim() : '';
    if (!roleName) {
        return { statusCode: 400, error: 'Role Name is required.' };
    }
    if (roleName.length > 150) {
        return { statusCode: 400, error: 'Role Name must be 150 characters or fewer.' };
    }

    const isActive = parseBooleanFlag(body?.isActive, true);
    if (isActive === undefined) {
        return { statusCode: 400, error: 'Is Active must be a boolean (true or false).' };
    }

    const duplicateWhere = {
        deletedFlag: 0,
        [Op.and]: [
            sequelize.where(sequelize.fn('LOWER', sequelize.col('roleName')), roleName.toLowerCase())
        ]
    };

    if (existingRole) {
        duplicateWhere.id = { [Op.ne]: existingRole.id };
    }

    const duplicate = await Role.findOne({ where: duplicateWhere });
    if (duplicate) {
        return { statusCode: 409, error: 'A role with this name already exists.' };
    }

    return {
        data: {
            roleName,
            isActive
        }
    };
};

const createRole = async (req, res) => {
    try {
        const validation = await validateRolePayload(req.body);
        if (validation.error) {
            return res.status(validation.statusCode || 400).json({
                status: 'error',
                message: validation.error
            });
        }

        const created = await Role.create({
            ...validation.data,
            deletedFlag: 0
        });

        return res.status(201).json({
            status: 'success',
            message: 'Role created successfully',
            data: created
        });
    } catch (error) {
        return res.status(500).json({
            status: 'error',
            message: 'Failed to create role',
            error: error.message
        });
    }
};

const getRoleList = async (req, res) => {
    try {
        const where = { deletedFlag: 0 };

        const activeFilter = parseBooleanFlag(req.query.isActive, null);
        if (activeFilter !== null && activeFilter !== undefined) {
            where.isActive = activeFilter;
        }

        if (typeof req.query.search === 'string' && req.query.search.trim().length > 0) {
            const term = `%${req.query.search.trim()}%`;
            where.roleName = { [Op.like]: term };
        }

        const roles = await Role.findAll({
            where,
            order: [['id', 'ASC']]
        });

        return res.status(200).json({
            status: 'success',
            message: 'Roles fetched successfully',
            data: roles
        });
    } catch (error) {
        return res.status(500).json({
            status: 'error',
            message: 'Failed to fetch roles',
            error: error.message
        });
    }
};

const getRoleById = async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                status: 'error',
                message: 'Invalid role ID.'
            });
        }

        const role = await Role.findOne({
            where: { id, deletedFlag: 0 }
        });

        if (!role) {
            return res.status(404).json({
                status: 'error',
                message: 'Role not found.'
            });
        }

        return res.status(200).json({
            status: 'success',
            data: role
        });
    } catch (error) {
        return res.status(500).json({
            status: 'error',
            message: 'Failed to fetch role',
            error: error.message
        });
    }
};

const updateRole = async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                status: 'error',
                message: 'Invalid role ID.'
            });
        }

        const existing = await Role.findOne({
            where: { id, deletedFlag: 0 }
        });
        if (!existing) {
            return res.status(404).json({
                status: 'error',
                message: 'Role not found.'
            });
        }

        const validation = await validateRolePayload(req.body, existing);
        if (validation.error) {
            return res.status(validation.statusCode || 400).json({
                status: 'error',
                message: validation.error
            });
        }

        await existing.update(validation.data);

        return res.status(200).json({
            status: 'success',
            message: 'Role updated successfully',
            data: existing
        });
    } catch (error) {
        return res.status(500).json({
            status: 'error',
            message: 'Failed to update role',
            error: error.message
        });
    }
};

const updateRoleStatus = async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                status: 'error',
                message: 'Invalid role ID.'
            });
        }

        const role = await Role.findOne({
            where: { id, deletedFlag: 0 }
        });
        if (!role) {
            return res.status(404).json({
                status: 'error',
                message: 'Role not found.'
            });
        }

        const nextIsActive = req.body?.isActive === undefined
            ? !Boolean(role.isActive)
            : parseBooleanFlag(req.body.isActive);

        if (nextIsActive === undefined || nextIsActive === null) {
            return res.status(400).json({
                status: 'error',
                message: 'Is Active must be true or false.'
            });
        }

        await role.update({ isActive: nextIsActive });

        return res.status(200).json({
            status: 'success',
            message: `Role marked as ${nextIsActive ? 'Active' : 'Inactive'}`,
            data: role
        });
    } catch (error) {
        return res.status(500).json({
            status: 'error',
            message: 'Failed to update role status',
            error: error.message
        });
    }
};

const deleteRole = async (req, res) => {
    const transaction = await sequelize.transaction();
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            await transaction.rollback();
            return res.status(400).json({
                status: 'error',
                message: 'Invalid role ID.'
            });
        }

        const role = await Role.findOne({
            where: { id, deletedFlag: 0 },
            transaction
        });
        if (!role) {
            await transaction.rollback();
            return res.status(404).json({
                status: 'error',
                message: 'Role not found.'
            });
        }

        await role.update({ deletedFlag: 1 }, { transaction });
        await RoleMenuPermission.update(
            { deletedFlag: 1 },
            {
                where: { roleId: id },
                transaction
            }
        );

        await transaction.commit();

        return res.status(200).json({
            status: 'success',
            message: 'Role deleted successfully',
            data: { deletedId: id }
        });
    } catch (error) {
        await transaction.rollback();
        return res.status(500).json({
            status: 'error',
            message: 'Failed to delete role',
            error: error.message
        });
    }
};

module.exports = {
    createRole,
    getRoleList,
    getRoleById,
    updateRole,
    updateRoleStatus,
    deleteRole
};
